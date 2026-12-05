import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OpdsCatalogScreenContainer from "@/features/opds/OpdsCatalogScreenContainer";
import { opdsClient } from "@/services/opdsClient";
import type { Catalog, DownloadProgress, DownloadResult, Publication } from "@/types/opds";

const tauriState = vi.hoisted(() => ({ enabled: false }));

vi.mock("@/utils/tauri", () => ({
  isTauri: () => tauriState.enabled,
  isMobile: () => false,
  // Resolve with sensible defaults so consumers awaiting these (e.g.
  // savedCatalogsService.list()) never receive `undefined`.
  safeInvoke: vi.fn().mockResolvedValue([]),
  safeStoreLoad: vi.fn(),
}));

vi.mock("@/services/opdsClient", () => ({
  opdsClient: {
    fetchCatalog: vi.fn(),
    downloadPublication: vi.fn(),
    onAnyDownloadProgress: vi.fn(() => () => {}),
    cancelDownload: vi.fn().mockResolvedValue(true),
    resolveSearch: vi.fn(),
  },
}));

const CATALOG_URL = "https://example.com/opds";

const createPublication = (overrides?: Partial<Publication>): Publication => ({
  id: "pub-1",
  title: "Dune",
  authors: ["Frank Herbert"],
  languages: ["en"],
  categories: [],
  relations: [],
  descriptions: [],
  identifiers: {},
  links: [{ href: "https://example.com/dune.epub", media_type: "application/epub+zip" }],
  ...overrides,
});

const createCatalog = (overrides?: Partial<Catalog>): Catalog => ({
  title: "Test Catalog",
  authors: [],
  links: [],
  publications: [createPublication()],
  pagination: { page: 1, size: 20, total: 40, next: `${CATALOG_URL}?page=2` },
  ...overrides,
});

type RenderResult = ReturnType<typeof render> & {
  rerenderContainer: () => void;
  queryClient: QueryClient;
};

function renderContainer(): RenderResult {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const element: React.ReactElement = (
    <QueryClientProvider client={queryClient}>
      <OpdsCatalogScreenContainer />
    </QueryClientProvider>
  );

  const utils = render(element);
  return {
    ...utils,
    rerenderContainer: () => utils.rerender(element),
    queryClient,
  };
}

