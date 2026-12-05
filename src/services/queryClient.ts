import { QueryClient } from "@tanstack/react-query";

/** How long a fetched catalog page counts as fresh. */
export const CATALOG_STALE_TIME_MS = 5 * 60 * 1000;

/**
 * The app's query client. Catalog pages change rarely and every fetch is a
 * network round trip to someone's server, so pages stay fresh for a few
 * minutes and switching back to the window does not refetch them. Refresh
 * stays explicit (the refresh button, reconnecting, or changing page).
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: CATALOG_STALE_TIME_MS,
        refetchOnWindowFocus: false,
      },
    },
  });
}
