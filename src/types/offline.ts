import { z } from "zod";

export type OfflineLibrarySection =
  | "complete"
  | "downloading"
  | "failed"
  | "unavailable"
  | "superseded";

export type StoredJobState =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "interrupted"
  | null;

export interface OfflineLibraryRecord {
  publication_id: number;
  account_id: number;
  provider: string;
  canonical_id: string;
  metadata_json: string;
  publication_available: boolean;
  acquisition_id: number;
  media_type: string;
  canonical_url: string;
  revision_id: number;
  is_current_revision: boolean;
  local_relative_path: string | null;
  expected_length: number | null;
  job_state: StoredJobState;
  job_error: string | null;
  updated_at: number;
}

export interface OfflineLibrarySnapshot {
  complete: OfflineLibraryRecord[];
  downloading: OfflineLibraryRecord[];
  failed: OfflineLibraryRecord[];
  unavailable: OfflineLibraryRecord[];
  superseded: OfflineLibraryRecord[];
}

const OfflineLibraryRecordSchema = z.object({
  publication_id: z.number(),
  account_id: z.number(),
  provider: z.string(),
  canonical_id: z.string(),
  metadata_json: z.string(),
  publication_available: z.boolean(),
  acquisition_id: z.number(),
  media_type: z.string(),
  canonical_url: z.string(),
  revision_id: z.number(),
  is_current_revision: z.boolean(),
  local_relative_path: z.string().nullable(),
  expected_length: z.number().nullable(),
  job_state: z
    .enum(["queued", "running", "completed", "failed", "cancelled", "interrupted"])
    .nullable(),
  job_error: z.string().nullable(),
  updated_at: z.number(),
}) satisfies z.ZodType<OfflineLibraryRecord>;

/** The `list_offline_library` payload; must match `persist::LibrarySnapshot`. */
export const OfflineLibrarySnapshotSchema = z.object({
  complete: z.array(OfflineLibraryRecordSchema),
  downloading: z.array(OfflineLibraryRecordSchema),
  failed: z.array(OfflineLibraryRecordSchema),
  unavailable: z.array(OfflineLibraryRecordSchema),
  superseded: z.array(OfflineLibraryRecordSchema),
}) satisfies z.ZodType<OfflineLibrarySnapshot>;

export interface CategorizedLibraryRecord extends OfflineLibraryRecord {
  section: OfflineLibrarySection;
}

export interface PublicationLibraryInfo {
  primary: CategorizedLibraryRecord | null;
  superseded: CategorizedLibraryRecord[];
}

export interface OfflineRefreshReport {
  added: string[];
  changed: string[];
  removed: string[];
  publications_seen: number;
  pages_visited: number;
  truncated: boolean;
}

export interface OfflineDeletedContent {
  revision_id: number;
  deleted_file: boolean;
}

export interface OfflineDiskSpaceStatus {
  available_bytes: number;
  required_bytes: number;
  sufficient: boolean;
}

const SECTION_PRIORITY: OfflineLibrarySection[] = [
  "downloading",
  "unavailable",
  "failed",
  "complete",
];

/**
 * Groups persisted records by canonical publication id so catalog cards can
 * surface their offline state. The primary record follows a priority order so
 * activity and problems are never hidden by an older completed copy.
 */
export function buildPublicationLibraryInfo(
  snapshot: OfflineLibrarySnapshot | undefined,
): Record<string, PublicationLibraryInfo> {
  const info: Record<string, PublicationLibraryInfo> = {};

  const add = (
    records: OfflineLibraryRecord[],
    section: OfflineLibrarySection,
    supersededOnly: boolean,
  ) => {
    for (const record of records) {
      let entry = info[record.canonical_id];
      if (!entry) {
        entry = { primary: null, superseded: [] };
        info[record.canonical_id] = entry;
      }
      const categorized: CategorizedLibraryRecord = { ...record, section };
      if (supersededOnly || !record.is_current_revision) {
        entry.superseded.push(categorized);
        continue;
      }
      if (!entry.primary) {
        entry.primary = categorized;
      } else {
        const currentPriority = SECTION_PRIORITY.indexOf(entry.primary.section);
        const nextPriority = SECTION_PRIORITY.indexOf(section);
        if (nextPriority !== -1 && (currentPriority === -1 || nextPriority < currentPriority)) {
          entry.primary = categorized;
        }
      }
    }
  };

  add(snapshot?.downloading ?? [], "downloading", false);
  add(snapshot?.unavailable ?? [], "unavailable", false);
  add(snapshot?.failed ?? [], "failed", false);
  add(snapshot?.complete ?? [], "complete", false);
  add(snapshot?.superseded ?? [], "superseded", true);

  return info;
}
