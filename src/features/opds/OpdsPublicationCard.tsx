/* biome-ignore-all lint/a11y/noNoninteractiveTabindex: publication card opens details */
import {
  AlertCircle as AlertCircleIcon,
  Book as BookIcon,
  Download as DownloadIcon,
  RotateCcw as RetryIcon,
  Trash2 as TrashIcon,
} from "lucide-react";
import type React from "react";
import { Button } from "@/components/ui/Button";
import type { CategorizedLibraryRecord, PublicationLibraryInfo } from "@/types/offline";
import type { DownloadStatus, MediaType, Publication } from "@/types/opds";
import { getMediaTypeDisplayLabel } from "@/types/opds";
import { LibraryStateBadge } from "./LibraryStateBadge";
import { PublicationFormatMenu } from "./PublicationFormatMenu";
import { usePublicationState } from "./usePublicationState";

interface OpdsPublicationCardProps {
  publication: Publication;
  showFormats?: boolean;
  catalogUrl?: string;
  transientUsername?: string;
  transientPassword?: string;
  onDownload?: (
    config: {
      catalogUrl: string;
      transientUsername?: string;
      transientPassword?: string;
    },
    publication: Publication,
    format: MediaType,
  ) => Promise<{ localPath: string; mediaType: MediaType }>;
  onCancelDownload?: () => void;
  downloadStatus?: DownloadStatus;
  downloadProgress?: number | null;
  downloadLocalPath?: string | null;
  downloadErrorMessage?: string | null;
  libraryInfo?: PublicationLibraryInfo | null;
  deletingRevisionId?: number | null;
  onDeleteLocal?: (record: CategorizedLibraryRecord) => void;
  onViewDetails?: (publication: Publication) => void;
}

