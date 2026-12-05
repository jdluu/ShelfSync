import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCatalogConnection } from "@/features/opds/useCatalogConnection";
import type { SavedCatalog } from "@/services/savedCatalogs";

const tauriState = vi.hoisted(() => ({ enabled: true }));
const invoke = vi.hoisted(() => vi.fn());

vi.mock("@/utils/tauri", () => ({
  isTauri: () => tauriState.enabled,
  isMobile: () => false,
  safeInvoke: invoke,
}));

const saved = (overrides: Partial<SavedCatalog> = {}): SavedCatalog => ({
  id: "c1",
  name: "Home server",
  url: "https://books.example/opds",
  username: "alice",
  added_at: "0",
  ...overrides,
});

describe("useCatalogConnection", () => {
  beforeEach(() => {
    tauriState.enabled = true;
    invoke.mockReset();
    invoke.mockResolvedValue(null);
  });

  it("connects to a public catalog without credentials and stores nothing", () => {
    const { result } = renderHook(() => useCatalogConnection());

    act(() =>
      result.current.connect({ url: "https://public.example/opds", username: "", password: "" }),
    );

    expect(result.current.connected).toBe(true);
    expect(result.current.username).toBe("");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("hands the password to the credential store, scoped to the catalog origin", () => {
    const { result } = renderHook(() => useCatalogConnection());

    act(() =>
      result.current.connect({
        url: "https://books.example/opds/v1.2/catalog",
        username: "alice",
        password: "s3cret",
      }),
    );

    expect(result.current.connected).toBe(true);
    expect(invoke).toHaveBeenCalledWith("opds_save_credential", {
      provider: "opds",
      origin: "https://books.example",
      username: "alice",
      password: "s3cret",
    });
  });

  it("reconnects to a saved catalog with its stored password", async () => {
    invoke.mockImplementation(async (command: string) =>
      command === "opds_load_credential" ? { username: "alice", password: "s3cret" } : null,
    );
    const { result } = renderHook(() => useCatalogConnection());

    await act(() => result.current.connectToSaved(saved()));

    expect(result.current.connected).toBe(true);
    expect(result.current.password).toBe("s3cret");
    expect(result.current.credentialNotice).toBeNull();
  });

  it("asks for the password when a saved catalog has none stored", async () => {
    const { result } = renderHook(() => useCatalogConnection());

    await act(() => result.current.connectToSaved(saved()));

    expect(result.current.connected).toBe(false);
    expect(result.current.url).toBe("https://books.example/opds");
    expect(result.current.username).toBe("alice");
    expect(result.current.credentialNotice).toBe("Enter the password for alice to connect.");
  });

  it("asks for the password when the credential store fails", async () => {
    invoke.mockRejectedValue("credential storage error: corrupt");
    const { result } = renderHook(() => useCatalogConnection());

    await act(() => result.current.connectToSaved(saved()));

    expect(result.current.connected).toBe(false);
    expect(result.current.credentialNotice).toMatch(/password for alice/);
  });

  it("connects straight away to a saved public catalog", async () => {
    const { result } = renderHook(() => useCatalogConnection());

    await act(() => result.current.connectToSaved(saved({ username: "" })));

    expect(result.current.connected).toBe(true);
    expect(invoke).not.toHaveBeenCalled();
  });

  it("forgets the session credentials on disconnect", () => {
    const onDisconnect = vi.fn();
    const { result } = renderHook(() => useCatalogConnection({ onDisconnect }));
    act(() =>
      result.current.connect({ url: "https://books.example/opds", username: "a", password: "p" }),
    );

    act(() => result.current.disconnect());

    expect(result.current.connected).toBe(false);
    expect(result.current.username).toBe("");
    expect(result.current.password).toBe("");
    expect(onDisconnect).toHaveBeenCalledOnce();
  });
});
