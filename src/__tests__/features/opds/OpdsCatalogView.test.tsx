import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogPageCount, OpdsCatalogView, searchLink } from "@/features/opds/OpdsCatalogView";
import type { Catalog, Pagination, Publication } from "@/types/opds";

const createMockCatalog = (overrides?: Partial<Catalog>): Catalog => {
  return {
    title: "Test OPDS Catalog",
    authors: ["Test Author"],
    links: [],
    publications: [],
    ...overrides,
  };
};

const createMockPublication = (overrides?: Partial<Publication>): Publication => {
  return {
    id: "pub-1",
    title: "Test Publication",
    authors: ["Test Author"],
    languages: ["en"],
    categories: [],
    relations: [],
    descriptions: ["A test publication description"],
    links: [],
    identifiers: {},
    ...overrides,
  };
};

describe("OpdsCatalogView", () => {
  afterEach(cleanup);

  describe("loading state", () => {
    it("shows loading state when loading is true and no catalog", () => {
      render(
        <OpdsCatalogView
          catalog={undefined}
          loading={true}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("Loading catalog...")).not.toBeNull();
    });

    it("renders skeleton cards during loading", () => {
      render(
        <OpdsCatalogView
          catalog={undefined}
          loading={true}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      const skeletonCards = document.querySelectorAll(".animate-pulse");
      expect(skeletonCards.length).toBeGreaterThan(0);
    });

    it("does not show skeleton cards when catalog exists during loading", () => {
      const catalog = createMockCatalog({ title: "Existing Catalog" });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={true}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("Existing Catalog")).not.toBeNull();
    });
  });

  describe("error state with retry", () => {
    it("shows error alert when error is present", () => {
      render(
        <OpdsCatalogView
          catalog={undefined}
          loading={false}
          error="Connection failed"
          page={1}
          onPageChange={vi.fn()}
          onRetry={vi.fn()}
        />,
      );

      expect(screen.getByRole("alert")).not.toBeNull();
      expect(screen.getByText("Unable to load catalog")).not.toBeNull();
      expect(screen.getByText("Connection failed")).not.toBeNull();
    });

    it("shows retry button when onRetry is provided", () => {
      const onRetry = vi.fn();
      render(
        <OpdsCatalogView
          catalog={undefined}
          loading={false}
          error="Connection failed"
          page={1}
          onPageChange={vi.fn()}
          onRetry={onRetry}
        />,
      );

      expect(screen.getByText("Retry")).not.toBeNull();
    });

    it("calls onRetry when retry button is clicked", () => {
      const onRetry = vi.fn();
      render(
        <OpdsCatalogView
          catalog={undefined}
          loading={false}
          error="Connection failed"
          page={1}
          onPageChange={vi.fn()}
          onRetry={onRetry}
        />,
      );

      fireEvent.click(screen.getByText("Retry"));
      expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it("does not show retry button when onRetry is not provided", () => {
      render(
        <OpdsCatalogView
          catalog={undefined}
          loading={false}
          error="Connection failed"
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.queryByText("Retry")).toBeNull();
    });

    it("stamps the alert retry action with the shared small outline error button classes", () => {
      render(
        <OpdsCatalogView
          catalog={undefined}
          loading={false}
          error="Connection failed"
          page={1}
          onPageChange={vi.fn()}
          onRetry={vi.fn()}
        />,
      );

      const retry = screen.getByRole("button", { name: /Retry/ });
      const classes = (retry.getAttribute("class") ?? "").split(" ");
      expect(classes).toContain("btn");
      expect(classes).toContain("btn-sm");
      expect(classes).toContain("btn-outline");
      expect(classes).toContain("btn-error");
      expect(retry.getAttribute("type")).toBe("button");
    });

    it("calls onRetry when Retry is clicked", () => {
      const onRetry = vi.fn();
      render(
        <OpdsCatalogView
          catalog={undefined}
          loading={false}
          error="Connection failed"
          page={1}
          onPageChange={vi.fn()}
          onRetry={onRetry}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(onRetry).toHaveBeenCalledTimes(1);
    });
  });

  describe("empty catalog", () => {
    it("shows no catalog message when catalog is undefined", () => {
      render(
        <OpdsCatalogView
          catalog={undefined}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("No Catalog Loaded")).not.toBeNull();
    });

    it("shows empty publications state when catalog has no publications", () => {
      const catalog = createMockCatalog();
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("No Publications Found")).not.toBeNull();
    });
  });

  describe("root navigation links", () => {
    it("renders catalog title as heading", () => {
      const catalog = createMockCatalog({ title: "My OPDS Feed" });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      const heading = screen.getByRole("heading", { level: 2 });
      expect(heading.textContent).toBe("My OPDS Feed");
    });

    it("offers the feed's section links and opens them inside the app", () => {
      const feed = "application/atom+xml;profile=opds-catalog;kind=acquisition";
      const catalog = createMockCatalog({
        links: [
          {
            href: "https://example.com/popular",
            title: "Popular",
            rel: "http://opds-spec.org/sort/popular",
            type: feed,
          },
          {
            href: "https://example.com/new",
            title: "New",
            rel: "http://opds-spec.org/sort/new",
            type: feed,
          },
          { href: "https://example.com/page/1", title: "This Page", rel: "self", type: feed },
          { href: "https://example.com/page/2", title: "Next", rel: "next", type: feed },
          {
            href: "https://example.com/search.xml",
            title: "Search",
            rel: "search",
            type: "application/opensearchdescription+xml",
          },
          {
            href: "https://example.com/site",
            title: "Website",
            rel: "alternate",
            type: "text/html",
          },
        ],
      });
      const onOpenFeed = vi.fn();
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          onOpenFeed={onOpenFeed}
        />,
      );

      const sections = screen.getByRole("navigation", { name: "Catalog sections" });
      expect(
        within(sections)
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Popular", "New"]);
      // Nothing navigates the app window away to a raw feed.
      expect(sections.querySelector("a")).toBeNull();

      fireEvent.click(within(sections).getByRole("button", { name: "Popular" }));
      expect(onOpenFeed).toHaveBeenCalledWith("https://example.com/popular", "Popular");
    });

    it("lists navigation entries as places to browse instead of books", () => {
      const onOpenFeed = vi.fn();
      render(
        <OpdsCatalogView
          catalog={createMockCatalog({
            publications: [],
            navigation: [
              { id: "a", title: "By Author", href: "https://example.com/authors", summary: null },
              {
                id: "b",
                title: "New Releases",
                href: "https://example.com/new",
                summary: "Latest",
              },
            ],
          })}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          onOpenFeed={onOpenFeed}
        />,
      );

      const browse = screen.getByRole("navigation", { name: "Browse" });
      fireEvent.click(within(browse).getByRole("button", { name: /New Releases/ }));
      expect(onOpenFeed).toHaveBeenCalledWith("https://example.com/new", "New Releases");
      // A navigation feed with no books is not "empty".
      expect(screen.queryByText("No Publications Found")).toBeNull();
    });

    it("shows the trail back to the catalog root", () => {
      const onNavigateTo = vi.fn();
      render(
        <OpdsCatalogView
          catalog={createMockCatalog({ title: "Science Fiction" })}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          trail={["Catalog", "By Genre", "Science Fiction"]}
          onNavigateTo={onNavigateTo}
        />,
      );

      const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
      expect(
        within(breadcrumb)
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Catalog", "By Genre"]);
      fireEvent.click(within(breadcrumb).getByRole("button", { name: "By Genre" }));
      expect(onNavigateTo).toHaveBeenCalledWith(1);
    });

    it("renders updated date", () => {
      const catalog = createMockCatalog({
        updated: "2024-01-15T10:00:00Z",
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText(/Last updated:/)).not.toBeNull();
    });

    it("renders catalog authors", () => {
      const catalog = createMockCatalog({
        authors: ["Jane Doe", "John Smith"],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("By: Jane Doe, John Smith")).not.toBeNull();
    });
  });

  describe("publication metadata", () => {
    it("renders publication title", () => {
      const catalog = createMockCatalog({
        publications: [createMockPublication({ title: "Dune", authors: ["Frank Herbert"] })],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("Dune")).not.toBeNull();
    });

    it("renders publication authors", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({ title: "Dune", authors: ["Frank Herbert", "Richard Bachman"] }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("Frank Herbert, Richard Bachman")).not.toBeNull();
    });

    it("renders publication series with index", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            title: "Dune Messiah",
            series: { name: "Dune", index: 2 },
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("Dune #2")).not.toBeNull();
    });
  });

  describe("multiple acquisition formats", () => {
    it("renders acquisition format labels", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            title: "Test Book",
            links: [
              { href: "https://example.com/book.epub", media_type: "application/epub+zip" },
              { href: "https://example.com/book.pdf", media_type: "application/pdf" },
            ],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("EPUB")).not.toBeNull();
      expect(screen.getByText("PDF")).not.toBeNull();
    });

    it("renders unknown media types as badges with full type name", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            title: "Custom Format Book",
            links: [
              {
                href: "https://example.com/book.custom",
                media_type: "application/x-custom-format",
              },
            ],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("application/x-custom-format")).not.toBeNull();
    });

    it("does not render format badges when no media types", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            title: "No Formats Book",
            links: [],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.queryByText("EPUB")).toBeNull();
    });
  });

  describe("pagination", () => {
    it("renders pagination controls when pagination exists", () => {
      const catalog = createMockCatalog({
        publications: [createMockPublication()],
        pagination: { page: 1, size: 20, total: 100 },
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByRole("navigation", { name: "Pagination" })).not.toBeNull();
      expect(screen.getByText("Previous")).not.toBeNull();
      expect(screen.getByText("Next")).not.toBeNull();
    });

    it("calls onPageChange with previous page", () => {
      const onPageChange = vi.fn();
      const catalog = createMockCatalog({
        publications: [createMockPublication()],
        pagination: { page: 2, size: 20, next: "https://example.com/page/3" },
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={2}
          onPageChange={onPageChange}
        />,
      );

      fireEvent.click(screen.getByText("Previous"));
      expect(onPageChange).toHaveBeenCalledWith(1);
    });

    it("calls onPageChange with next page", () => {
      const onPageChange = vi.fn();
      const catalog = createMockCatalog({
        publications: [createMockPublication()],
        pagination: { page: 1, size: 20, next: "https://example.com/page/2" },
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={onPageChange}
        />,
      );

      fireEvent.click(screen.getByText("Next"));
      expect(onPageChange).toHaveBeenCalledWith(2);
    });

    it("disables previous button on first page", () => {
      const catalog = createMockCatalog({
        publications: [createMockPublication()],
        pagination: { page: 1, size: 20 },
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      const prevBtn = screen.getByText("Previous");
      expect(prevBtn.hasAttribute("disabled")).toBe(true);
    });

    it("exposes each page action via its aria-label", () => {
      const catalog = createMockCatalog({
        publications: [createMockPublication()],
        pagination: { page: 2, size: 20, next: "https://example.com/page/3" },
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={2}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByRole("button", { name: "Previous page" })).not.toBeNull();
      expect(screen.getByRole("button", { name: "Next page" })).not.toBeNull();
    });

    it("stamps each page action with the shared small outline button classes and type", () => {
      const catalog = createMockCatalog({
        publications: [createMockPublication()],
        pagination: { page: 2, size: 20, next: "https://example.com/page/3" },
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={2}
          onPageChange={vi.fn()}
        />,
      );

      for (const name of ["Previous page", "Next page"]) {
        const button = screen.getByRole("button", { name });
        expect(button.getAttribute("class")).toBe("btn btn-outline btn-sm");
        expect(button.getAttribute("type")).toBe("button");
      }
    });

    it("disables next button when the catalog has no next pagination link", () => {
      const catalog = createMockCatalog({
        publications: [createMockPublication()],
        pagination: { page: 1, size: 20 },
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByRole("button", { name: "Next page" }).hasAttribute("disabled")).toBe(true);
    });

    it("enables next button when the catalog exposes a next pagination link", () => {
      const catalog = createMockCatalog({
        publications: [createMockPublication()],
        pagination: { page: 1, size: 20, next: "https://example.com/page/2" },
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByRole("button", { name: "Next page" }).hasAttribute("disabled")).toBe(
        false,
      );
    });
  });

  describe("with download props", () => {
    it("passes download props to publication cards", () => {
      const onDownload = vi.fn();
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            title: "Downloadable Book",
            links: [{ href: "https://example.com/book.epub", media_type: "application/epub+zip" }],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          downloadConfig={{
            catalogUrl: "https://example.com/opds",
            transientUsername: "user",
            transientPassword: "pass",
          }}
          onDownload={onDownload}
        />,
      );

      const button = screen.getByRole("button", { name: "Select download format" });
      expect(button).not.toBeNull();
    });

    it("passes download status to publication cards", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            id: "pub-status-1",
            title: "Book with Download",
            links: [{ href: "https://example.com/book.epub", media_type: "application/epub+zip" }],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          downloadConfig={{
            catalogUrl: "https://example.com/opds",
          }}
          onDownload={vi.fn()}
          downloadStatuses={{ "pub-status-1": "downloading" }}
        />,
      );

      expect(screen.getAllByText(/downloading/i).length).toBeGreaterThan(0);
    });

    it("passes download error to publication cards", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            id: "pub-error-1",
            title: "Error Book",
            links: [{ href: "https://example.com/book.epub", media_type: "application/epub+zip" }],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          downloadConfig={{
            catalogUrl: "https://example.com/opds",
          }}
          onDownload={vi.fn()}
          downloadErrors={{ "pub-error-1": "Network error" }}
          downloadStatuses={{ "pub-error-1": "failed" }}
        />,
      );

      expect(screen.getByText(/Network error/i)).not.toBeNull();
    });

    it("does not show download section for publications without EPUB/PDF links", () => {
      const onDownload = vi.fn();
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            title: "Non-downloadable Book",
            links: [{ href: "https://example.com/book.html", media_type: "text/html" }],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          downloadConfig={{
            catalogUrl: "https://example.com/opds",
          }}
          onDownload={onDownload}
        />,
      );

      expect(screen.queryByRole("button", { name: "Select download format" })).toBeNull();
    });

    it("does not show download section without onDownload callback", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            title: "Test Book",
            links: [{ href: "https://example.com/book.epub", media_type: "application/epub+zip" }],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          downloadConfig={{
            catalogUrl: "https://example.com/opds",
          }}
        />,
      );

      expect(screen.queryByRole("button", { name: "Select download format" })).toBeNull();
    });

    it("preserves existing behavior when download props are absent", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            title: "Regular Book",
            authors: ["Author"],
            links: [
              { href: "https://example.com/book.epub", media_type: "application/epub+zip" },
              { href: "https://example.com/book.pdf", media_type: "application/pdf" },
            ],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
        />,
      );

      expect(screen.getByText("EPUB")).not.toBeNull();
      expect(screen.getByText("PDF")).not.toBeNull();
      expect(screen.getByRole("list", { name: /Available formats/i })).not.toBeNull();
    });

    it("renders a determinate progress bar for the downloading publication when progress is known", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            id: "pub-progress-1",
            title: "Progressing Book",
            links: [{ href: "https://example.com/book.epub", media_type: "application/epub+zip" }],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          downloadConfig={{
            catalogUrl: "https://example.com/opds",
          }}
          onDownload={vi.fn()}
          downloadStatuses={{ "pub-progress-1": "downloading" }}
          downloadProgress={{ "pub-progress-1": 37 }}
        />,
      );

      const progressBar = screen.getByRole("progressbar", { name: "Downloading Progressing Book" });
      expect(progressBar.getAttribute("value")).toBe("37");
      expect(screen.getByText("37%")).not.toBeNull();
    });

    it("renders an indeterminate progress bar when progress is not yet known", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            id: "pub-progress-2",
            title: "Unknown Size Book",
            links: [{ href: "https://example.com/book.epub", media_type: "application/epub+zip" }],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          downloadConfig={{
            catalogUrl: "https://example.com/opds",
          }}
          onDownload={vi.fn()}
          downloadStatuses={{ "pub-progress-2": "downloading" }}
          downloadProgress={{ "pub-progress-2": null }}
        />,
      );

      const progressBar = screen.getByRole("progressbar", {
        name: "Downloading Unknown Size Book",
      });
      expect(progressBar.hasAttribute("value")).toBe(false);
      expect(screen.queryByText(/%$/)).toBeNull();
    });

    it("does not render a progress bar for publications that are not downloading", () => {
      const catalog = createMockCatalog({
        publications: [
          createMockPublication({
            id: "pub-progress-3",
            title: "Idle Book",
            links: [{ href: "https://example.com/book.epub", media_type: "application/epub+zip" }],
          }),
        ],
      });
      render(
        <OpdsCatalogView
          catalog={catalog}
          loading={false}
          error={null}
          page={1}
          onPageChange={vi.fn()}
          downloadConfig={{
            catalogUrl: "https://example.com/opds",
          }}
          onDownload={vi.fn()}
          downloadStatuses={{ "pub-progress-3": "idle" }}
          downloadProgress={{ "pub-progress-3": 80 }}
        />,
      );

      expect(screen.queryByRole("progressbar")).toBeNull();
      expect(screen.queryByText("80%")).toBeNull();
    });
  });
});

