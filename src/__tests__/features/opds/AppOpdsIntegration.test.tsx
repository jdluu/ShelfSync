import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { useSettingsStore } from "@/store/settingsStore";

vi.mock("@/features/opds/OpdsCatalogScreenContainer", () => ({
  default: () => <div data-testid="mock-opds-container">Mocked OPDS Container</div>,
}));

vi.mock("@/features/library/LibraryScreen", () => ({
  default: () => <div data-testid="mock-library">Mocked Library</div>,
}));

vi.mock("@/store/settingsStore", () => ({
  useSettingsStore: vi.fn(),
}));

vi.mock("@/hooks/useUpdater", () => ({
  useUpdater: () => ({ checkForUpdates: vi.fn() }),
}));

describe("OPDS app shell integration", () => {
  afterEach(cleanup);

  beforeEach(() => {
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: vi.fn(),
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn(),
      },
      writable: true,
    });

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const libraryState = {
      eInkMode: false,
      setEInkMode: vi.fn(),
      loadSettings: vi.fn().mockResolvedValue(undefined),
    };
    (useSettingsStore as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      (selector?: (state: typeof libraryState) => unknown) =>
        (selector ? selector(libraryState) : libraryState) as unknown,
    );
  });

  it("renders the OPDS catalog screen directly without role selection", async () => {
    render(<App />);

    expect(await screen.findByTestId("mock-opds-container")).toBeDefined();
    expect(screen.queryByText("Choose Your Role")).toBeNull();
  });

  it("switches between the catalog and the on-device library", async () => {
    render(<App />);

    const catalog = await screen.findByTestId("mock-opds-container");
    expect(screen.getByRole("button", { name: "Catalog" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.queryByTestId("mock-library")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Library" }));

    expect(await screen.findByTestId("mock-library")).toBeDefined();
    expect(screen.getByRole("button", { name: "Library" }).getAttribute("aria-current")).toBe(
      "page",
    );
    // The catalog stays mounted (keeping its connection) but is hidden.
    expect(catalog.isConnected).toBe(true);
    expect(catalog.closest("[hidden]")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Catalog" }));
    expect(catalog.closest("[hidden]")).toBeNull();
  });
});
