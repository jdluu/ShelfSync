import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Library as LibraryIcon, Search } from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { PUBLICATION_GRID } from "@/design/layout";
import { offlineLibraryClient } from "@/services/offlineLibrary";
import { notifyOpdsError } from "@/utils/notifyOpdsError";
import { isMobile, isTauri } from "@/utils/tauri";
import { LibraryBookCard } from "./LibraryBookCard";
import { type LibraryBook, libraryBooks, matchesQuery } from "./libraryBooks";
import { libraryQueryKey } from "./queryKeys";

export { libraryQueryKey };

const SKELETON_KEYS = ["a", "b", "c", "d", "e", "f"];

/**
 * Books stored on this device. Works without a catalog connection: everything
 * shown comes from the local database.
 */
export const LibraryScreen: React.FC = () => {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");

  const snapshot = useQuery({
    queryKey: libraryQueryKey,
    queryFn: offlineLibraryClient.list,
    enabled: isTauri(),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const remove = useMutation({
    mutationFn: (book: LibraryBook) => offlineLibraryClient.deleteContent(book.revisionId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: libraryQueryKey }),
    onError: (error) =>
      notifyOpdsError(error, { context: "Library", fallback: "Failed to delete the book" }),
  });

  const open = async (book: LibraryBook) => {
    try {
      await offlineLibraryClient.openContent(book.revisionId);
    } catch (error) {
      notifyOpdsError(error, { context: "Library", fallback: "Failed to open the book" });
    }
  };

  const books = useMemo(() => libraryBooks(snapshot.data), [snapshot.data]);
  const visible = useMemo(() => books.filter((book) => matchesQuery(book, query)), [books, query]);

  if (!isTauri()) {
    return (
      <EmptyState
        icon={LibraryIcon}
        title="Library needs the app"
        description="Downloaded books are stored by the ShelfSync app on this device."
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">On this device</h2>
          {snapshot.isSuccess && (
            <p className="text-sm text-base-content/70" role="status">
              {books.length === 1 ? "1 book" : `${books.length} books`}
            </p>
          )}
        </div>
        {books.length > 0 && (
          <label className="input input-sm w-full sm:w-64">
            <Search className="w-4 h-4 opacity-70" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search title or author"
              aria-label="Search your library"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        )}
      </div>

      {snapshot.isPending ? (
        <div className={PUBLICATION_GRID} aria-busy="true">
          {SKELETON_KEYS.map((key) => (
            <SkeletonCard key={key} />
          ))}
        </div>
      ) : snapshot.isError ? (
        <div className="alert alert-error" role="alert">
          <span>Could not read the library: {snapshot.error.message}</span>
          <button type="button" className="btn btn-sm" onClick={() => void snapshot.refetch()}>
            Retry
          </button>
        </div>
      ) : books.length === 0 ? (
        <EmptyState
          icon={LibraryIcon}
          title="No books on this device yet"
          description="Download a book from a catalog and it will appear here, even offline."
        />
      ) : visible.length === 0 ? (
        <p className="text-sm text-base-content/70" role="status">
          No books match “{query.trim()}”.
        </p>
      ) : (
        <section aria-label="Downloaded books" className={PUBLICATION_GRID}>
          {visible.map((book) => (
            <LibraryBookCard
              key={book.revisionId}
              book={book}
              onOpen={isMobile() ? undefined : open}
              onDelete={(target) => remove.mutate(target)}
              deleting={remove.isPending && remove.variables?.revisionId === book.revisionId}
            />
          ))}
        </section>
      )}
    </div>
  );
};

export default LibraryScreen;
