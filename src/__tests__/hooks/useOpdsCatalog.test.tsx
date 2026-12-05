import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { opdsQueries, shouldRetryCatalogFetch, useOpdsCatalog } from "@/hooks/useOpdsCatalog";
import { opdsClient } from "@/services/opdsClient";
import type { Catalog } from "@/types/opds";

const catalog: Catalog = { title: "Public Library", authors: [], links: [], publications: [] };

const createTestQueryClient = () => {
  return new QueryClient();
};

const createWrapper = (queryClient: QueryClient) => {
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

vi.mock("@/services/opdsClient", () => ({
  opdsClient: {
    fetchCatalog: vi.fn(),
  },
}));

describe("opdsQueries.catalog", () => {
  it("creates query key with URL and feed but never credentials", () => {
    const url = "https://example.com/opds";

    const queryKey = opdsQueries.catalog(url, `${url}/new`).queryKey;

    expect(queryKey).toEqual(["opds", "catalog", url, `${url}/new`]);
    expect(queryKey).not.toContain("username");
    expect(queryKey).not.toContain("password");
    expect(queryKey).not.toContain("testuser");
    expect(queryKey).not.toContain("testpass");
    expect(JSON.stringify(queryKey)).not.toMatch(/password|username/i);
  });

  it("creates unique keys for different URLs", () => {
    const key1 = opdsQueries.catalog("https://api1.example.com/opds", null).queryKey;
    const key2 = opdsQueries.catalog("https://api2.example.com/opds", null).queryKey;

    expect(key1).not.toEqual(key2);
  });

  it("creates unique keys for different feeds of one catalog", () => {
    const key1 = opdsQueries.catalog("https://example.com/opds", null).queryKey;
    const key2 = opdsQueries.catalog(
      "https://example.com/opds",
      "https://example.com/opds?page=2",
    ).queryKey;

    expect(key1).not.toEqual(key2);
  });
});

describe("useOpdsCatalog", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = createTestQueryClient();
  });

  afterEach(() => {
    queryClient.clear();
    vi.clearAllMocks();
  });

  it("is disabled by default when enabled is false", () => {
    const wrapper = createWrapper(queryClient);

    const { result } = renderHook(
      () => useOpdsCatalog("https://example.com/opds", "testuser", "testpass", null, false),
      { wrapper },
    );

    expect(result.current.isLoading).toBe(false);
    expect(result.current.isFetching).toBe(false);
    expect(result.current.data).toBeUndefined();
    expect(result.current.error).toBeNull();
  });

  it("fetches a public catalog with empty credentials", async () => {
    vi.mocked(opdsClient.fetchCatalog).mockResolvedValue(catalog);
    const wrapper = createWrapper(queryClient);

    const { result } = renderHook(
      () => useOpdsCatalog("https://example.com/opds", "", "", null, true),
      { wrapper },
    );

    await waitFor(() => expect(result.current.data).toEqual(catalog));
    expect(opdsClient.fetchCatalog).toHaveBeenCalledWith({
      url: "https://example.com/opds",
      username: "",
      password: "",
      feed_url: null,
    });
  });

  it("does not retry when the server rejects the credentials", async () => {
    vi.mocked(opdsClient.fetchCatalog).mockRejectedValue(
      new Error("OPDS transport error: HTTP 401 Unauthorized"),
    );
    const wrapper = createWrapper(queryClient);

    const { result } = renderHook(
      () => useOpdsCatalog("https://example.com/opds", "u", "wrong", null, true),
      { wrapper },
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(opdsClient.fetchCatalog).toHaveBeenCalledTimes(1);
  });

  it("fetches a linked feed of the catalog", async () => {
    vi.mocked(opdsClient.fetchCatalog).mockResolvedValue(catalog);
    const wrapper = createWrapper(queryClient);

    const { result } = renderHook(
      () =>
        useOpdsCatalog("https://example.com/opds", "", "", "https://example.com/opds/new", true),
      { wrapper },
    );

    await waitFor(() => expect(result.current.data).toEqual(catalog));
    expect(opdsClient.fetchCatalog).toHaveBeenCalledWith(
      expect.objectContaining({ feed_url: "https://example.com/opds/new" }),
    );
  });

  it("is disabled when URL is empty", () => {
    const wrapper = createWrapper(queryClient);

    const { result } = renderHook(() => useOpdsCatalog("", "testuser", "testpass", null, true), {
      wrapper,
    });

    expect(result.current.isLoading).toBe(false);
  });
});

describe("shouldRetryCatalogFetch", () => {
  it("retries a transient network failure once", () => {
    const error = new Error("OPDS transport error: connection reset");
    expect(shouldRetryCatalogFetch(0, error)).toBe(true);
    expect(shouldRetryCatalogFetch(2, error)).toBe(false);
  });

  it.each(["HTTP 401", "403 Forbidden", "404 Not Found", "Invalid URL: unable to parse"])(
    "never retries %s",
    (message) => {
      expect(shouldRetryCatalogFetch(0, new Error(message))).toBe(false);
    },
  );
});