describe("catalogPageCount", () => {
  const pagination = (over: Partial<Pagination>): Pagination => ({
    page: 1,
    size: 8,
    total: 40,
    next: "https://example.com/opds?page=2",
    ...over,
  });

  it("divides total results by page size", () => {
    expect(catalogPageCount(pagination({}), 1)).toBe(5);
  });

  it("treats a page without a next link as the last page", () => {
    expect(catalogPageCount(pagination({ next: null, size: 3 }), 5)).toBe(5);
  });

  it("never reports fewer pages than the next link implies", () => {
    expect(catalogPageCount(pagination({ total: 10, size: 8 }), 3)).toBe(4);
  });

  it("is unknown without a total", () => {
    expect(catalogPageCount(pagination({ total: null }), 1)).toBeNull();
  });
});

describe("OpdsCatalogView pagination label", () => {
  it("shows the page count, not the result count", () => {
    render(
      <OpdsCatalogView
        catalog={{
          title: "Gutenberg",
          authors: [],
          links: [],
          publications: [],
          pagination: { page: 1, size: 8, total: 40, next: "https://example.com/opds?page=2" },
        }}
        loading={false}
        error={null}
        page={1}
        onPageChange={() => {}}
      />,
    );
    expect(screen.getByText("Page 1 of 5")).not.toBeNull();
    cleanup();
  });
});

