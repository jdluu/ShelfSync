use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CatalogAccount {
    pub id: i64,
    pub provider: String,
    pub base_url: String,
    pub username: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct StoredPublication {
    pub id: i64,
    pub account_id: i64,
    pub provider: String,
    pub canonical_id: String,
    pub metadata_json: String,
    pub available: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct StoredAcquisition {
    pub id: i64,
    pub publication_id: i64,
    pub media_type: String,
    pub canonical_url: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct StoredFileRevision {
    pub id: i64,
    pub acquisition_id: i64,
    pub expected_length: Option<i64>,
    pub expected_hash: Option<String>,
    pub hash_algorithm: Option<String>,
    pub local_relative_path: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum JobState {
    Queued,
    Running,
    Completed,
    Failed,
    Cancelled,
    Interrupted,
}

impl JobState {
    pub const fn as_str(self) -> &'static str {
        match self {
            JobState::Queued => "queued",
            JobState::Running => "running",
            JobState::Completed => "completed",
            JobState::Failed => "failed",
            JobState::Cancelled => "cancelled",
            JobState::Interrupted => "interrupted",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "queued" => Some(JobState::Queued),
            "running" => Some(JobState::Running),
            "completed" => Some(JobState::Completed),
            "failed" => Some(JobState::Failed),
            "cancelled" => Some(JobState::Cancelled),
            "interrupted" => Some(JobState::Interrupted),
            _ => None,
        }
    }

    pub const fn is_terminal(self) -> bool {
        matches!(
            self,
            JobState::Completed | JobState::Failed | JobState::Cancelled | JobState::Interrupted
        )
    }
}

impl std::fmt::Display for JobState {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.as_str())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct StoredDownloadJob {
    pub id: i64,
    pub revision_id: i64,
    pub state: JobState,
    pub error: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    pub started_at: Option<i64>,
    pub finished_at: Option<i64>,
}

#[derive(Debug, Clone)]
pub struct PublicationInput {
    pub account_id: i64,
    pub provider: String,
    pub canonical_id: String,
    pub metadata_json: String,
}

/// One publication from a catalog page, ready to reconcile.
#[derive(Debug, Clone)]
pub struct CatalogEntry {
    pub canonical_id: String,
    pub metadata_json: String,
    /// `(media_type, canonical_url)` for each supported acquisition.
    pub acquisitions: Vec<(String, String)>,
}

/// What the store held for an entry before it was reconciled.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PriorPublication {
    pub metadata_json: String,
    /// `media_type -> canonical_url`.
    pub acquisitions: std::collections::HashMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReconciledEntry {
    pub canonical_id: String,
    /// `None` when the publication was new.
    pub prior: Option<PriorPublication>,
}

#[derive(Debug, Clone)]
pub struct AcquisitionInput {
    pub publication_id: i64,
    pub media_type: String,
    pub canonical_url: String,
}

#[derive(Debug, Clone, Default)]
pub struct RevisionInput {
    pub acquisition_id: i64,
    pub expected_length: Option<i64>,
    pub expected_hash: Option<String>,
    pub hash_algorithm: Option<String>,
    pub local_relative_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct PublicationUpsert {
    pub publication: StoredPublication,
    pub created: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct AcquisitionUpsert {
    pub acquisition: StoredAcquisition,
    pub created: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum LibrarySection {
    Complete,
    Downloading,
    Failed,
    Unavailable,
    Superseded,
}

impl LibrarySection {
    pub const fn as_str(self) -> &'static str {
        match self {
            LibrarySection::Complete => "complete",
            LibrarySection::Downloading => "downloading",
            LibrarySection::Failed => "failed",
            LibrarySection::Unavailable => "unavailable",
            LibrarySection::Superseded => "superseded",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LibraryRecord {
    pub publication_id: i64,
    pub account_id: i64,
    pub provider: String,
    pub canonical_id: String,
    pub metadata_json: String,
    pub publication_available: bool,
    pub acquisition_id: i64,
    pub media_type: String,
    pub canonical_url: String,
    pub revision_id: i64,
    pub is_current_revision: bool,
    pub local_relative_path: Option<String>,
    pub expected_length: Option<i64>,
    pub job_state: Option<JobState>,
    pub job_error: Option<String>,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct LibrarySnapshot {
    pub complete: Vec<LibraryRecord>,
    pub downloading: Vec<LibraryRecord>,
    pub failed: Vec<LibraryRecord>,
    pub unavailable: Vec<LibraryRecord>,
    pub superseded: Vec<LibraryRecord>,
}

#[cfg(test)]
mod ipc_contract_tests {
    use super::*;

    /// The JSON `list_offline_library` sends to the frontend. The frontend's
    /// zod schema parses this same file, so a field renamed on either side
    /// fails a test instead of silently emptying the library view.
    const FIXTURE: &str = include_str!("../../test/fixtures/ipc/library_snapshot.json");

    fn record(
        publication_id: i64,
        canonical_id: &str,
        metadata_json: &str,
        media_type: &str,
    ) -> LibraryRecord {
        LibraryRecord {
            publication_id,
            account_id: 1,
            provider: "opds".to_string(),
            canonical_id: canonical_id.to_string(),
            metadata_json: metadata_json.to_string(),
            publication_available: true,
            acquisition_id: publication_id * 10,
            media_type: media_type.to_string(),
            canonical_url: String::new(),
            revision_id: publication_id * 100,
            is_current_revision: true,
            local_relative_path: None,
            expected_length: None,
            job_state: None,
            job_error: None,
            updated_at: 0,
        }
    }

    #[test]
    fn library_snapshot_serializes_to_the_shared_fixture() {
        let snapshot = LibrarySnapshot {
            complete: vec![LibraryRecord {
                canonical_url: "https://example.com/dune.epub".to_string(),
                local_relative_path: Some("1/dune.epub".to_string()),
                expected_length: Some(1_048_576),
                job_state: Some(JobState::Completed),
                updated_at: 1_764_806_400,
                ..record(
                    1,
                    "urn:uuid:dune",
                    r#"{"id":"urn:uuid:dune","title":"Dune","authors":["Frank Herbert"]}"#,
                    "application/epub+zip",
                )
            }],
            failed: vec![LibraryRecord {
                canonical_url: "https://example.com/emma.pdf".to_string(),
                job_state: Some(JobState::Failed),
                job_error: Some("The server sent nothing for a minute.".to_string()),
                updated_at: 1_764_806_500,
                ..record(
                    2,
                    "urn:uuid:emma",
                    r#"{"id":"urn:uuid:emma","title":"Emma"}"#,
                    "application/pdf",
                )
            }],
            ..LibrarySnapshot::default()
        };

        let actual = serde_json::to_value(&snapshot).unwrap();
        let expected: serde_json::Value = serde_json::from_str(FIXTURE).unwrap();
        assert_eq!(actual, expected);
    }
}
