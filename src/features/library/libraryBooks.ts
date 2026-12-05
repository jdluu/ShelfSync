import { z } from "zod";
import type {
  OfflineLibraryRecord,
  OfflineLibrarySection,
  OfflineLibrarySnapshot,
} from "@/types/offline";

/** A publication file stored on this device. */
export interface LibraryBook {
  revisionId: number;
  canonicalId: string;
  title: string;
  authors: string[];
  coverUrl: string | null;
  mediaType: string;
  sizeBytes: number | null;
  section: OfflineLibrarySection;
  updatedAt: number;
}

/** The fields the library shows, read leniently from stored OPDS metadata. */
const StoredMetadataSchema = z.object({
  title: z.string().optional().catch(undefined),
  authors: z.array(z.string()).optional().catch(undefined),
  representative: z.object({ href: z.string() }).nullable().optional().catch(undefined),
});

function readMetadata(record: OfflineLibraryRecord) {
  try {
    const parsed = StoredMetadataSchema.safeParse(JSON.parse(record.metadata_json));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

function toBook(record: OfflineLibraryRecord, section: OfflineLibrarySection): LibraryBook {
  const metadata = readMetadata(record);
  return {
    revisionId: record.revision_id,
    canonicalId: record.canonical_id,
    title: metadata.title?.trim() || record.canonical_id,
    authors: metadata.authors ?? [],
    coverUrl: metadata.representative?.href ?? null,
    mediaType: record.media_type,
    sizeBytes: record.expected_length,
    section,
    updatedAt: record.updated_at,
  };
}

/** Sections whose records can hold a file on this device. */
const ON_DEVICE_SECTIONS: OfflineLibrarySection[] = ["complete", "unavailable", "superseded"];

/**
 * Every downloaded file on the device, newest first. Books the server removed
 * and older copies stay listed while their file is kept, because deletion is
 * always the user's choice.
 */
export function libraryBooks(snapshot: OfflineLibrarySnapshot | undefined): LibraryBook[] {
  if (!snapshot) return [];
  return ON_DEVICE_SECTIONS.flatMap((section) =>
    snapshot[section]
      .filter((record) => record.local_relative_path)
      .map((record) => toBook(record, section)),
  ).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Case- and accent-insensitive match on title and authors. */
export function matchesQuery(book: LibraryBook, query: string): boolean {
  const fold = (value: string) =>
    value
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase();
  const needle = fold(query.trim());
  if (!needle) return true;
  return [book.title, ...book.authors].some((field) => fold(field).includes(needle));
}

export function formatFileSize(bytes: number | null): string | null {
  if (bytes === null || bytes < 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}
