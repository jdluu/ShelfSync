use std::path::Path;

use rusqlite::Connection;
use tokio::sync::Mutex as AsyncMutex;

use super::error::PersistError;
use super::model::{
    AcquisitionInput, AcquisitionUpsert, CatalogAccount, CatalogEntry, JobState, LibrarySnapshot,
    PublicationInput, PublicationUpsert, ReconciledEntry, RevisionInput, StoredAcquisition,
    StoredDownloadJob, StoredFileRevision, StoredPublication,
};
use super::{repo, schema};

/// Longest a caller waits for a free pooled connection.
const POOL_WAIT_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(30);

pub struct LibraryStore {
    pool: deadpool_sqlite::Pool,
    migrate_lock: AsyncMutex<()>,
}

impl LibraryStore {
    pub async fn open(db_path: impl AsRef<Path>) -> Result<Self, PersistError> {
        let path = db_path.as_ref();
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent)?;
            }
        }
        let config = deadpool_sqlite::Config::new(path);
        let pool = config
            .builder(deadpool_sqlite::Runtime::Tokio1)
            // `ConfigError` is `Infallible`; matching on it keeps this compile-checked
            // if deadpool ever makes building the config fallible.
            .unwrap_or_else(|never| match never {})
            // Fail instead of waiting forever if every connection is checked out.
            .wait_timeout(Some(POOL_WAIT_TIMEOUT))
            .post_create(deadpool_sqlite::Hook::async_fn(|conn, _| {
                Box::pin(async move {
                    conn.interact(|c| schema::ensure_runtime_pragmas(c))
                        .await
                        .map_err(|e| deadpool_sqlite::HookError::Message(e.to_string().into()))?
                        .map_err(|e| deadpool_sqlite::HookError::Message(e.to_string().into()))
                })
            }))
            .build()
            .map_err(|e| PersistError::Pool(e.to_string()))?;
        let store = Self {
            pool,
            migrate_lock: AsyncMutex::new(()),
        };
        store.migrate().await?;
        Ok(store)
    }

    pub async fn migrate(&self) -> Result<(), PersistError> {
        let _guard = self.migrate_lock.lock().await;
        self.run(|conn| {
            schema::ensure_database_pragmas(conn)?;
            schema::run_migrations(conn)
        })
        .await
    }

    async fn run<F, T>(&self, f: F) -> Result<T, PersistError>
    where
        F: FnOnce(&mut Connection) -> Result<T, PersistError> + Send + 'static,
        T: Send + 'static,
    {
        let conn = self
            .pool
            .get()
            .await
            .map_err(|e| PersistError::Pool(e.to_string()))?;
        let result = conn
            .interact(f)
            .await
            .map_err(|e| PersistError::Pool(format!("interact failed: {e}")))?;
        result
    }

    pub async fn ensure_catalog_account(
        &self,
        provider: String,
        base_url: String,
        username: String,
    ) -> Result<CatalogAccount, PersistError> {
        self.run(move |conn| repo::ensure_catalog_account(conn, &provider, &base_url, &username))
            .await
    }

    pub async fn upsert_publication(
        &self,
        input: PublicationInput,
    ) -> Result<PublicationUpsert, PersistError> {
        self.run(move |conn| repo::upsert_publication(conn, &input))
            .await
    }

    pub async fn find_publication(
        &self,
        account_id: i64,
        provider: String,
        canonical_id: String,
    ) -> Result<Option<StoredPublication>, PersistError> {
        self.run(move |conn| repo::find_publication(conn, account_id, &provider, &canonical_id))
            .await
    }

    pub async fn get_publication(
        &self,
        publication_id: i64,
    ) -> Result<Option<StoredPublication>, PersistError> {
        self.run(move |conn| repo::get_publication(conn, publication_id))
            .await
    }

    pub async fn reconcile_catalog_entries(
        &self,
        account_id: i64,
        provider: String,
        entries: Vec<CatalogEntry>,
    ) -> Result<Vec<ReconciledEntry>, PersistError> {
        self.run(move |conn| repo::reconcile_catalog_entries(conn, account_id, &provider, &entries))
            .await
    }

    pub async fn mark_unseen_unavailable(
        &self,
        account_id: i64,
        seen: std::collections::HashSet<String>,
    ) -> Result<Vec<String>, PersistError> {
        self.run(move |conn| repo::mark_unseen_unavailable(conn, account_id, &seen))
            .await
    }

    pub async fn set_publication_available(
        &self,
        publication_id: i64,
        available: bool,
    ) -> Result<bool, PersistError> {
        self.run(move |conn| repo::set_publication_available(conn, publication_id, available))
            .await
    }

    pub async fn list_publications_for_account(
        &self,
        account_id: i64,
    ) -> Result<Vec<StoredPublication>, PersistError> {
        self.run(move |conn| repo::list_publications_for_account(conn, account_id))
            .await
    }

    pub async fn library_snapshot(&self) -> Result<LibrarySnapshot, PersistError> {
        self.run(|conn| repo::library_snapshot(conn)).await
    }

    pub async fn upsert_acquisition(
        &self,
        input: AcquisitionInput,
    ) -> Result<AcquisitionUpsert, PersistError> {
        self.run(move |conn| repo::upsert_acquisition(conn, &input))
            .await
    }

    pub async fn list_acquisitions(
        &self,
        publication_id: i64,
    ) -> Result<Vec<StoredAcquisition>, PersistError> {
        self.run(move |conn| repo::list_acquisitions(conn, publication_id))
            .await
    }

    pub async fn create_file_revision(
        &self,
        input: RevisionInput,
    ) -> Result<StoredFileRevision, PersistError> {
        self.run(move |conn| repo::create_file_revision(conn, &input))
            .await
    }

    pub async fn attach_revision_local_path(
        &self,
        revision_id: i64,
        relative_path: String,
    ) -> Result<bool, PersistError> {
        self.run(move |conn| repo::attach_revision_local_path(conn, revision_id, &relative_path))
            .await
    }

    pub async fn current_revision(
        &self,
        acquisition_id: i64,
    ) -> Result<Option<StoredFileRevision>, PersistError> {
        self.run(move |conn| repo::current_revision(conn, acquisition_id))
            .await
    }

    pub async fn get_revision(
        &self,
        revision_id: i64,
    ) -> Result<Option<StoredFileRevision>, PersistError> {
        self.run(move |conn| repo::get_revision(conn, revision_id))
            .await
    }

    pub async fn revisions_for_acquisition(
        &self,
        acquisition_id: i64,
    ) -> Result<Vec<StoredFileRevision>, PersistError> {
        self.run(move |conn| repo::revisions_for_acquisition(conn, acquisition_id))
            .await
    }

    pub async fn clear_revision_local_path(&self, revision_id: i64) -> Result<bool, PersistError> {
        self.run(move |conn| repo::clear_revision_local_path(conn, revision_id))
            .await
    }

    pub async fn create_download_job(
        &self,
        revision_id: i64,
    ) -> Result<StoredDownloadJob, PersistError> {
        self.run(move |conn| repo::create_download_job(conn, revision_id))
            .await
    }

    pub async fn set_job_state(
        &self,
        job_id: i64,
        to: JobState,
        error: Option<String>,
    ) -> Result<bool, PersistError> {
        self.run(move |conn| repo::set_job_state(conn, job_id, to, error.as_deref()))
            .await
    }

    pub async fn complete_download(
        &self,
        revision_id: i64,
        relative_path: String,
        job_id: i64,
    ) -> Result<StoredDownloadJob, PersistError> {
        self.run(move |conn| repo::complete_download(conn, revision_id, &relative_path, job_id))
            .await
    }

    pub async fn get_job(&self, job_id: i64) -> Result<Option<StoredDownloadJob>, PersistError> {
        self.run(move |conn| repo::get_job(conn, job_id)).await
    }

    pub async fn active_jobs(&self) -> Result<Vec<StoredDownloadJob>, PersistError> {
        self.run(|conn| repo::active_jobs(conn)).await
    }

    pub async fn jobs_for_revision(
        &self,
        revision_id: i64,
    ) -> Result<Vec<StoredDownloadJob>, PersistError> {
        self.run(move |conn| repo::jobs_for_revision(conn, revision_id))
            .await
    }

    pub async fn recover_interrupted_jobs(&self) -> Result<usize, PersistError> {
        self.run(|conn| repo::recover_interrupted_jobs(conn)).await
    }

    pub async fn purge_stale_jobs(&self, older_than_unix: i64) -> Result<usize, PersistError> {
        self.run(move |conn| repo::purge_stale_jobs(conn, older_than_unix))
            .await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn every_pooled_connection_uses_wal_with_normal_sync_and_foreign_keys() {
        let dir = tempfile::tempdir().unwrap();
        let store = LibraryStore::open(dir.path().join("client.db"))
            .await
            .unwrap();

        // Hold several connections at once so the pool must create new ones
        // instead of handing back the one that ran the migration.
        let mut held = Vec::new();
        for _ in 0..4 {
            held.push(store.pool.get().await.unwrap());
        }
        for conn in &held {
            let (foreign_keys, synchronous, journal_mode) = conn
                .interact(|c| {
                    let fk: i64 = c.query_row("PRAGMA foreign_keys", [], |r| r.get(0))?;
                    let sync: i64 = c.query_row("PRAGMA synchronous", [], |r| r.get(0))?;
                    let mode: String = c.query_row("PRAGMA journal_mode", [], |r| r.get(0))?;
                    Ok::<_, rusqlite::Error>((fk, sync, mode))
                })
                .await
                .unwrap()
                .unwrap();
            assert_eq!(foreign_keys, 1);
            assert_eq!(synchronous, 1, "NORMAL; SQLite's default is FULL (2)");
            assert_eq!(journal_mode, "wal");
        }
    }

    #[tokio::test]
    async fn orphan_rows_are_rejected_on_a_fresh_pooled_connection() {
        let dir = tempfile::tempdir().unwrap();
        let store = LibraryStore::open(dir.path().join("client.db"))
            .await
            .unwrap();
        let _first = store.pool.get().await.unwrap();
        let second = store.pool.get().await.unwrap();

        let insert = second
            .interact(|c| {
                c.execute(
                    "INSERT INTO acquisition (publication_id, media_type, canonical_url, created_at, updated_at)
                     VALUES (9999, 'application/epub+zip', 'https://x/b.epub', 0, 0)",
                    [],
                )
            })
            .await
            .unwrap();

        assert!(
            insert.is_err(),
            "an acquisition for a missing publication must be rejected"
        );
    }
}
