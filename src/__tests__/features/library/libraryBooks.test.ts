import { describe, expect, it } from "vitest";
import { formatFileSize, libraryBooks, matchesQuery } from "@/features/library/libraryBooks";
import type { OfflineLibraryRecord, OfflineLibrarySnapshot } from "@/types/offline";

const record = (overrides: Partial<OfflineLibraryRecord>): OfflineLibraryRecord => ({
  publication_id: 1,
  account_id: 1,
  provider: "opds",
  canonical_id: "urn:book",
  metadata_json: "{}",
  publication_available: true,
  acquisition_id: 1,
  media_type: "application/epub+zip",
  canonical_url: "https://example.com/book.epub",
  revision_id: 1,
  is_current_revision: true,
  local_relative_path: "1/book.epub",
  expected_length: null,
  job_state: "completed",
  job_error: null,
  updated_at: 0,
  ...overrides,
});

const snapshot = (overrides: Partial<OfflineLibrarySnapshot>): OfflineLibrarySnapshot => ({
  complete: [],
  downloading: [],
  failed: [],
  unavailable: [],
  superseded: [],
  ...overrides,
});

describe("libraryBooks", () => {
  it("lists every file kept on the device, newest first, with its metadata", () => {
    const books = libraryBooks(
      snapshot({
        complete: [
          record({
            revision_id: 1,
            updated_at: 10,
            metadata_json: JSON.stringify({
              title: "Dune",
              authors: ["Frank Herbert"],
              representative: { href: "https://example.com/dune.jpg" },
            }),
          }),
        ],
        unavailable: [record({ revision_id: 2, updated_at: 30, canonical_id: "urn:gone" })],
        superseded: [record({ revision_id: 3, updated_at: 20, is_current_revision: false })],
      }),
    );

    expect(books.map((b) => [b.revisionId, b.section])).toEqual([
      [2, "unavailable"],
      [3, "superseded"],
      [1, "complete"],
    ]);
    expect(books[2]).toMatchObject({
      title: "Dune",
      authors: ["Frank Herbert"],
      coverUrl: "https://example.com/dune.jpg",
    });
  });

  it("leaves out downloads that are not on the device", () => {
    const books = libraryBooks(
      snapshot({
        downloading: [record({ revision_id: 1, local_relative_path: null })],
        failed: [record({ revision_id: 2, local_relative_path: null })],
        unavailable: [record({ revision_id: 3, local_relative_path: null })],
      }),
    );
    expect(books).toEqual([]);
  });

  it("falls back to the publication id when stored metadata is unreadable", () => {
    const [book] = libraryBooks(
      snapshot({ complete: [record({ canonical_id: "urn:x", metadata_json: "not json" })] }),
    );
    expect(book?.title).toBe("urn:x");
    expect(book?.authors).toEqual([]);
    expect(book?.coverUrl).toBeNull();
  });
});

describe("matchesQuery", () => {
  const [book] = libraryBooks(
    snapshot({
      complete: [
        record({
          metadata_json: JSON.stringify({ title: "Les Misérables", authors: ["Victor Hugo"] }),
        }),
      ],
    }),
  );

  it("matches title or author, ignoring case and accents", () => {
    if (!book) throw new Error("fixture book missing");
    expect(matchesQuery(book, "miserables")).toBe(true);
    expect(matchesQuery(book, "HUGO")).toBe(true);
    expect(matchesQuery(book, "  ")).toBe(true);
    expect(matchesQuery(book, "dickens")).toBe(false);
  });
});

describe("formatFileSize", () => {
  it("uses the largest unit that keeps the number readable", () => {
    expect(formatFileSize(null)).toBeNull();
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(1_048_576 * 42)).toBe("42 MB");
  });
});
