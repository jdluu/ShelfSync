import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { credentialsService } from "@/services/credentials";
import { offlineLibraryClient } from "@/services/offlineLibrary";
import { opdsClient } from "@/services/opdsClient";
import { savedCatalogsService } from "@/services/savedCatalogs";
import type { Publication } from "@/types/opds";
import * as tauri from "@/utils/tauri";

vi.mock("@/utils/tauri", () => ({
  safeInvoke: vi.fn(),
  isTauri: vi.fn(() => true),
}));

/**
 * The payloads the backend accepts, one per command. The Rust test
 * `every_frontend_payload_reaches_its_command` sends each through Tauri's IPC
 * layer, so a key here that the command cannot decode fails in Rust, and a
 * client that sends different keys fails here.
 */
const commandArgs: Record<string, Record<string, unknown>> = JSON.parse(
  readFileSync(resolve(process.cwd(), "src-tauri/test/fixtures/ipc/command_args.json"), "utf8"),
);

const mockSafeInvoke = vi.mocked(tauri.safeInvoke);

/** The keys that survive JSON serialization (undefined values are dropped). */
function sentKeys(command: string): string[] {
  const call = mockSafeInvoke.mock.calls.find(([name]) => name === command);
  expect(call, `${command} was not invoked`).toBeDefined();
  const args = (call?.[1] ?? {}) as Record<string, unknown>;
  return Object.keys(args)
    .filter((key) => args[key] !== undefined)
    .sort();
}

function expectedKeys(command: string): string[] {
  return Object.keys(commandArgs[command] ?? {}).sort();
}

const publication: Publication = {
  id: "urn:uuid:dune",
  title: "Dune",
  authors: ["Frank Herbert"],
  languages: [],
  categories: [],
  relations: [],
  descriptions: [],
  identifiers: {},
  links: [{ href: "https://example.com/dune.epub", media_type: "application/epub+zip" }],
};

describe("IPC argument contract", () => {
  beforeEach(() => {
    mockSafeInvoke.mockReset();
    mockSafeInvoke.mockResolvedValue({
      local_path: "dune.epub",
      media_type: "application/epub+zip",
    });
  });

  it("fetch_opds_catalog", async () => {
    await opdsClient.fetchCatalog({
      url: "https://example.com/opds",
      username: "",
      password: "",
      page: 2,
      page_size: 20,
      feed_url: "https://example.com/opds/new",
    });
    expect(sentKeys("fetch_opds_catalog")).toEqual(expectedKeys("fetch_opds_catalog"));
  });

  it("resolve_opds_search", async () => {
    await opdsClient.resolveSearch({
      url: "https://example.com/opds",
      username: "",
      password: "",
      search_href: "https://example.com/opds/search.xml",
      search_type: "application/opensearchdescription+xml",
      query: "dune",
    });
    expect(sentKeys("resolve_opds_search")).toEqual(expectedKeys("resolve_opds_search"));
  });

  it("download_opds_publication", async () => {
    await opdsClient.downloadPublication(
      { catalogUrl: "https://example.com/opds" },
      publication,
      "application/epub+zip",
    );
    expect(sentKeys("download_opds_publication")).toEqual(
      expectedKeys("download_opds_publication"),
    );
  });

  it("opds_cancel_download", async () => {
    await opdsClient.cancelDownload("urn:uuid:dune");
    expect(sentKeys("opds_cancel_download")).toEqual(expectedKeys("opds_cancel_download"));
  });

  it("refresh_offline_library", async () => {
    await offlineLibraryClient.refresh({
      catalogUrl: "https://example.com/opds",
      username: "",
      password: "",
    });
    expect(sentKeys("refresh_offline_library")).toEqual(expectedKeys("refresh_offline_library"));
  });

  it("delete_offline_content", async () => {
    await offlineLibraryClient.deleteContent(1);
    expect(sentKeys("delete_offline_content")).toEqual(expectedKeys("delete_offline_content"));
  });

  it("open_offline_content", async () => {
    await offlineLibraryClient.openContent(1);
    expect(sentKeys("open_offline_content")).toEqual(expectedKeys("open_offline_content"));
  });

  it("check_download_space", async () => {
    await offlineLibraryClient.checkDiskSpace(1);
    expect(sentKeys("check_download_space")).toEqual(expectedKeys("check_download_space"));
  });

  it("list_offline_library", async () => {
    mockSafeInvoke.mockResolvedValueOnce({
      complete: [],
      downloading: [],
      failed: [],
      unavailable: [],
      superseded: [],
    });
    await offlineLibraryClient.list();
    expect(sentKeys("list_offline_library")).toEqual(expectedKeys("list_offline_library"));
  });

  it("opds_save_credential", async () => {
    await credentialsService.save("https://example.com/opds", "reader", "pw");
    expect(sentKeys("opds_save_credential")).toEqual(expectedKeys("opds_save_credential"));
  });

  it("opds_load_credential", async () => {
    await credentialsService.load("https://example.com/opds", "reader");
    expect(sentKeys("opds_load_credential")).toEqual(expectedKeys("opds_load_credential"));
  });

  it("opds_delete_credential", async () => {
    await credentialsService.remove("https://example.com/opds", "reader");
    expect(sentKeys("opds_delete_credential")).toEqual(expectedKeys("opds_delete_credential"));
  });

  it("opds_list_saved_catalogs", async () => {
    await savedCatalogsService.list();
    expect(sentKeys("opds_list_saved_catalogs")).toEqual(expectedKeys("opds_list_saved_catalogs"));
  });

  it("opds_save_catalog", async () => {
    await savedCatalogsService.save("Example", "https://example.com/opds", "reader");
    expect(sentKeys("opds_save_catalog")).toEqual(expectedKeys("opds_save_catalog"));
  });

  it("opds_delete_catalog", async () => {
    await savedCatalogsService.delete("not-a-saved-catalog");
    expect(sentKeys("opds_delete_catalog")).toEqual(expectedKeys("opds_delete_catalog"));
  });

  it("covers every command in the fixture", () => {
    expect(Object.keys(commandArgs).sort()).toEqual([
      "check_download_space",
      "delete_offline_content",
      "download_opds_publication",
      "fetch_opds_catalog",
      "list_offline_library",
      "opds_cancel_download",
      "opds_delete_catalog",
      "opds_delete_credential",
      "opds_list_saved_catalogs",
      "opds_load_credential",
      "opds_save_catalog",
      "opds_save_credential",
      "open_offline_content",
      "refresh_offline_library",
      "resolve_opds_search",
    ]);
  });
});
