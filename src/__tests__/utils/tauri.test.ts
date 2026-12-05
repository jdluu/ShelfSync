import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/plugin-store", () => ({ load: vi.fn() }));

import { CommandError, safeInvoke } from "@/utils/tauri";

describe("safeInvoke", () => {
  beforeEach(() => {
    invoke.mockReset();
    (window as unknown as { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__ = {};
  });

  it("returns the command result", async () => {
    invoke.mockResolvedValue({ title: "Catalog" });
    await expect(safeInvoke("fetch_opds_catalog")).resolves.toEqual({ title: "Catalog" });
  });

  it("turns a backend error string into an Error carrying that message", async () => {
    invoke.mockRejectedValue("OPDS transport error: HTTP 401 Unauthorized");

    const error = await safeInvoke("fetch_opds_catalog").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(CommandError);
    expect((error as Error).message).toBe("OPDS transport error: HTTP 401 Unauthorized");
    expect((error as CommandError).command).toBe("fetch_opds_catalog");
  });

  it("keeps Error rejections unchanged", async () => {
    const original = new TypeError("ipc unavailable");
    invoke.mockRejectedValue(original);
    await expect(safeInvoke("anything")).rejects.toBe(original);
  });

  it("names the command when the backend gives no message", async () => {
    invoke.mockRejectedValue(undefined);
    await expect(safeInvoke("opds_save_catalog")).rejects.toThrow("opds_save_catalog failed");
  });

  it("returns the default outside Tauri without calling the backend", async () => {
    delete (window as unknown as { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__;
    await expect(safeInvoke("list", undefined, [])).resolves.toEqual([]);
    expect(invoke).not.toHaveBeenCalled();
  });
});
