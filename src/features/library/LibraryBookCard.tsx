import { Book as BookIcon, ExternalLink, Trash2 as TrashIcon } from "lucide-react";
import type React from "react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { getMediaTypeDisplayLabel } from "@/types/opds";
import { formatFileSize, type LibraryBook } from "./libraryBooks";

interface LibraryBookCardProps {
  book: LibraryBook;
  /** Omitted where the platform cannot hand files to another app. */
  onOpen?: (book: LibraryBook) => void;
  onDelete: (book: LibraryBook) => void;
  deleting: boolean;
}

const SECTION_NOTES: Partial<Record<LibraryBook["section"], string>> = {
  unavailable: "Removed from server",
  superseded: "Older copy",
};

export const LibraryBookCard: React.FC<LibraryBookCardProps> = ({
  book,
  onOpen,
  onDelete,
  deleting,
}) => {
  const [confirming, setConfirming] = useState(false);
  const titleId = `library-title-${book.revisionId}`;
  const details = [getMediaTypeDisplayLabel(book.mediaType), formatFileSize(book.sizeBytes)]
    .filter(Boolean)
    .join(" · ");
  const note = SECTION_NOTES[book.section];

  return (
    <article
      className="card bg-base-200 border border-base-300 overflow-hidden"
      aria-labelledby={titleId}
    >
      <div className="relative aspect-[2/3] w-full bg-base-300 flex items-center justify-center overflow-hidden">
        <BookIcon className="w-10 h-10 text-base-content/70" aria-hidden="true" />
        {book.coverUrl && (
          <img
            src={book.coverUrl}
            alt=""
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
        )}
      </div>
      <div className="card-body p-3 flex flex-col gap-2">
        <div className="flex flex-col gap-0.5 min-w-0">
          <h3
            id={titleId}
            className="font-display text-sm font-semibold leading-snug line-clamp-2"
            title={book.title}
          >
            {book.title}
          </h3>
          {book.authors.length > 0 && (
            <p className="text-xs text-base-content/70 truncate" title={book.authors.join(", ")}>
              {book.authors.join(", ")}
            </p>
          )}
          <p className="text-xs text-base-content/70">{details}</p>
          {note && <p className="text-xs text-warning">{note}</p>}
        </div>

        <div className="flex flex-col gap-1.5 mt-auto">
          {onOpen && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => onOpen(book)}
              aria-label={`Open ${book.title}`}
            >
              <ExternalLink className="w-4 h-4 mr-1" aria-hidden="true" />
              Open
            </Button>
          )}
          {confirming ? (
            <div className="flex gap-1.5">
              <Button
                variant="danger"
                size="sm"
                className="flex-1"
                disabled={deleting}
                onClick={() => onDelete(book)}
                aria-label={`Confirm deleting ${book.title} from this device`}
              >
                {deleting ? "Deleting..." : "Delete"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={deleting}
                onClick={() => setConfirming(false)}
              >
                Keep
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="text-error"
              onClick={() => setConfirming(true)}
              aria-label={`Delete ${book.title} from this device`}
            >
              <TrashIcon className="w-4 h-4 mr-1" aria-hidden="true" />
              Delete
            </Button>
          )}
        </div>
      </div>
    </article>
  );
};
