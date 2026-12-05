mod error;
mod model;
mod repo;
mod repository;
mod row_mapper;
mod schema;
mod store;

pub mod grouping;
pub mod queries;

#[cfg(test)]
mod tests;

pub use error::PersistError;
pub use model::{
    AcquisitionInput, AcquisitionUpsert, CatalogAccount, CatalogEntry, JobState, LibraryRecord,
    LibrarySection, LibrarySnapshot, PriorPublication, PublicationInput, PublicationUpsert,
    ReconciledEntry, RevisionInput, StoredAcquisition, StoredDownloadJob, StoredFileRevision,
    StoredPublication,
};
pub use repo::{
    active_jobs, attach_revision_local_path, classify_library_record, clear_revision_local_path,
    complete_download, create_download_job, create_file_revision, current_revision,
    ensure_catalog_account, find_publication, get_job, get_publication, get_revision,
    jobs_for_revision, library_snapshot, list_acquisitions, list_publications_for_account,
    mark_unseen_unavailable, purge_stale_jobs, reconcile_catalog_entries, recover_interrupted_jobs,
    revisions_for_acquisition, set_job_state, set_publication_available, upsert_acquisition,
    upsert_publication, validate_relative_path,
};
pub use repository::LibraryRepository;
pub use schema::{ensure_runtime_pragmas, meta_value, run_migrations, CURRENT_SCHEMA_VERSION};
pub use store::LibraryStore;
