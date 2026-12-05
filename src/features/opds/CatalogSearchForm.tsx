import { Search } from "lucide-react";
import type React from "react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";

interface CatalogSearchFormProps {
  /** Resolves when the results feed is open; rejects with a reason to show. */
  onSearch: (query: string) => Promise<void>;
}

/** Searches the catalog through its OPDS search link. */
export const CatalogSearchForm: React.FC<CatalogSearchFormProps> = ({ onSearch }) => {
  const inputId = useId();
  const errorId = useId();
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || pending) return;
    setPending(true);
    setError(null);
    try {
      await onSearch(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <search className="mt-2 max-w-md">
      <form onSubmit={submit} className="flex flex-col gap-1">
        <label htmlFor={inputId} className="sr-only">
          Search this catalog
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            type="search"
            className="input input-bordered input-sm flex-1"
            placeholder="Search this catalog"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
          />
          <Button type="submit" size="sm" disabled={pending || !query.trim()}>
            <Search className="w-4 h-4 mr-1" aria-hidden="true" />
            {pending ? "Searching…" : "Search"}
          </Button>
        </div>
        {error && (
          <p id={errorId} className="text-sm text-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </search>
  );
};
