/**
 * A scripted stand-in for the Rust backend, installed through Tauri's IPC
 * mocks before the app boots. It answers every command the frontend sends
 * with the same payload shapes the real commands return, keeps an in-memory
 * library, and emits download progress events, so the end-to-end specs drive
 * the real UI without a native webview. Rust behavior is covered by the
 * cargo suite against in-process HTTP servers.
 */
import { emit } from "@tauri-apps/api/event";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";

const ORIGIN = "https://books.example";
export const CATALOG_URL = `${ORIGIN}/opds`;
export const PASSWORD = "open-sesame";

type Args = Record<string, unknown>;

/**
 * Covers point at the fake origin, so in tests they fail to load and cards
 * show the placeholder; the README screenshot script serves real images.
 */
const publication = (id: string, title: string, author: string, cover = false) => ({
  id,
  title,
  authors: [author],
  languages: ["en"],
  categories: [],
  relations: [],
  descriptions: [`${title} by ${author}.`],
  identifiers: {},
  links: [{ href: `${ORIGIN}/books/${id}.epub`, media_type: "application/epub+zip" }],
  representative: cover ? { href: `${ORIGIN}/covers/${id.replace("urn:", "")}.jpg` } : null,
});

const BOOKS = [
  publication("urn:pride", "Pride and Prejudice", "Jane Austen", true),
  publication("urn:dune", "Dune", "Frank Herbert"),
  publication("urn:emma", "Emma", "Jane Austen", true),
  publication("urn:middlemarch", "Middlemarch", "George Eliot", true),
  publication("urn:moby", "Moby Dick", "Herman Melville", true),
  publication("urn:dracula", "Dracula", "Bram Stoker", true),
  publication("urn:frankenstein", "Frankenstein", "Mary Shelley", true),
];

const feed = (title: string, extra: Record<string, unknown>) => ({
  title,
  authors: [],
  links: [],
  navigation: [],
  publications: [],
  pagination: null,
  ...extra,
});

const FEEDS: Record<string, unknown> = {
  root: feed("Example Library", {
    links: [
      {
        href: `${ORIGIN}/opds/search?q={searchTerms}`,
        rel: "search",
        type: "application/atom+xml;profile=opds-catalog",
        title: null,
      },
    ],
    navigation: [
      {
        id: "urn:new",
        title: "New Releases",
        href: `${ORIGIN}/opds/new`,
        summary: "Recently added books",
      },
    ],
  }),
  [`${ORIGIN}/opds/new`]: feed("New Releases", { publications: BOOKS }),
};

interface LibraryRecord {
  revision_id: number;
  canonical_id: string;
  metadata_json: string;
}

const library: LibraryRecord[] = [];
let nextRevision = 1;

function snapshot() {
  const complete = library.map((record) => ({
    publication_id: record.revision_id,
    account_id: 1,
    provider: "opds",
    canonical_id: record.canonical_id,
    metadata_json: record.metadata_json,
    publication_available: true,
    acquisition_id: record.revision_id,
    media_type: "application/epub+zip",
    canonical_url: `${ORIGIN}/books/${record.canonical_id}.epub`,
    revision_id: record.revision_id,
    is_current_revision: true,
    local_relative_path: `opds/${record.revision_id}/book.epub`,
    expected_length: 524_288,
    job_state: "completed",
    job_error: null,
    updated_at: record.revision_id,
  }));
  return { complete, downloading: [], failed: [], unavailable: [], superseded: [] };
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function fetchCatalog(args: Args) {
  if (args.password !== PASSWORD) {
    throw "OPDS transport error: Unauthorized: credentials rejected";
  }
  const feedUrl = args.feed_url as string | undefined;
  if (!feedUrl) return FEEDS.root;
  const url = new URL(feedUrl);
  if (url.pathname === "/opds/search") {
    const query = (url.searchParams.get("q") ?? "").toLowerCase();
    return feed(`Search results for "${query}"`, {
      publications: BOOKS.filter((book) => book.title.toLowerCase().includes(query)),
    });
  }
  const found = FEEDS[feedUrl];
  if (!found) throw "OPDS transport error: Not found";
  return found;
}

async function download(args: Args) {
  const book = args.publication as { id: string; title: string; authors: string[] };
  const progress = (status: string, bytes: number) =>
    emit("opds-download-progress", {
      publication_id: book.id,
      title: book.title,
      bytes_received: bytes,
      total_bytes: 524_288,
      status,
    });
  await progress("Starting", 0);
  await delay(150);
  await progress("Downloading", 262_144);
  await delay(150);
  const revision = nextRevision++;
  library.push({
    revision_id: revision,
    canonical_id: book.id,
    // The real install step stores the whole publication as sent.
    metadata_json: JSON.stringify(book),
  });
  await progress("Completed", 524_288);
  return {
    local_path: `/library/opds/${revision}/${book.title}.epub`,
    media_type: "application/epub+zip",
  };
}

const unhandled: string[] = [];
(window as unknown as { __E2E_UNHANDLED__: string[] }).__E2E_UNHANDLED__ = unhandled;

mockWindows("main");
mockIPC(
  async (cmd, payload) => {
    const args = (payload ?? {}) as Args;
    switch (cmd) {
      case "fetch_opds_catalog":
        return fetchCatalog(args);
      case "resolve_opds_search":
        return String(args.search_href).replace(
          "{searchTerms}",
          encodeURIComponent(String(args.query)),
        );
      case "download_opds_publication":
        return download(args);
      case "opds_cancel_download":
        return false;
      case "list_offline_library":
        return snapshot();
      case "refresh_offline_library":
        return {
          added: [],
          changed: [],
          removed: [],
          publications_seen: BOOKS.length,
          pages_visited: 1,
          truncated: false,
        };
      case "delete_offline_content": {
        const index = library.findIndex((r) => r.revision_id === args.revision_id);
        if (index >= 0) library.splice(index, 1);
        return { revision_id: args.revision_id, deleted_file: index >= 0 };
      }
      case "open_offline_content":
        return null;
      case "check_download_space":
        return { available_bytes: 1e12, required_bytes: args.required_bytes, sufficient: true };
      case "opds_list_saved_catalogs":
        return [];
      case "opds_save_credential":
      case "opds_delete_credential":
        return null;
      case "opds_load_credential":
        return null;
      case "plugin:store|load":
        return 1;
      case "plugin:store|get":
        return [null, false];
      case "plugin:store|set":
      case "plugin:store|save":
        return null;
      case "plugin:updater|check":
        return null;
      default:
        unhandled.push(cmd);
        throw `e2e backend: unhandled command ${cmd}`;
    }
  },
  { shouldMockEvents: true },
);
