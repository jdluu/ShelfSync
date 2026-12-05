use super::download_service::prepare_download_setup;
use super::transport::sanitize_error_message;
use crate::commands::offline::OfflineLibraryState;
use crate::error::AppError;
use crate::opds::{
    download_verified, throttled, InstallError, ProgressCallback, Publication,
    VerifiedDownloadRequest, OPDS_PROVIDER, PROGRESS_INTERVAL,
};
use crate::persist::LibraryStore;
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use std::sync::{LazyLock, Mutex};
use tauri::{command, AppHandle, Emitter};
use tokio_util::sync::CancellationToken;

#[derive(Debug, Clone, Serialize)]
pub struct OpdsDownloadProgress {
    pub publication_id: String,
    pub title: String,
    pub bytes_received: u64,
    pub total_bytes: Option<u64>,
    pub status: DownloadStatus,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DownloadStatus {
    Starting,
    Downloading,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize)]
pub struct DownloadResult {
    pub local_path: String,
    pub media_type: String,
    /// The library revision this download completed; deletion targets it.
    pub revision_id: i64,
}

/// Active download cancellation slots keyed by publication id. The frontend
/// can cancel an in-flight transfer; cancellation propagates to the response
/// stream so the socket is closed instead of silently draining.
static ACTIVE_DOWNLOADS: LazyLock<Mutex<HashMap<String, CancellationToken>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

fn register_cancellation_slot(publication_id: &str, token: CancellationToken) {
    if let Ok(mut slots) = ACTIVE_DOWNLOADS.lock() {
        slots.insert(publication_id.to_string(), token);
    }
}

fn release_cancellation_slot(publication_id: &str) -> Option<CancellationToken> {
    ACTIVE_DOWNLOADS
        .lock()
        .ok()
        .and_then(|mut slots| slots.remove(publication_id))
}

/// Cancels the active download for a publication. Returns false when no
/// matching transfer is in flight.
#[command(rename_all = "snake_case")]
pub fn opds_cancel_download(publication_id: String) -> bool {
    cancel_download_by_publication_id(&publication_id)
}

pub(crate) fn cancel_download_by_publication_id(publication_id: &str) -> bool {
    let token = ACTIVE_DOWNLOADS
        .lock()
        .ok()
        .and_then(|slots| slots.get(publication_id).cloned());
    match token {
        Some(token) => {
            token.cancel();
            true
        }
        None => false,
    }
}

fn install_error_message(err: &InstallError) -> AppError {
    match err {
        InstallError::Download(inner) => AppError::OpdsTransport(sanitize_error_message(inner)),
        InstallError::Persist(inner) => AppError::OfflineLibrary(inner.to_string()),
        other => AppError::OpdsTransport(other.to_string()),
    }
}

/// Downloads one publication through the verified pipeline into the offline
/// library: the file is staged, checked, moved into `content_root`, and a
/// publication, acquisition, revision, and job are recorded for it.
///
/// While it runs, `opds_cancel_download` with the publication id cancels it;
/// the job is then recorded as cancelled and no file is left behind.
pub(crate) async fn run_recorded_download(
    store: &LibraryStore,
    content_root: &Path,
    catalog_url: &str,
    username: &str,
    password: &str,
    publication: &Publication,
    progress_callback: Option<ProgressCallback>,
) -> Result<DownloadResult, AppError> {
    let setup = prepare_download_setup(catalog_url, username, password)?;

    let cancellation = CancellationToken::new();
    register_cancellation_slot(&publication.id, cancellation.clone());

    let result = download_verified(
        &setup.context,
        store,
        content_root,
        publication,
        VerifiedDownloadRequest {
            provider: OPDS_PROVIDER.to_string(),
            username: username.to_string(),
            expected_length: None,
            expected_hash: None,
            hash_algorithm: None,
        },
        progress_callback,
        Some(cancellation),
    )
    .await;

    release_cancellation_slot(&publication.id);

    let installed = result.map_err(|e| install_error_message(&e))?;
    Ok(DownloadResult {
        local_path: installed.final_path.to_string_lossy().to_string(),
        media_type: installed.acquisition.media_type,
        revision_id: installed.revision.id,
    })
}

fn progress_event(
    publication: &Publication,
    bytes_received: u64,
    total_bytes: Option<u64>,
    status: DownloadStatus,
) -> OpdsDownloadProgress {
    OpdsDownloadProgress {
        publication_id: publication.id.clone(),
        title: publication.title.clone(),
        bytes_received,
        total_bytes,
        status,
    }
}

