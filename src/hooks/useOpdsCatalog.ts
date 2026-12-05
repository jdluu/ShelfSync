import { useQuery } from "@tanstack/react-query";
import { opdsClient } from "@/services/opdsClient";
import type { Catalog } from "@/types/opds";

export const opdsQueries = {
  all: ["opds"] as const,
  /** `feedHref` is null for the catalog's own URL. */
  catalog: (url: string, feedHref: string | null) => ({
    queryKey: [...opdsQueries.all, "catalog", url, feedHref ?? "root"] as const,
  }),
};

/** Errors that another attempt cannot fix: bad credentials, no access, wrong URL. */
const NON_RETRYABLE = /\b(401|403|404)\b|unauthori[sz]ed|forbidden|not found|invalid url/i;

const MAX_ATTEMPTS = 2;

export function shouldRetryCatalogFetch(failureCount: number, error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return failureCount < MAX_ATTEMPTS && !NON_RETRYABLE.test(message);
}

/**
 * Fetches one feed of an OPDS catalog: the catalog's own URL, or a feed reached
 * by following one of its links (`feedHref`). Credentials are optional: public
 * catalogs are fetched with an empty username and password, and the backend
 * then sends no Authorization header. Credentials never enter the query key.
 */
export const useOpdsCatalog = (
  url: string,
  username: string | undefined,
  password: string | undefined,
  feedHref: string | null = null,
  enabled: boolean = false,
) => {
  return useQuery<Catalog>({
    ...opdsQueries.catalog(url, feedHref),
    queryFn: () =>
      opdsClient.fetchCatalog({
        url,
        username: username ?? "",
        password: password ?? "",
        feed_url: feedHref,
      }),
    enabled: enabled && url.trim() !== "",
    retry: shouldRetryCatalogFetch,
  });
};
