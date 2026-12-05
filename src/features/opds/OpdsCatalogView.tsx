import { Book, ChevronRight, FolderOpen, RefreshCw } from "lucide-react";
import type React from "react";
import { useMemo } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { PUBLICATION_GRID } from "@/design/layout";
import type { CategorizedLibraryRecord, PublicationLibraryInfo } from "@/types/offline";
import type {
  Catalog,
  DownloadStatus,
  MediaType,
  NavigationLink,
  Pagination,
  Publication,
} from "@/types/opds";
import { diagnoseOpdsError } from "@/utils/notifyOpdsError";
import { CatalogSearchForm } from "./CatalogSearchForm";
import { OpdsPublicationCard } from "./OpdsPublicationCard";

interface OpdsCatalogViewProps {
  catalog: Catalog | undefined;
  loading: boolean;
  error: string | null;
  page: number;
  onPageChange: (page: number) => void;
  onRetry?: () => void;
  /** Titles of the feeds followed from the catalog root (the root first). */
  trail?: string[];
  onNavigateTo?: (index: number) => void;
  /** Opens a linked feed inside the app; without it feed links are not shown. */
  onOpenFeed?: (href: string, title: string) => void;
  /** Searches through the feed's search link; without it no search box is shown. */
  onSearch?: (link: NavigationLink, query: string) => Promise<void>;
  downloadConfig?: {
    catalogUrl: string;
    transientUsername?: string;
    transientPassword?: string;
  };
  onDownload?: (
    config: {
      catalogUrl: string;
      transientUsername?: string;
      transientPassword?: string;
    },
    publication: Publication,
    format: MediaType,
  ) => Promise<{ localPath: string; mediaType: MediaType }>;
  onCancelDownload?: (publicationId: string) => void;
  downloadStatuses?: Record<string, DownloadStatus>;
  downloadErrors?: Record<string, string | null>;
  downloadLocalPaths?: Record<string, string | null>;
  downloadProgress?: Record<string, number | null>;
  libraryInfoByPublicationId?: Record<string, PublicationLibraryInfo>;
  deletingRevisionId?: number | null;
  onDeleteLocal?: (publicationId: string, record: CategorizedLibraryRecord) => void;
  onViewDetails?: (publication: Publication) => void;
}

/**
 * Number of pages, when it can be known. OPDS `totalResults` counts entries,
 * not pages. A page with no `next` link is the last one.
 */
/** Links that describe the feed itself or its paging, not places to go. */
const NON_DESTINATION_RELS = new Set([
  "self",
  "start",
  "up",
  "next",
  "previous",
  "prev",
  "first",
  "last",
  "search",
  "alternate",
]);

/** Feed-level links worth offering as destinations (e.g. "Popular", "New"). */
export function feedDestinations(links: NavigationLink[]): NavigationLink[] {
  return links.filter((link) => {
    const type = (link.type ?? "").toLowerCase();
    const isFeed =
      type.startsWith("application/atom+xml") || type.startsWith("application/opds+json");
    return isFeed && !type.includes("type=entry") && !NON_DESTINATION_RELS.has(link.rel ?? "");
  });
}

/** The feed's OPDS search link, if it advertises one. */
export function searchLink(links: NavigationLink[]): NavigationLink | undefined {
  return links.find((link) => link.rel === "search");
}

export function catalogPageCount(
  pagination: Pagination | null | undefined,
  page: number,
): number | null {
  if (!pagination) return null;
  if (!pagination.next) return page;
  const { total, size } = pagination;
  if (!total || !size || size <= 0) return null;
  return Math.max(page + 1, Math.ceil(total / size));
}

