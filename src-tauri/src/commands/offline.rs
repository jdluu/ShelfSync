use std::path::PathBuf;
use std::sync::{Arc, OnceLock};

use tauri::command;

use crate::error::AppError;
use crate::offline::{
    check_disk_space, delete_local_content, local_content_path, refresh_library_metadata,
    DeleteLocalError, DeletedContent, DiskSpaceStatus, RefreshReport,
};
use crate::opds::{CatalogConfig, OpdsClient};
use crate::persist::{LibrarySnapshot, LibraryStore};

/// Holds the offline library database and the content root it may touch.
///
/// The store is opened asynchronously right after startup and registered only
/// after the startup recovery pass; commands invoked before it is ready report
/// a clear error instead of observing half restored state.
pub struct OfflineLibraryState {
    pub store_slot: Arc<OnceLock<Arc<LibraryStore>>>,
    pub content_root: PathBuf,
}

impl OfflineLibraryState {
    pub fn new(content_root: PathBuf) -> Self {
        OfflineLibraryState {
            store_slot: Arc::new(OnceLock::new()),
            content_root,
        }
    }

    pub fn store(&self) -> Result<Arc<LibraryStore>, AppError> {
        self.store_slot
            .get()
            .cloned()
            .ok_or_else(|| AppError::OfflineLibrary("library store is still starting".to_string()))
    }
}

/// Returns the snapshot itself: the frontend reads `complete`, `failed`, and
/// the other sections at the top level of the payload.
#[command(rename_all = "snake_case")]
pub async fn list_offline_library(
    state: tauri::State<'_, OfflineLibraryState>,
) -> Result<LibrarySnapshot, AppError> {
    let store = state.store()?;
    Ok(store.library_snapshot().await?)
}

#[command(rename_all = "snake_case")]
pub async fn refresh_offline_library(
    state: tauri::State<'_, OfflineLibraryState>,
    catalog_url: String,
    username: String,
    password: String,
    provider: Option<String>,
) -> Result<RefreshReport, AppError> {
    let parsed_url = url::Url::parse(catalog_url.trim())
        .map_err(|_| AppError::OpdsTransport("Invalid URL: unable to parse".to_string()))?;
    if parsed_url.scheme() != "http" && parsed_url.scheme() != "https" {
        return Err(AppError::OpdsTransport(
            "Invalid URL: only HTTP and HTTPS schemes are allowed".to_string(),
        ));
    }
    if !parsed_url.username().is_empty() || parsed_url.password().is_some() {
        return Err(AppError::OpdsTransport(
            "Invalid URL: credentials must not be embedded in URL".to_string(),
        ));
    }

    let config = CatalogConfig::new(
        provider.unwrap_or_else(|| crate::opds::OPDS_PROVIDER.to_string()),
        parsed_url,
        username,
        password,
    )
    .map_err(|e| AppError::OpdsTransport(e.to_string()))?;
    let client = OpdsClient::new(config).map_err(|e| AppError::OpdsTransport(e.to_string()))?;

    let store = state.store()?;
    let provider_for_refresh = client.config().provider.clone();
    let report = refresh_library_metadata(&store, &client, &provider_for_refresh)
        .await
        .map_err(|e| match e {
            crate::offline::RefreshError::Transport(inner) => {
                AppError::OpdsTransport(inner.to_string())
            }
            crate::offline::RefreshError::Persist(inner) => AppError::from(inner),
        })?;
    Ok(report)
}

#[command(rename_all = "snake_case")]
pub async fn delete_offline_content(
    state: tauri::State<'_, OfflineLibraryState>,
    revision_id: i64,
) -> Result<DeletedContent, AppError> {
    let store = state.store()?;
    delete_local_content(&store, &state.content_root, revision_id)
        .await
        .map_err(|e| match e {
            DeleteLocalError::Persist(inner) => AppError::from(inner),
            other => AppError::OfflineLibrary(other.to_string()),
        })
}

#[command(rename_all = "snake_case")]
pub async fn check_download_space(
    state: tauri::State<'_, OfflineLibraryState>,
    required_bytes: u64,
) -> Result<DiskSpaceStatus, AppError> {
    check_disk_space(&state.content_root, required_bytes)
        .map_err(|e| AppError::OfflineLibrary(format!("disk space check failed: {e}")))
}

/// Opens a downloaded publication in the system's default app for its type
/// (a reader such as Leafline). ShelfSync itself never renders publications.
#[command(rename_all = "snake_case")]
pub async fn open_offline_content<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    state: tauri::State<'_, OfflineLibraryState>,
    revision_id: i64,
) -> Result<(), AppError> {
    let store = state.store()?;
    let path = local_content_path(&store, &state.content_root, revision_id)
        .await
        .map_err(|e| match e {
            DeleteLocalError::Persist(inner) => AppError::from(inner),
            other => AppError::OfflineLibrary(other.to_string()),
        })?;
    open_in_default_app(&app, &path)
}

#[cfg(desktop)]
fn open_in_default_app<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    path: &std::path::Path,
) -> Result<(), AppError> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|e| AppError::OfflineLibrary(format!("could not open the file: {e}")))
}

#[cfg(mobile)]
fn open_in_default_app<R: tauri::Runtime>(
    _app: &tauri::AppHandle<R>,
    _path: &std::path::Path,
) -> Result<(), AppError> {
    Err(AppError::OfflineLibrary(
        "opening downloaded files is not available on this device yet".to_string(),
    ))
}
