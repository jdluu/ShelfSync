import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsSidebar } from "@/components/layout/SettingsSidebar";
import { useSettingsStore } from "@/store/settingsStore";

vi.mock("@/utils/tauri", () => ({
  isTauri: () => false,
  isMobile: () => false,
  safeInvoke: vi.fn().mockResolvedValue(undefined),
  safeStoreLoad: vi.fn().mockRejectedValue(new Error("no store in tests")),
}));

vi.mock("@/utils/notifications", () => ({
  notifyError: vi.fn(async () => {}),
}));

const setEInkMode = vi.fn(async (enabled: boolean) => {
  useSettingsStore.setState({ eInkMode: enabled });
});

beforeEach(() => {
  // jsdom has no matchMedia; the theme switcher reads the system colour scheme.
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  setEInkMode.mockClear();
  useSettingsStore.setState({ eInkMode: false, setEInkMode });
});

afterEach(cleanup);

describe("SettingsSidebar", () => {
  it("shows the app version from package.json", () => {
    render(<SettingsSidebar isOpen onClose={() => {}} />);

    expect(screen.getByText("Version")).not.toBeNull();
    expect(screen.getByText(__APP_VERSION__)).not.toBeNull();
  });

  it("toggles e-ink mode through an accessible switch", () => {
    render(<SettingsSidebar isOpen onClose={() => {}} />);

    const eInk = screen.getByRole("switch", { name: "E-ink mode" }) as HTMLInputElement;
    expect(eInk.checked).toBe(false);

    fireEvent.click(eInk);

    expect(setEInkMode).toHaveBeenCalledWith(true);
    expect(eInk.checked).toBe(true);
  });

  it("opens a help article and returns to settings", () => {
    render(<SettingsSidebar isOpen onClose={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Connect to a catalog" }));

    expect(screen.getByRole("heading", { name: "Connect to a catalog" })).not.toBeNull();
    expect(screen.getByText(/works with any OPDS catalog/)).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Back to settings" }));

    expect(screen.getByRole("heading", { name: "Settings" })).not.toBeNull();
  });

  it("has no leftover host, role, or storage-folder controls", () => {
    render(<SettingsSidebar isOpen onClose={() => {}} />);

    expect(screen.queryByText(/host ip/i)).toBeNull();
    expect(screen.queryByText(/switch role/i)).toBeNull();
    expect(screen.queryByText(/calibre library/i)).toBeNull();
    expect(screen.queryByText(/offline storage/i)).toBeNull();
  });

  it("closes from the close button", () => {
    const onClose = vi.fn();
    render(<SettingsSidebar isOpen onClose={onClose} />);

    fireEvent.click(screen.getAllByRole("button", { name: "Close settings" })[1] as HTMLElement);

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
