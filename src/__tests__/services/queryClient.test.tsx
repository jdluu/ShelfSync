import { focusManager, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type React from "react";
import { describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/services/queryClient";

function renderCatalogQuery(fetchPage: () => Promise<string>) {
  const client = createQueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useQuery({ queryKey: ["opds", "catalog", "x"], queryFn: fetchPage }), {
    wrapper,
  });
}

describe("createQueryClient", () => {
  it("does not refetch a catalog page when the window regains focus", async () => {
    const fetchPage = vi.fn().mockResolvedValue("page");
    const { result } = renderCatalogQuery(fetchPage);
    await waitFor(() => expect(result.current.data).toBe("page"));

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    focusManager.setFocused(undefined);

    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("treats a freshly fetched page as fresh", async () => {
    const fetchPage = vi.fn().mockResolvedValue("page");
    const { result } = renderCatalogQuery(fetchPage);
    await waitFor(() => expect(result.current.data).toBe("page"));

    expect(result.current.isStale).toBe(false);
  });

  it("still refetches when asked explicitly", async () => {
    const fetchPage = vi.fn().mockResolvedValue("page");
    const { result } = renderCatalogQuery(fetchPage);
    await waitFor(() => expect(result.current.data).toBe("page"));

    await act(async () => {
      await result.current.refetch();
    });

    expect(fetchPage).toHaveBeenCalledTimes(2);
  });
});