async function connectThroughForm(catalog: Catalog): Promise<void> {
  vi.mocked(opdsClient.fetchCatalog).mockResolvedValue(catalog);

  fireEvent.change(screen.getByLabelText("Catalog URL"), {
    target: { value: CATALOG_URL },
  });
  fireEvent.change(screen.getByLabelText("Username (optional)"), {
    target: { value: "alice" },
  });
  fireEvent.change(screen.getByLabelText("Password (optional)"), {
    target: { value: "secret" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Connect" }));

  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Disconnect" })).not.toBeNull();
  });
}

async function startEpubDownload(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Select download format" }));
  fireEvent.click(screen.getByRole("option", { name: "EPUB" }));
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Download Dune as EPUB" })).not.toBeNull();
  });
  fireEvent.click(screen.getByRole("button", { name: "Download Dune as EPUB" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  tauriState.enabled = false;
});

afterEach(() => {
  cleanup();
  tauriState.enabled = false;
});

describe("OpdsCatalogScreenContainer", () => {
  describe("catalog errors", () => {
    it("offers Retry after a failed load and shows the catalog once it succeeds", async () => {
      renderContainer();
      vi.mocked(opdsClient.fetchCatalog).mockRejectedValueOnce(new Error("HTTP 401 Unauthorized"));

      fireEvent.change(screen.getByLabelText("Catalog URL"), {
        target: { value: CATALOG_URL },
      });
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));

      const retry = await screen.findByRole("button", { name: "Retry" });
      expect(screen.getByText("HTTP 401 Unauthorized")).not.toBeNull();

      vi.mocked(opdsClient.fetchCatalog).mockResolvedValueOnce(createCatalog());
      fireEvent.click(retry);

      expect(await screen.findByText("Dune")).not.toBeNull();
      expect(screen.queryByText("HTTP 401 Unauthorized")).toBeNull();
      expect(opdsClient.fetchCatalog).toHaveBeenCalledTimes(2);
    });
  });

  describe("connect flow", () => {
    it("calls fetchCatalog with entered credentials once enabled and defaults content root to ShelfSync", async () => {
      const view = renderContainer();

      expect(opdsClient.fetchCatalog).not.toHaveBeenCalled();

      await connectThroughForm(createCatalog());

      expect(opdsClient.fetchCatalog).toHaveBeenCalledTimes(1);
      expect(vi.mocked(opdsClient.fetchCatalog).mock.calls[0]?.[0]).toEqual({
        url: CATALOG_URL,
        username: "alice",
        password: "secret",
        feed_url: null,
      });

      await waitFor(() => {
        expect(screen.queryByText("Dune")).not.toBeNull();
      });
      expect(
        view.queryClient
          .getQueryCache()
          .find({ queryKey: ["opds", "catalog", CATALOG_URL, "root"] }),
      ).toBeDefined();
    });

    it("does not fetch before connecting", async () => {
      renderContainer();

      fireEvent.change(screen.getByLabelText("Catalog URL"), {
        target: { value: CATALOG_URL },
      });
      fireEvent.change(screen.getByLabelText("Username (optional)"), {
        target: { value: "alice" },
      });
      fireEvent.change(screen.getByLabelText("Password (optional)"), {
        target: { value: "secret" },
      });

      await waitFor(() => {
        expect(screen.queryByRole("button", { name: "Connect" })).not.toBeNull();
      });

      expect(opdsClient.fetchCatalog).not.toHaveBeenCalled();
    });
  });

  describe("pagination", () => {
    it("follows the feed's next link and returns to the previous page", async () => {
      renderContainer();
      await connectThroughForm(createCatalog());
      await screen.findByText("Dune");

      vi.mocked(opdsClient.fetchCatalog).mockResolvedValueOnce(
        createCatalog({
          publications: [createPublication({ id: "pub-2", title: "Emma" })],
          pagination: { page: 1, size: 20, total: 40, next: null },
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: "Next page" }));

      expect(await screen.findByText("Emma")).not.toBeNull();
      expect(vi.mocked(opdsClient.fetchCatalog).mock.calls[1]?.[0]).toMatchObject({
        feed_url: `${CATALOG_URL}?page=2`,
      });
      expect(screen.getByText("Page 2 of 2")).not.toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Previous page" }));

      // Page 1 is still cached, so going back is instant.
      expect(await screen.findByText("Dune")).not.toBeNull();
      expect(screen.getByText("Page 1 of 2")).not.toBeNull();
    });

    it("opens a navigation entry inside the app and returns through the breadcrumb", async () => {
      renderContainer();
      await connectThroughForm(
        createCatalog({
          title: "Library Root",
          publications: [],
          pagination: null,
          navigation: [
            {
              id: "urn:new",
              title: "New Releases",
              href: `${CATALOG_URL}/new`,
              summary: "Latest additions",
            },
          ],
        }),
      );

      vi.mocked(opdsClient.fetchCatalog).mockResolvedValueOnce(
        createCatalog({ title: "New Releases" }),
      );
      fireEvent.click(await screen.findByRole("button", { name: /New Releases/ }));

      expect(await screen.findByText("Dune")).not.toBeNull();
      expect(vi.mocked(opdsClient.fetchCatalog).mock.calls[1]?.[0]).toMatchObject({
        feed_url: `${CATALOG_URL}/new`,
      });

      const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
      fireEvent.click(within(breadcrumb).getByRole("button", { name: "Catalog" }));

      expect(await screen.findByRole("heading", { name: "Library Root" })).not.toBeNull();
      expect(screen.queryByRole("navigation", { name: "Breadcrumb" })).toBeNull();
    });
  });

  describe("search", () => {
    it("opens the results feed for a query and shows it in the breadcrumb", async () => {
      renderContainer();
      await connectThroughForm(
        createCatalog({
          title: "Library Root",
          links: [
            {
              href: `${CATALOG_URL}/search.xml`,
              rel: "search",
              type: "application/opensearchdescription+xml",
            },
          ],
        }),
      );
      vi.mocked(opdsClient.resolveSearch).mockResolvedValueOnce(`${CATALOG_URL}/search?q=emma`);
      vi.mocked(opdsClient.fetchCatalog).mockResolvedValueOnce(
        createCatalog({
          title: "Results",
          publications: [createPublication({ id: "pub-2", title: "Emma" })],
          pagination: null,
        }),
      );

      fireEvent.change(await screen.findByRole("searchbox", { name: "Search this catalog" }), {
        target: { value: "emma" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Search" }));

      expect(await screen.findByText("Emma")).not.toBeNull();
      expect(opdsClient.resolveSearch).toHaveBeenCalledWith(
        expect.objectContaining({
          search_href: `${CATALOG_URL}/search.xml`,
          search_type: "application/opensearchdescription+xml",
          query: "emma",
        }),
      );
      expect(vi.mocked(opdsClient.fetchCatalog).mock.calls[1]?.[0]).toMatchObject({
        feed_url: `${CATALOG_URL}/search?q=emma`,
      });
      const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
      expect(within(breadcrumb).getByRole("button", { name: "Catalog" })).not.toBeNull();
    });

    it("explains why a search could not run and stays on the current feed", async () => {
      renderContainer();
      await connectThroughForm(
        createCatalog({
          links: [{ href: `${CATALOG_URL}/search.xml`, rel: "search", type: null }],
        }),
      );
      vi.mocked(opdsClient.resolveSearch).mockRejectedValueOnce(
        new Error("This catalog does not offer an OPDS search"),
      );

      fireEvent.change(await screen.findByRole("searchbox", { name: "Search this catalog" }), {
        target: { value: "emma" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Search" }));

      expect((await screen.findByRole("alert")).textContent).toContain("does not offer");
      expect(screen.getByText("Dune")).not.toBeNull();
      expect(opdsClient.fetchCatalog).toHaveBeenCalledTimes(1);
    });
  });

  describe("disconnect flow", () => {
    it("clears credential state, survives a rerender without leaking values or refetching", async () => {
      const { rerenderContainer } = renderContainer();

      await connectThroughForm(createCatalog());

      fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));

      expect(screen.queryByRole("button", { name: "Connect" })).not.toBeNull();
      const usernameInput = screen.getByLabelText("Username (optional)") as HTMLInputElement;
      const passwordInput = screen.getByLabelText("Password (optional)") as HTMLInputElement;
      expect(usernameInput.value).toBe("");
      expect(passwordInput.value).toBe("");

      rerenderContainer();

      const usernameAfterRerender = screen.getByLabelText(
        "Username (optional)",
      ) as HTMLInputElement;
      const passwordAfterRerender = screen.getByLabelText(
        "Password (optional)",
      ) as HTMLInputElement;
      expect(usernameAfterRerender.value).toBe("");
      expect(passwordAfterRerender.value).toBe("");

      await waitFor(() => {
        expect(screen.queryByRole("button", { name: "Connect" })).not.toBeNull();
      });
      expect(opdsClient.fetchCatalog).toHaveBeenCalledTimes(1);
      expect(opdsClient.downloadPublication).not.toHaveBeenCalled();
    });
  });

  describe("downloads", () => {
    it("downloads the selected format with the current catalog config and current download config", async () => {
      const publication = createPublication({ id: "pub-download-1" });
      renderContainer();

      await connectThroughForm(createCatalog({ publications: [publication] }));
      await waitFor(() => {
        expect(screen.queryByText("Dune")).not.toBeNull();
      });

      vi.mocked(opdsClient.downloadPublication).mockResolvedValue({
        localPath: "/downloads/ShelfSync/dune.epub",
        mediaType: "application/epub+zip",
      });

      await startEpubDownload();

      await waitFor(() => {
        expect(opdsClient.downloadPublication).toHaveBeenCalledTimes(1);
      });
      expect(opdsClient.downloadPublication).toHaveBeenCalledWith(
        {
          catalogUrl: CATALOG_URL,
          transientUsername: "alice",
          transientPassword: "secret",
        },
        publication,
        "application/epub+zip",
      );

      await waitFor(() => {
        expect(screen.queryByText("Download status: completed")).not.toBeNull();
      });
    });

    it("records a failed download error keyed by publication id", async () => {
      renderContainer();

      await connectThroughForm(
        createCatalog({ publications: [createPublication({ id: "pub-fail-1" })] }),
      );
      await waitFor(() => {
        expect(screen.queryByText("Dune")).not.toBeNull();
      });

      vi.mocked(opdsClient.downloadPublication).mockRejectedValue(new Error("Download failed"));

      await startEpubDownload();

      await waitFor(() => {
        expect(screen.queryByText("Download status: failed")).not.toBeNull();
      });

      const statusAlert = screen
        .getAllByRole("status")
        .find((element) => element.textContent?.includes("Download failed"));
      expect(statusAlert).toBeDefined();
      expect(statusAlert?.textContent).toContain("Download failed");
    });

    it("cancelling one download leaves another running", async () => {
      tauriState.enabled = true;
      vi.mocked(opdsClient.downloadPublication).mockImplementation(
        () => new Promise<DownloadResult>(() => {}),
      );

      renderContainer();
      await connectThroughForm(
        createCatalog({
          publications: [
            createPublication({ id: "pub-a", title: "Dune" }),
            createPublication({
              id: "pub-b",
              title: "Emma",
              links: [
                { href: "https://example.com/emma.epub", media_type: "application/epub+zip" },
              ],
            }),
          ],
        }),
      );
      await waitFor(() => {
        expect(screen.queryByText("Emma")).not.toBeNull();
      });

      for (const title of ["Dune", "Emma"]) {
        // A downloading card hides its format picker, so the pending one is always last.
        const formatButtons = screen.getAllByRole("button", { name: "Select download format" });
        fireEvent.click(formatButtons.at(title === "Dune" ? 0 : -1) as HTMLElement);
        fireEvent.click(screen.getByRole("option", { name: "EPUB" }));
        const download = await screen.findByRole("button", { name: `Download ${title} as EPUB` });
        fireEvent.click(download);
        await screen.findByRole("progressbar", { name: `Downloading ${title}` });
      }

      fireEvent.click(screen.getByRole("button", { name: "Cancel download of Dune" }));

      expect(opdsClient.cancelDownload).toHaveBeenCalledWith("pub-a");
      expect(opdsClient.cancelDownload).toHaveBeenCalledTimes(1);
      await waitFor(() => {
        expect(screen.queryByRole("progressbar", { name: "Downloading Dune" })).toBeNull();
      });
      expect(screen.getByRole("progressbar", { name: "Downloading Emma" })).not.toBeNull();
    });

    it("threads live per-publication progress percent into publication cards", async () => {
      tauriState.enabled = true;

      let progressCallback: ((progress: DownloadProgress) => void) | null = null;
      let resolveDownload: ((result: DownloadResult) => void) | null = null;

      vi.mocked(opdsClient.onAnyDownloadProgress).mockImplementation((callback) => {
        progressCallback = callback;
        return () => {};
      });
      vi.mocked(opdsClient.downloadPublication).mockImplementation(
        () =>
          new Promise<DownloadResult>((resolve) => {
            resolveDownload = resolve;
          }),
      );

      const publication = createPublication({ id: "pub-progress-e2e", title: "Dune" });
      renderContainer();

      await connectThroughForm(createCatalog({ publications: [publication] }));
      await waitFor(() => {
        expect(screen.queryByText("Dune")).not.toBeNull();
      });

      await startEpubDownload();

      await waitFor(() => {
        expect(progressCallback).not.toBeNull();
      });

      await act(async () => {
        progressCallback?.({
          publicationId: "pub-progress-e2e",
          bytesReceived: 50,
          totalBytes: 200,
          status: "downloading",
        });
      });

      const progressBar = screen.getByRole("progressbar", { name: "Downloading Dune" });
      expect(progressBar.getAttribute("value")).toBe("25");
      expect(screen.getByText("25%")).not.toBeNull();

      await act(async () => {
        progressCallback?.({
          publicationId: "pub-progress-e2e",
          bytesReceived: 200,
          totalBytes: 200,
          status: "downloading",
        });
      });
      expect(screen.getByText("100%")).not.toBeNull();

      await act(async () => {
        resolveDownload?.({
          localPath: "/downloads/ShelfSync/dune.epub",
          mediaType: "application/epub+zip",
        });
      });

      await waitFor(() => {
        expect(screen.queryByText("Download status: completed")).not.toBeNull();
      });
      expect(screen.queryByRole("progressbar")).toBeNull();
    });
  });
});
