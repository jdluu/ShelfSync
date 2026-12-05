import { useCallback, useEffect, useRef, useState } from "react";
import { opdsClient } from "@/services/opdsClient";
import type {
  DownloadConfig,
  DownloadProgress,
  DownloadResult,
  DownloadStatus,
  MediaType,
  Publication,
} from "@/types/opds";
import { formatOpdsErrorMessage } from "@/utils/notifyOpdsError";

export interface UseDownloadRegistryParams {
  /** Invoked whenever a download settles (completes or fails), not on cancel. */
  onSettled?: () => void | Promise<void>;
}

type Entry<T> = Record<string, T>;

function without<T>(record: Entry<T>, key: string): Entry<T> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}

export function progressPercent(progress: DownloadProgress): number | null {
  const { bytesReceived, totalBytes } = progress;
  if (!totalBytes || totalBytes <= 0) return null;
  return Math.min(100, Math.max(0, Math.round((bytesReceived / totalBytes) * 100)));
}

/**
 * Per-publication download state. Any number of downloads can run at once;
 * each keeps its own status, progress, error, and local path, and cancelling
 * one never touches another.
 */
export function useDownloadRegistry({ onSettled }: UseDownloadRegistryParams = {}) {
  const [downloadStatuses, setDownloadStatuses] = useState<Entry<DownloadStatus>>({});
  const [downloadErrors, setDownloadErrors] = useState<Entry<string | null>>({});
  const [downloadLocalPaths, setDownloadLocalPaths] = useState<Entry<string | null>>({});
  const [downloadProgressPercents, setDownloadProgressPercents] = useState<Entry<number | null>>(
    {},
  );

  /** Publications currently downloading; progress for anything else is ignored. */
  const activeRef = useRef(new Set<string>());
  /** Publications the reader cancelled; their rejection is not a failure. */
  const cancelledRef = useRef(new Set<string>());
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;

  useEffect(
    () =>
      opdsClient.onAnyDownloadProgress((progress) => {
        if (!activeRef.current.has(progress.publicationId)) return;
        if (progress.status !== "starting" && progress.status !== "downloading") return;
        setDownloadProgressPercents((prev) => ({
          ...prev,
          [progress.publicationId]: progressPercent(progress),
        }));
      }),
    [],
  );

  const handleDownload = useCallback(
    async (
      config: DownloadConfig,
      publication: Publication,
      format: MediaType,
    ): Promise<DownloadResult> => {
      const id = publication.id;
      if (activeRef.current.has(id)) {
        return { localPath: "", mediaType: format };
      }
      activeRef.current.add(id);
      cancelledRef.current.delete(id);
      setDownloadStatuses((prev) => ({ ...prev, [id]: "downloading" }));
      setDownloadErrors((prev) => ({ ...prev, [id]: null }));
      setDownloadLocalPaths((prev) => ({ ...prev, [id]: null }));
      setDownloadProgressPercents((prev) => ({ ...prev, [id]: null }));

      try {
        const result = await opdsClient.downloadPublication(config, publication, format);
        setDownloadStatuses((prev) => ({ ...prev, [id]: "completed" }));
        setDownloadLocalPaths((prev) => ({ ...prev, [id]: result.localPath }));
        setDownloadProgressPercents((prev) => ({ ...prev, [id]: 100 }));
        void onSettledRef.current?.();
        return result;
      } catch (error) {
        if (cancelledRef.current.delete(id)) {
          return { localPath: "", mediaType: format };
        }
        setDownloadStatuses((prev) => ({ ...prev, [id]: "failed" }));
        setDownloadErrors((prev) => ({
          ...prev,
          [id]: formatOpdsErrorMessage(error, "Download failed"),
        }));
        setDownloadProgressPercents((prev) => ({ ...prev, [id]: null }));
        void onSettledRef.current?.();
        return { localPath: "", mediaType: format };
      } finally {
        activeRef.current.delete(id);
      }
    },
    [],
  );

  const cancelDownload = useCallback((publicationId: string) => {
    if (!activeRef.current.has(publicationId)) return;
    cancelledRef.current.add(publicationId);
    activeRef.current.delete(publicationId);
    setDownloadStatuses((prev) => ({ ...prev, [publicationId]: "idle" }));
    setDownloadProgressPercents((prev) => without(prev, publicationId));
    setDownloadErrors((prev) => without(prev, publicationId));
    void opdsClient.cancelDownload(publicationId).catch(() => {});
  }, []);

  const clearDownloads = useCallback(() => {
    setDownloadStatuses({});
    setDownloadErrors({});
    setDownloadLocalPaths({});
    setDownloadProgressPercents({});
  }, []);

  return {
    downloadStatuses,
    downloadErrors,
    downloadLocalPaths,
    downloadProgressPercents,
    handleDownload,
    cancelDownload,
    clearDownloads,
  };
}

export type UseDownloadRegistryResult = ReturnType<typeof useDownloadRegistry>;
