import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { progressPercent, useDownloadRegistry } from "@/features/opds/useDownloadRegistry";
import { opdsClient } from "@/services/opdsClient";
import type { DownloadConfig, DownloadProgress, DownloadResult, Publication } from "@/types/opds";

vi.mock("@/services/opdsClient", () => ({
  opdsClient: {
    downloadPublication: vi.fn(),
    onAnyDownloadProgress: vi.fn(() => () => {}),
    cancelDownload: vi.fn().mockResolvedValue(true),
  },
}));

const config: DownloadConfig = {
  catalogUrl: "https://example.com/opds",
  transientUsername: "alice",
  transientPassword: "secret",
};

const EPUB = "application/epub+zip";

const makePublication = (id: string): Publication => ({
  id,
  title: `Book ${id}`,
  authors: [],
  languages: ["en"],
  categories: [],
  relations: [],
  descriptions: [],
  identifiers: {},
  links: [{ href: `/books/${id}.epub`, media_type: EPUB }],
});

type Deferred = {
  resolve: (result: DownloadResult) => void;
  reject: (error: unknown) => void;
};

/** Each downloadPublication call stays pending until the test settles it by id. */
function deferDownloads(): Map<string, Deferred> {
  const pending = new Map<string, Deferred>();
  vi.mocked(opdsClient.downloadPublication).mockImplementation(
    (_config, publication) =>
      new Promise<DownloadResult>((resolve, reject) => {
        pending.set(publication.id, { resolve, reject });
      }),
  );
  return pending;
}

let emitProgress: (progress: DownloadProgress) => void = () => {};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(opdsClient.cancelDownload).mockResolvedValue(true);
  vi.mocked(opdsClient.onAnyDownloadProgress).mockImplementation((callback) => {
    emitProgress = callback;
    return () => {
      emitProgress = () => {};
    };
  });
});

