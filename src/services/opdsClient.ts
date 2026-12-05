import { listen } from "@tauri-apps/api/event";
import { formatRegistry } from "@/services/formatRegistry";
import type {
  AcquisitionFormat,
  Catalog,
  DownloadConfig,
  DownloadProgress,
  DownloadResult,
  FetchOpdsCatalogParams,
  MediaType,
  Publication,
  ResolveOpdsSearchParams,
} from "@/types/opds";
import { findAcquisitionLinkForFormat, getDownloadableFormats } from "@/types/opds";
import { isTauri, safeInvoke } from "@/utils/tauri";

export type DownloadProgressEvent = {
  publication_id: string;
  title: string;
  bytes_received: number;
  total_bytes: number | null;
  status: "Starting" | "Downloading" | "Completed" | "Failed";
};

type TauriDownloadResult = {
  local_path: string;
  media_type: string;
};

const OPDS_DOWNLOAD_PROGRESS_EVENT = "opds-download-progress";

export const opdsClient = {
  fetchCatalog: (params: FetchOpdsCatalogParams) => {
    return safeInvoke<Catalog>("fetch_opds_catalog", {
      url: params.url,
      username: params.username,
      password: params.password,
      page: params.page ?? undefined,
      page_size: params.page_size ?? undefined,
      feed_url: params.feed_url ?? undefined,
    });
  },

  /** Resolves a search link and query to the URL of the results feed. */
  resolveSearch: (params: ResolveOpdsSearchParams) => {
    return safeInvoke<string>("resolve_opds_search", {
      url: params.url,
      username: params.username,
      password: params.password,
      search_href: params.search_href,
      search_type: params.search_type ?? undefined,
      query: params.query,
    });
  },

  downloadPublication: (
    config: DownloadConfig,
    publication: Publication,
    format: MediaType,
  ): Promise<DownloadResult> => {
    const formattedFormat = format as string;
    if (!formatRegistry.isDownloadable(formattedFormat)) {
      return Promise.reject(
        new Error(`Unsupported acquisition format: ${format}. Only EPUB and PDF are supported.`),
      );
    }

    const acquisitionLink = findAcquisitionLinkForFormat(publication, format);

    if (!acquisitionLink) {
      return Promise.reject(new Error(`No acquisition link found for format: ${format}`));
    }

    return safeInvoke<TauriDownloadResult>("download_opds_publication", {
      catalog_url: config.catalogUrl,
      username: config.transientUsername ?? "",
      password: config.transientPassword ?? "",
      publication: {
        id: publication.id,
        updated: publication.updated,
        title: publication.title,
        authors: publication.authors,
        pubdate: publication.pubdate,
        identifiers: publication.identifiers,
        series: publication.series,
        languages: publication.languages,
        categories: publication.categories ?? [],
        relations: publication.relations,
        descriptions: publication.descriptions,
        links: [acquisitionLink],
        providers: publication.providers,
        representative: publication.representative,
      },
    }).then((result) => ({
      localPath: result.local_path,
      mediaType: result.media_type as MediaType,
    }));
  },

  /**
   * Subscribes to progress events for every download. Returns an unsubscribe
   * function; events arriving after it is called are ignored.
   */
  onAnyDownloadProgress: (callback: (progress: DownloadProgress) => void): (() => void) => {
    if (!isTauri()) {
      return () => {};
    }

    let active = true;
    let unlisten: (() => void) | undefined;

    void listen<DownloadProgressEvent>(OPDS_DOWNLOAD_PROGRESS_EVENT, (event) => {
      if (!active) return;
      const { publication_id, status, bytes_received, total_bytes } = event.payload;
      callback({
        publicationId: publication_id,
        bytesReceived: bytes_received,
        totalBytes: total_bytes,
        status: status.toLowerCase() as DownloadProgress["status"],
      });
    }).then((stop) => {
      if (active) {
        unlisten = stop;
      } else {
        stop();
      }
    });

    return () => {
      active = false;
      unlisten?.();
    };
  },

  /** Asks the backend to stop an in-flight download. Resolves false when none matched. */
  cancelDownload: (publicationId: string): Promise<boolean> =>
    safeInvoke<boolean>("opds_cancel_download", { publication_id: publicationId }, false),

  getAvailableFormats: (publication: Publication): AcquisitionFormat[] => {
    return getDownloadableFormats(publication);
  },

  getPreferredFormat: (
    publication: Publication,
    preferred: MediaType,
  ): AcquisitionFormat | null => {
    const formats = opdsClient.getAvailableFormats(publication);
    return formats.find((f) => f.mediaType === preferred) || null;
  },
};
