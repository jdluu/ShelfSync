use rusqlite::Connection;

use super::error::PersistError;
use super::model::{JobState, LibraryRecord, LibrarySection, LibrarySnapshot};

pub fn classify_library_record(
    publication_available: bool,
    is_current_revision: bool,
    has_local_file: bool,
    latest_job_state: Option<JobState>,
) -> Option<LibrarySection> {
    if !is_current_revision && has_local_file {
        return Some(LibrarySection::Superseded);
    }
    if !publication_available {
        return Some(LibrarySection::Unavailable);
    }
    match latest_job_state {
        Some(JobState::Queued | JobState::Running) => Some(LibrarySection::Downloading),
        Some(JobState::Failed | JobState::Interrupted | JobState::Cancelled) => {
            Some(LibrarySection::Failed)
        }
        _ if has_local_file => Some(LibrarySection::Complete),
        _ => None,
    }
}

fn push_record(snapshot: &mut LibrarySnapshot, section: LibrarySection, record: LibraryRecord) {
    match section {
        LibrarySection::Complete => snapshot.complete.push(record),
        LibrarySection::Downloading => snapshot.downloading.push(record),
        LibrarySection::Failed => snapshot.failed.push(record),
        LibrarySection::Unavailable => snapshot.unavailable.push(record),
        LibrarySection::Superseded => snapshot.superseded.push(record),
    }
}

/// Every revision with its publication, acquisition, whether it is the
/// newest revision of its acquisition, and its latest download job, in one
/// query. Ordered like the catalog: account, publication, acquisition,
/// revision.
const SNAPSHOT_SQL: &str = "
SELECT p.id, p.account_id, p.provider, p.canonical_id, p.metadata_json, p.available,
       a.id, a.media_type, a.canonical_url,
       r.id, r.local_relative_path, r.expected_length, r.updated_at,
       r.id = (SELECT MAX(r2.id) FROM file_revision r2 WHERE r2.acquisition_id = a.id),
       j.state, j.error
FROM publication p
JOIN acquisition a ON a.publication_id = p.id
JOIN file_revision r ON r.acquisition_id = a.id
LEFT JOIN download_job j
       ON j.id = (SELECT MAX(j2.id) FROM download_job j2 WHERE j2.revision_id = r.id)
ORDER BY p.account_id, p.id, a.id, r.id";

fn parse_job_state(raw: Option<String>) -> rusqlite::Result<Option<JobState>> {
    raw.map(|value| {
        JobState::parse(&value).ok_or_else(|| {
            rusqlite::Error::FromSqlConversionFailure(
                14,
                rusqlite::types::Type::Text,
                format!("unknown download job state '{value}'").into(),
            )
        })
    })
    .transpose()
}

fn row_to_record(row: &rusqlite::Row<'_>) -> rusqlite::Result<LibraryRecord> {
    Ok(LibraryRecord {
        publication_id: row.get(0)?,
        account_id: row.get(1)?,
        provider: row.get(2)?,
        canonical_id: row.get(3)?,
        metadata_json: row.get(4)?,
        publication_available: row.get(5)?,
        acquisition_id: row.get(6)?,
        media_type: row.get(7)?,
        canonical_url: row.get(8)?,
        revision_id: row.get(9)?,
        local_relative_path: row.get(10)?,
        expected_length: row.get(11)?,
        updated_at: row.get(12)?,
        is_current_revision: row.get(13)?,
        job_state: parse_job_state(row.get(14)?)?,
        job_error: row.get(15)?,
    })
}

pub fn library_snapshot(conn: &Connection) -> Result<LibrarySnapshot, PersistError> {
    let mut snapshot = LibrarySnapshot::default();
    let mut stmt = conn.prepare_cached(SNAPSHOT_SQL)?;
    let records = stmt.query_map([], row_to_record)?;
    for record in records {
        let record = record?;
        let section = classify_library_record(
            record.publication_available,
            record.is_current_revision,
            record.local_relative_path.is_some(),
            record.job_state,
        );
        if let Some(section) = section {
            push_record(&mut snapshot, section, record);
        }
    }
    Ok(snapshot)
}