describe("useDownloadRegistry", () => {
  it("tracks concurrent downloads independently", async () => {
    const pending = deferDownloads();
    const onSettled = vi.fn();
    const { result } = renderHook(() => useDownloadRegistry({ onSettled }));

    let first!: Promise<DownloadResult>;
    act(() => {
      first = result.current.handleDownload(config, makePublication("a"), EPUB);
      void result.current.handleDownload(config, makePublication("b"), EPUB);
    });
    expect(result.current.downloadStatuses).toEqual({ a: "downloading", b: "downloading" });

    await act(async () => {
      pending.get("a")?.resolve({ localPath: "/lib/a.epub", mediaType: EPUB });
    });
    await expect(first).resolves.toEqual({ localPath: "/lib/a.epub", mediaType: EPUB });

    expect(result.current.downloadStatuses).toEqual({ a: "completed", b: "downloading" });
    expect(result.current.downloadLocalPaths.a).toBe("/lib/a.epub");
    expect(onSettled).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.get("b")?.reject(new Error("Server returned 500"));
    });
    expect(result.current.downloadStatuses).toEqual({ a: "completed", b: "failed" });
    expect(result.current.downloadErrors.b).toContain("Server returned 500");
    expect(result.current.downloadErrors.a).toBeNull();
    expect(onSettled).toHaveBeenCalledTimes(2);
  });

  it("routes progress to the publication it belongs to", async () => {
    deferDownloads();
    const { result } = renderHook(() => useDownloadRegistry());

    act(() => {
      void result.current.handleDownload(config, makePublication("a"), EPUB);
      void result.current.handleDownload(config, makePublication("b"), EPUB);
    });

    act(() => {
      emitProgress({
        publicationId: "a",
        bytesReceived: 25,
        totalBytes: 100,
        status: "downloading",
      });
      emitProgress({ publicationId: "b", bytesReceived: 3, totalBytes: 4, status: "downloading" });
      emitProgress({
        publicationId: "zzz",
        bytesReceived: 1,
        totalBytes: 2,
        status: "downloading",
      });
    });

    expect(result.current.downloadProgressPercents).toEqual({ a: 25, b: 75 });
  });

  it("subscribes to progress once per mount and unsubscribes on unmount", () => {
    const unsubscribe = vi.fn();
    vi.mocked(opdsClient.onAnyDownloadProgress).mockReturnValue(unsubscribe);
    const { rerender, unmount } = renderHook(() => useDownloadRegistry());

    rerender();
    rerender();
    expect(opdsClient.onAnyDownloadProgress).toHaveBeenCalledTimes(1);

    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("cancels only the requested publication and does not report it as failed", async () => {
    const pending = deferDownloads();
    const onSettled = vi.fn();
    const { result } = renderHook(() => useDownloadRegistry({ onSettled }));

    act(() => {
      void result.current.handleDownload(config, makePublication("a"), EPUB);
      void result.current.handleDownload(config, makePublication("b"), EPUB);
    });

    act(() => {
      result.current.cancelDownload("a");
    });
    expect(opdsClient.cancelDownload).toHaveBeenCalledWith("a");
    expect(opdsClient.cancelDownload).toHaveBeenCalledTimes(1);

    // The backend rejects the cancelled command.
    await act(async () => {
      pending.get("a")?.reject(new Error("Download cancelled"));
    });

    expect(result.current.downloadStatuses).toEqual({ a: "idle", b: "downloading" });
    expect(result.current.downloadErrors.a).toBeUndefined();
    expect(onSettled).not.toHaveBeenCalled();
  });

  it("ignores progress for a cancelled download", () => {
    deferDownloads();
    const { result } = renderHook(() => useDownloadRegistry());

    act(() => {
      void result.current.handleDownload(config, makePublication("a"), EPUB);
    });
    act(() => {
      result.current.cancelDownload("a");
    });
    act(() => {
      emitProgress({ publicationId: "a", bytesReceived: 5, totalBytes: 10, status: "downloading" });
    });

    expect(result.current.downloadProgressPercents.a).toBeUndefined();
  });

  it("does not start a second download of a publication already in flight", () => {
    deferDownloads();
    const { result } = renderHook(() => useDownloadRegistry());

    act(() => {
      void result.current.handleDownload(config, makePublication("a"), EPUB);
      void result.current.handleDownload(config, makePublication("a"), EPUB);
    });

    expect(opdsClient.downloadPublication).toHaveBeenCalledTimes(1);
  });

  it("can download a publication again after it failed", async () => {
    vi.mocked(opdsClient.downloadPublication)
      .mockRejectedValueOnce(new Error("Connection reset"))
      .mockResolvedValueOnce({ localPath: "/lib/a.epub", mediaType: EPUB });
    const { result } = renderHook(() => useDownloadRegistry());

    await act(async () => {
      await result.current.handleDownload(config, makePublication("a"), EPUB);
    });
    expect(result.current.downloadStatuses.a).toBe("failed");

    await act(async () => {
      await result.current.handleDownload(config, makePublication("a"), EPUB);
    });
    await waitFor(() => expect(result.current.downloadStatuses.a).toBe("completed"));
    expect(result.current.downloadErrors.a).toBeNull();
  });

  it("clears every entry", async () => {
    vi.mocked(opdsClient.downloadPublication).mockResolvedValue({
      localPath: "/lib/a.epub",
      mediaType: EPUB,
    });
    const { result } = renderHook(() => useDownloadRegistry());

    await act(async () => {
      await result.current.handleDownload(config, makePublication("a"), EPUB);
    });
    act(() => result.current.clearDownloads());

    expect(result.current.downloadStatuses).toEqual({});
    expect(result.current.downloadLocalPaths).toEqual({});
  });
});

describe("progressPercent", () => {
  const at = (bytesReceived: number, totalBytes: number | null): DownloadProgress => ({
    publicationId: "a",
    bytesReceived,
    totalBytes,
    status: "downloading",
  });

  it("is unknown without a total size", () => {
    expect(progressPercent(at(10, null))).toBeNull();
    expect(progressPercent(at(10, 0))).toBeNull();
  });

  it("rounds and clamps to 0..100", () => {
    expect(progressPercent(at(1, 3))).toBe(33);
    expect(progressPercent(at(150, 100))).toBe(100);
  });
});
