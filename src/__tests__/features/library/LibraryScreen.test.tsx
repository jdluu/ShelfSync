import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LibraryScreen } from "@/features/library/LibraryScreen";
import type { OfflineLibraryRecord, OfflineLibrarySnapshot } from "@/types/offline";
import { safeInvoke } from "@/utils/tauri";

const platform = vi.hoisted(() => ({ tauri: true, mobile: false }));

vi.mock("@/utils/tauri", () => ({
  isTauri: () => platform.tauri,
  isMobile: () => platform.mobile,
  safeInvoke: vi.fn().mockResolvedValue(null),
}));

const record = (id: number, title: string, author: string): OfflineLibraryRecord => ({
  publication_id: id,
  account_id: 1,
  provider: "opds",
  canonical_id: `urn:${id}`,
  metadata_json: JSON.stringify({ title, authors: [author] }),
  publication_available: true,
  acquisition_id: id,
  media_type: "application/epub+zip",
  canonical_url: `https://example.com/${id}.epub`,
  revision_id: id,
  is_current_revision: true,
  local_relative_path: `${id}/book.epub`,
  expected_length: 2_097_152,
  job_state: "completed",
  job_error: null,
  updated_at: id,
});

let library: OfflineLibrarySnapshot;

function routeInvoke() {
  vi.mocked(safeInvoke).mockImplementation(async (command: string, args?: unknown) => {
    if (command === "list_offline_library") return structuredClone(library);
    if (command === "delete_offline_content") {
      const { revision_id } = args as { revision_id: number };
      library.complete = library.complete.filter((r) => r.revision_id !== revision_id);
      return { revision_id, deleted_file: true };
    }
    return null;
  });
}

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LibraryScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  platform.tauri = true;
  platform.mobile = false;
  library = {
    complete: [record(1, "Dune", "Frank Herbert"), record(2, "Emma", "Jane Austen")],
    downloading: [],
    failed: [],
    unavailable: [],
    superseded: [],
  };
  routeInvoke();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("LibraryScreen", () => {
  it("lists the books stored on this device with format and size", async () => {
    renderScreen();

    expect(await screen.findByRole("heading", { name: "Dune" })).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Emma" })).not.toBeNull();
    expect(screen.getByText("2 books")).not.toBeNull();
    expect(screen.getAllByText("EPUB · 2.0 MB")).toHaveLength(2);
  });

  it("filters by title or author as you type", async () => {
    renderScreen();
    await screen.findByRole("heading", { name: "Dune" });

    fireEvent.change(screen.getByRole("searchbox", { name: "Search your library" }), {
      target: { value: "austen" },
    });

    expect(screen.queryByRole("heading", { name: "Dune" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Emma" })).not.toBeNull();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search your library" }), {
      target: { value: "tolstoy" },
    });
    expect(screen.getByText(/No books match/)).not.toBeNull();
  });

  it("opens a book in the system's default app", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Open Dune" }));

    await waitFor(() => {
      expect(safeInvoke).toHaveBeenCalledWith("open_offline_content", { revision_id: 1 });
    });
  });

  it("hides Open on mobile, where files cannot be handed to another app yet", async () => {
    platform.mobile = true;
    renderScreen();
    await screen.findByRole("heading", { name: "Dune" });

    expect(screen.queryByRole("button", { name: "Open Dune" })).toBeNull();
  });

  it("deletes a book only after the user confirms", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Delete Dune from this device" }));
    expect(safeInvoke).not.toHaveBeenCalledWith("delete_offline_content", expect.anything());

    fireEvent.click(screen.getByRole("button", { name: "Confirm deleting Dune from this device" }));

    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Dune" })).toBeNull();
    });
    expect(safeInvoke).toHaveBeenCalledWith("delete_offline_content", { revision_id: 1 });
    expect(screen.getByText("1 book")).not.toBeNull();
  });

  it("can back out of a delete", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Delete Dune from this device" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));

    expect(screen.getByRole("button", { name: "Delete Dune from this device" })).not.toBeNull();
    expect(safeInvoke).not.toHaveBeenCalledWith("delete_offline_content", expect.anything());
  });

  it("explains an empty library", async () => {
    library.complete = [];
    renderScreen();

    expect(await screen.findByText("No books on this device yet")).not.toBeNull();
  });
});