export const OpdsPublicationCard: React.FC<OpdsPublicationCardProps> = ({
  publication,
  showFormats = true,
  catalogUrl,
  transientUsername,
  transientPassword,
  onDownload,
  onCancelDownload,
  downloadStatus,
  downloadProgress,
  downloadLocalPath,
  downloadErrorMessage,
  libraryInfo,
  deletingRevisionId = null,
  onDeleteLocal,
  onViewDetails,
}) => {
  const hasCover = publication.representative?.href;

  const {
    downloadStatus: status,
    downloadProgress: progress,
    downloadErrorMessage: errorMessage,
    primaryRecord,
    fallbackSuperseded,
    isBusyDownloading,
    acquisitionFormats,
    formatLabels,
    selectedFormat,
    showFormatMenu,
    setShowFormatMenu,
    selectFormat,
    handleDownload,
    handleRetry,
    cancelDownload,
    retryableRecord,
    deletableRecords,
    showDownloadSection,
    showAcquisitionTags,
  } = usePublicationState({
    publication,
    showFormats,
    catalogUrl,
    transientUsername,
    transientPassword,
    onDownload,
    onCancelDownload,
    downloadStatus,
    downloadProgress,
    downloadLocalPath,
    downloadErrorMessage,
    libraryInfo,
  });

  // A finished copy is announced by its library badge (or, until the library
  // snapshot catches up, a one-word status); the download controls go away.
  const isDownloaded = status === "completed" || primaryRecord?.section === "complete";

  return (
    <article
      className="card bg-base-200 border border-base-300 hover:border-primary/40 hover:shadow-lg transition-[border-color,box-shadow] duration-200 cursor-pointer overflow-hidden"
      aria-labelledby={`pub-title-${publication.id}`}
      onClick={() => onViewDetails?.(publication)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onViewDetails?.(publication);
        }
      }}
      tabIndex={0}
      aria-label={`View details for ${publication.title}`}
    >
      <div className="relative aspect-[2/3] w-full bg-base-300 flex items-center justify-center overflow-hidden rounded-t-xl">
        {hasCover ? (
          <img
            src={publication.representative?.href}
            alt={`Cover of ${publication.title}`}
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
        ) : null}
        <BookIcon className="w-10 h-10 text-base-content/70" aria-hidden="true" />
        {status === "downloading" && (
          <progress
            className="progress progress-primary absolute inset-x-0 bottom-0 h-1.5 w-full rounded-none"
            max={100}
            value={typeof progress === "number" ? progress : undefined}
            aria-label={`Downloading ${publication.title}`}
          />
        )}
      </div>
      <div className="card-body p-3 flex flex-col gap-2">
        <div className="flex flex-col gap-0.5 min-w-0">
          <h3
            id={`pub-title-${publication.id}`}
            className="font-display text-sm font-semibold text-base-content leading-snug line-clamp-2"
            title={publication.title}
          >
            {publication.title}
          </h3>
          {publication.authors && publication.authors.length > 0 && (
            <p
              className="text-xs text-base-content/70 truncate"
              title={publication.authors.join(", ")}
            >
              {publication.authors.join(", ")}
            </p>
          )}
          {publication.series && (
            <p
              className="text-xs text-secondary truncate"
              title={`${publication.series.name}${publication.series.index ? ` #${publication.series.index}` : ""}`}
            >
              {publication.series.name}
              {publication.series.index ? ` #${publication.series.index}` : ""}
            </p>
          )}
          {status !== "idle" && <span className="sr-only">Download status: {status}</span>}
        </div>

        {(primaryRecord || fallbackSuperseded) && (
          <div
            className="flex flex-wrap items-center gap-1"
            data-testid={`library-state-${publication.id}`}
          >
            {primaryRecord && <LibraryStateBadge record={primaryRecord} />}
            {fallbackSuperseded && !primaryRecord && (
              <LibraryStateBadge record={fallbackSuperseded} />
            )}
            {primaryRecord?.section === "unavailable" && primaryRecord.local_relative_path && (
              <span className="text-xs text-base-content/70">local copy kept on device</span>
            )}
          </div>
        )}

        {showAcquisitionTags && (
          <ul className="flex flex-wrap gap-1 mt-1 list-none p-0" aria-label="Available formats">
            {formatLabels.map((fmt) => (
              <li key={fmt}>
                <span className="badge badge-xs badge-outline badge-info">
                  {getMediaTypeDisplayLabel(fmt)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {isDownloaded && !primaryRecord && (
          <p className="text-xs text-success" role="status">
            Downloaded
          </p>
        )}

        {showDownloadSection && acquisitionFormats.length > 0 && !isDownloaded && (
          <section
            className="flex flex-col gap-2 mt-2"
            aria-label="Download options"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            {status === "failed" && errorMessage && (
              <p className="text-xs text-error" role="status" aria-live="polite">
                <AlertCircleIcon className="w-3 h-3 mr-1 inline" aria-hidden="true" />
                {errorMessage}
              </p>
            )}
            {status === "downloading" && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-base-content/70">
                    {typeof progress === "number" ? `${progress}%` : "Downloading…"}
                  </p>
                  {cancelDownload && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={cancelDownload}
                      className="btn-xs text-error h-auto py-0.5 px-1.5"
                      aria-label={`Cancel download of ${publication.title}`}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </div>
            )}
            {acquisitionFormats.length > 1 && status !== "downloading" && (
              <PublicationFormatMenu
                isOpen={showFormatMenu}
                onOpenChange={setShowFormatMenu}
                formats={acquisitionFormats}
                selectedFormat={selectedFormat}
                onSelectFormat={selectFormat}
                disabled={false}
                triggerText={
                  selectedFormat ? getMediaTypeDisplayLabel(selectedFormat) : "Choose a format"
                }
              />
            )}

            {selectedFormat && (status === "idle" || status === "failed") && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleDownload}
                className="w-full whitespace-nowrap px-2 outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label={`Download ${publication.title} as ${getMediaTypeDisplayLabel(selectedFormat)}`}
              >
                <DownloadIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {acquisitionFormats.length > 1
                  ? "Download"
                  : `Download ${getMediaTypeDisplayLabel(selectedFormat)}`}
              </Button>
            )}
          </section>
        )}

        {(primaryRecord?.section === "failed" ||
          retryableRecord !== null ||
          deletableRecords.length > 0) && (
          <section className="flex flex-col gap-1 mt-1" aria-label="Offline library actions">
            {primaryRecord?.section === "failed" && primaryRecord.job_error && (
              <p className="text-xs text-error" role="status">
                <AlertCircleIcon className="w-3 h-3 mr-1 inline" aria-hidden="true" />
                {primaryRecord.job_error}
              </p>
            )}
            {deletableRecords.map((record) => (
              <Button
                key={record.revision_id}
                variant="ghost"
                size="sm"
                onClick={() => onDeleteLocal?.(record)}
                disabled={deletingRevisionId === record.revision_id}
                className="text-error justify-start gap-2 px-2 outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label={
                  record.section === "superseded"
                    ? `Delete older ${getMediaTypeDisplayLabel(record.media_type)} copy of ${publication.title}`
                    : `Delete local copy of ${publication.title}`
                }
              >
                <TrashIcon className="w-3.5 h-3.5" aria-hidden="true" />
                {deletingRevisionId === record.revision_id
                  ? "Deleting..."
                  : record.section === "superseded"
                    ? `Delete old ${getMediaTypeDisplayLabel(record.media_type)}`
                    : "Delete"}
              </Button>
            ))}
            {retryableRecord && (
              <Button
                variant="danger"
                size="sm"
                onClick={handleRetry}
                disabled={isBusyDownloading}
                className="w-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label={`Retry download of ${publication.title}`}
              >
                <RetryIcon className="w-4 h-4 mr-1" aria-hidden="true" />
                Retry download
              </Button>
            )}
          </section>
        )}
      </div>
    </article>
  );
};