describe("catalog search", () => {
  afterEach(cleanup);

  const searchable = createMockCatalog({
    links: [
      { href: "https://example.com/opds", rel: "self", type: "application/atom+xml" },
      { href: "https://example.com/search.xml", rel: "search", type: null },
    ],
  });

  it("finds the feed's search link", () => {
    expect(searchLink(searchable.links)?.href).toBe("https://example.com/search.xml");
    expect(searchLink([])).toBeUndefined();
  });

  it("offers no search box when the feed has no search link", () => {
    render(
      <OpdsCatalogView
        catalog={createMockCatalog()}
        loading={false}
        error={null}
        page={1}
        onPageChange={() => {}}
        onSearch={vi.fn()}
      />,
    );
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("submits the trimmed query with the search link", async () => {
    const onSearch = vi.fn().mockResolvedValue(undefined);
    render(
      <OpdsCatalogView
        catalog={searchable}
        loading={false}
        error={null}
        page={1}
        onPageChange={() => {}}
        onSearch={onSearch}
      />,
    );
    const button = screen.getByRole("button", { name: "Search" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search this catalog" }), {
      target: { value: "  dune " },
    });
    fireEvent.click(button);

    expect(onSearch).toHaveBeenCalledWith(
      expect.objectContaining({ href: "https://example.com/search.xml" }),
      "dune",
    );
  });
});