export const OpdsCatalogView: React.FC<OpdsCatalogViewProps> = ({
  catalog,
  loading,
  error,
  page,
  onPageChange,
  onRetry,
  trail = [],
  onNavigateTo,
  onOpenFeed,
  onSearch,
  downloadConfig,
  onDownload,
  onCancelDownload,
  downloadStatuses = {},
  downloadErrors = {},
  downloadLocalPaths = {},
  downloadProgress = {},
  libraryInfoByPublicationId = {},
  deletingRevisionId = null,
  onDeleteLocal,
  onViewDetails,
}) => {
  const isLoading = loading && !catalog;

  const destinations = useMemo(() => feedDestinations(catalog?.links ?? []), [catalog]);
  const navigation = catalog?.navigation ?? [];
  const search = useMemo(() => searchLink(catalog?.links ?? []), [catalog]);

  const loadingKeys = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => `load-${i}`);
  }, []);

  const hasDownloadProps = downloadConfig && onDownload;
  const pageCount = catalogPageCount(catalog?.pagination, page);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <h2 className="text-2xl font-bold" aria-live="polite">
          Loading catalog...
        </h2>
        <div className={PUBLICATION_GRID}>
          {loadingKeys.map((key) => (
            <SkeletonCard key={key} />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    const tip = diagnoseOpdsError(error);
    return (
      <div className="flex flex-col gap-4" role="alert">
        <div className="alert alert-error mb-4">
          <div className="flex-1">
            <h3 className="font-bold">Unable to load catalog</h3>
            <p className="text-sm">{error}</p>
            {tip && <p className="text-xs mt-2 font-medium">{tip}</p>}
          </div>
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry} className="btn-error">
              <RefreshCw className="w-4 h-4 mr-1" aria-hidden="true" />
              Retry
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (!catalog) {
    return (
      <EmptyState
        icon={Book}
        title="No Catalog Loaded"
        description="Enter a catalog URL and credentials above to view publications."
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1 border-b border-base-300 pb-4">
        {trail.length > 1 && onNavigateTo && (
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1 text-sm text-base-content/70">
              {trail.slice(0, -1).map((title, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the trail position is the identity
                <li key={index} className="flex items-center gap-1">
                  <button
                    type="button"
                    className="link link-hover"
                    onClick={() => onNavigateTo(index)}
                  >
                    {title}
                  </button>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h2 className="text-2xl font-bold">{catalog.title}</h2>
        {catalog.updated && (
          <p className="text-sm text-base-content/70">
            Last updated: {new Date(catalog.updated).toLocaleDateString()}
          </p>
        )}
        {catalog.authors && catalog.authors.length > 0 && (
          <p className="text-sm text-base-content/70">By: {catalog.authors.join(", ")}</p>
        )}
        {onSearch && search && <CatalogSearchForm onSearch={(query) => onSearch(search, query)} />}
        {onOpenFeed && destinations.length > 0 && (
          <nav className="flex flex-wrap gap-2 mt-2" aria-label="Catalog sections">
            {destinations.map((link) => (
              <Button
                key={link.href}
                variant="ghost"
                size="sm"
                onClick={() => onOpenFeed(link.href, link.title || "Section")}
              >
                {link.title || link.rel || "Section"}
              </Button>
            ))}
          </nav>
        )}
      </header>

      {loading && (
        <div
          className="flex items-center justify-center gap-2 py-1 text-xs text-base-content/70"
          aria-live="polite"
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-primary" aria-hidden="true" />
          <span>Updating catalog…</span>
        </div>
      )}

      {navigation.length > 0 && onOpenFeed && (
        <nav aria-label="Browse">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 list-none p-0">
            {navigation.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => onOpenFeed(entry.href, entry.title)}
                  className="w-full h-full text-left flex items-start gap-3 rounded-xl border border-base-300 bg-base-200 p-4 hover:border-primary/40 transition-[border-color] duration-200"
                >
                  <FolderOpen className="w-5 h-5 mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-display font-semibold">{entry.title}</span>
                    {entry.summary && (
                      <span className="text-xs text-base-content/70 line-clamp-2">
                        {entry.summary}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {(catalog.publications.length > 0 || navigation.length === 0) && (
        <section aria-label="Publications">
          {catalog.publications.length === 0 ? (
            <EmptyState
              icon={Book}
              title="No Publications Found"
              description="This catalog has no publications available on this page."
            />
          ) : (
            <div className={PUBLICATION_GRID}>
              {catalog.publications.map((publication) => {
                const pubDownloadStatus = downloadStatuses[publication.id] ?? "idle";
                const pubDownloadError = downloadErrors[publication.id] ?? null;
                const pubDownloadPath = downloadLocalPaths[publication.id] ?? null;
                const pubDownloadProgress = downloadProgress[publication.id] ?? null;

                return (
                  <OpdsPublicationCard
                    key={publication.id}
                    publication={publication}
                    catalogUrl={downloadConfig?.catalogUrl}
                    transientUsername={downloadConfig?.transientUsername}
                    transientPassword={downloadConfig?.transientPassword}
                    onDownload={hasDownloadProps ? onDownload : undefined}
                    onCancelDownload={
                      onCancelDownload ? () => onCancelDownload(publication.id) : undefined
                    }
                    downloadStatus={pubDownloadStatus}
                    downloadProgress={pubDownloadProgress}
                    downloadLocalPath={pubDownloadPath}
                    downloadErrorMessage={pubDownloadError}
                    libraryInfo={libraryInfoByPublicationId[publication.id] ?? null}
                    deletingRevisionId={deletingRevisionId}
                    onDeleteLocal={
                      onDeleteLocal ? (record) => onDeleteLocal(publication.id, record) : undefined
                    }
                    onViewDetails={onViewDetails}
                  />
                );
              })}
            </div>
          )}
        </section>
      )}

      {catalog.pagination && (
        <nav className="flex justify-center gap-2" aria-label="Pagination">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page - 1)}
            disabled={loading || page <= 1}
            aria-label="Previous page"
          >
            Previous
          </Button>
          <span className="badge badge-sm badge-ghost" aria-live="polite">
            Page {page}
            {pageCount ? ` of ${pageCount}` : ""}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page + 1)}
            disabled={loading || !catalog.pagination.next}
            aria-label="Next page"
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
};
