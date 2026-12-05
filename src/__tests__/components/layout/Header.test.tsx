import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Header } from "@/components/layout/Header";

vi.mock("@/utils/tauri", () => ({
  isTauri: () => false,
  isMobile: () => false,
  safeInvoke: vi.fn().mockResolvedValue(undefined),
  safeStoreLoad: vi.fn().mockRejectedValue(new Error("no store in tests")),
}));

afterEach(cleanup);

describe("Header", () => {
  it("always shows the ShelfSync wordmark", () => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    render(<Header title="Catalog" />);

    const wordmark = screen.getByText("ShelfSync");
    expect(wordmark.className).not.toMatch(/\bhidden\b/);
  });
});