#[command(rename_all = "snake_case")]
pub async fn download_opds_publication<R: tauri::Runtime>(
    catalog_url: String,
    username: String,
    password: String,
    publication: Publication,
    app: AppHandle<R>,
    state: tauri::State<'_, OfflineLibraryState>,
) -> Result<DownloadResult, AppError> {
    let store = state.store()?;

    let app_for_progress = app.clone();
    let publication_for_progress = publication.clone();
    let progress_callback: Option<ProgressCallback> = Some(throttled(
        Box::new(move |bytes_received, total_bytes| {
            let status = if bytes_received > 0 {
                DownloadStatus::Downloading
            } else {
                DownloadStatus::Starting
            };
            let _ = app_for_progress.emit(
                "opds-download-progress",
                progress_event(
                    &publication_for_progress,
                    bytes_received,
                    total_bytes,
                    status,
                ),
            );
        }),
        PROGRESS_INTERVAL,
    ));

    let result = run_recorded_download(
        &store,
        &state.content_root,
        &catalog_url,
        &username,
        &password,
        &publication,
        progress_callback,
    )
    .await;

    let status = if result.is_ok() {
        DownloadStatus::Completed
    } else {
        DownloadStatus::Failed
    };
    let _ = app.emit(
        "opds-download-progress",
        progress_event(&publication, 0, None, status),
    );
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::opds::{Acquisition, MEDIA_TYPE_EPUB};
    use crate::persist::JobState;
    use axum::body::Body;
    use axum::http::StatusCode;
    use axum::{routing::get, Router};
    use axum_test::TestServer;
    use std::collections::HashMap;
    use std::io::Write;
    use std::time::Duration;

    fn epub_bytes() -> Vec<u8> {
        let mut writer = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Stored);
        writer.start_file("mimetype", options).unwrap();
        writer.write_all(MEDIA_TYPE_EPUB.as_bytes()).unwrap();
        writer.finish().unwrap().into_inner()
    }

    fn publication(id: &str) -> Publication {
        Publication {
            id: id.to_string(),
            updated: None,
            title: "Dune".to_string(),
            authors: vec![],
            pubdate: None,
            publisher: None,
            categories: Vec::new(),
            identifiers: HashMap::new(),
            series: None,
            languages: vec![],
            relations: vec![],
            descriptions: vec![],
            links: vec![Acquisition {
                href: "/book.epub".to_string(),
                r#type: Some(MEDIA_TYPE_EPUB.to_string()),
                media_type: Some(MEDIA_TYPE_EPUB.to_string()),
                cost: None,
                rel: Some("acquisition".to_string()),
            }],
            providers: None,
            representative: None,
        }
    }

    struct Library {
        _dir: tempfile::TempDir,
        store: LibraryStore,
        content_root: std::path::PathBuf,
    }

    async fn library() -> Library {
        let dir = tempfile::tempdir().unwrap();
        let store = LibraryStore::open(dir.path().join("client.db"))
            .await
            .unwrap();
        let content_root = dir.path().join("content");
        std::fs::create_dir_all(&content_root).unwrap();
        Library {
            _dir: dir,
            store,
            content_root,
        }
    }

    fn catalog_url(server: &TestServer) -> String {
        server.server_url("/opds").unwrap().to_string()
    }

    #[tokio::test]
    async fn a_finished_download_lands_in_the_library_as_complete() {
        let body = epub_bytes();
        let served = body.clone();
        let app = Router::new().route(
            "/book.epub",
            get(move || {
                let served = served.clone();
                async move { (StatusCode::OK, [("content-type", MEDIA_TYPE_EPUB)], served) }
            }),
        );
        let server = TestServer::builder().http_transport().build(app);
        let lib = library().await;

        let result = run_recorded_download(
            &lib.store,
            &lib.content_root,
            &catalog_url(&server),
            "",
            "",
            &publication("urn:dune"),
            None,
        )
        .await
        .expect("download should succeed");

        assert_eq!(std::fs::read(&result.local_path).unwrap(), body);
        let canonical_root = std::fs::canonicalize(&lib.content_root).unwrap();
        assert!(std::path::Path::new(&result.local_path).starts_with(canonical_root));
        let snapshot = lib.store.library_snapshot().await.unwrap();
        assert_eq!(snapshot.complete.len(), 1);
        assert_eq!(snapshot.complete[0].canonical_id, "urn:dune");
        assert_eq!(snapshot.complete[0].revision_id, result.revision_id);
        assert_eq!(snapshot.complete[0].provider, OPDS_PROVIDER);
    }

    #[tokio::test]
    async fn cancelling_by_publication_id_stops_the_transfer_and_records_it() {
        let app = Router::new().route(
            "/book.epub",
            get(|| async {
                let trickle = futures_util::stream::unfold((), |_| async {
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    Some((
                        Ok::<_, std::convert::Infallible>(axum::body::Bytes::from_static(b"x")),
                        (),
                    ))
                });
                (
                    StatusCode::OK,
                    [("content-type", MEDIA_TYPE_EPUB)],
                    Body::from_stream(trickle),
                )
            }),
        );
        let server = TestServer::builder().http_transport().build(app);
        let lib = library().await;
        let book = publication("urn:cancel-me");
        let url = catalog_url(&server);

        let canceller = async {
            tokio::time::sleep(Duration::from_millis(200)).await;
            assert!(cancel_download_by_publication_id("urn:cancel-me"));
        };
        let download =
            run_recorded_download(&lib.store, &lib.content_root, &url, "", "", &book, None);
        let (result, ()) = tokio::join!(download, canceller);

        let err = result.expect_err("a cancelled download must not succeed");
        assert!(err.to_string().contains("cancelled"), "got {err}");
        assert_eq!(std::fs::read_dir(&lib.content_root).unwrap().count(), 0);
        let snapshot = lib.store.library_snapshot().await.unwrap();
        assert!(snapshot.complete.is_empty());
        assert_eq!(snapshot.failed[0].job_state, Some(JobState::Cancelled));
        assert!(
            !cancel_download_by_publication_id("urn:cancel-me"),
            "the slot is released once the download settles"
        );
    }

    #[test]
    fn cancel_unknown_publication_reports_no_match() {
        assert!(!cancel_download_by_publication_id("never-started"));
    }
}
