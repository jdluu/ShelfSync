import { useCallback, useState } from "react";
import { credentialsService } from "@/services/credentials";
import type { SavedCatalog } from "@/services/savedCatalogs";
import { isValidOpdsCatalogUrl } from "@/utils/url";
import type { OpdsConnectPayload } from "./OpdsCatalogScreen";

/**
 * One feed in the trail the user followed from the catalog's root. `pages`
 * holds the href of each page visited in that feed; null is the catalog URL.
 */
export interface FeedFrame {
  title: string;
  pages: (string | null)[];
}

const ROOT_FRAME: FeedFrame = { title: "", pages: [null] };
const ROOT_TRAIL: FeedFrame[] = [ROOT_FRAME];

export interface UseCatalogConnectionParams {
  /** Called after disconnect so consumers can clear per-feature caches (e.g. downloads). */
  onDisconnect?: () => void;
}

/**
 * Catalog connection state: credentials, the connection flag,
 * the trail of feeds followed from the catalog root, and the handlers that
 * govern them.
 *
 * Credentials are optional. When a username is given, the password is handed
 * to the platform credential store so a saved catalog can reconnect without
 * asking again (for the session on desktop, encrypted on Android).
 */
export function useCatalogConnection({ onDisconnect }: UseCatalogConnectionParams = {}) {
  const [url, setUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [connected, setConnected] = useState(false);
  const [trail, setTrail] = useState<FeedFrame[]>(ROOT_TRAIL);
  const [credentialNotice, setCredentialNotice] = useState<string | null>(null);

  const connect = useCallback((payload: OpdsConnectPayload) => {
    if (!isValidOpdsCatalogUrl(payload.url)) return;
    setUrl(payload.url);
    setUsername(payload.username);
    setPassword(payload.password);
    setTrail(ROOT_TRAIL);
    setCredentialNotice(null);
    setConnected(true);
    if (payload.username) {
      void credentialsService.save(payload.url, payload.username, payload.password).catch(() => {});
    }
  }, []);

  const disconnect = useCallback(() => {
    setConnected(false);
    setUsername("");
    setPassword("");
    setCredentialNotice(null);
    onDisconnect?.();
  }, [onDisconnect]);

  const current = trail[trail.length - 1] ?? ROOT_FRAME;
  const feedHref = current.pages[current.pages.length - 1] ?? null;
  const page = current.pages.length;

  /** Opens a linked feed (a navigation entry or a feed link) on top of the trail. */
  const openFeed = useCallback((href: string, title: string) => {
    setTrail((prev) => [...prev, { title, pages: [href] }]);
  }, []);

  /** Returns to an earlier feed in the trail; 0 is the catalog root. */
  const goToFeed = useCallback((index: number) => {
    setTrail((prev) => prev.slice(0, Math.max(1, index + 1)));
  }, []);

  /** Follows the feed's `next` link, remembering the page to come back to. */
  const nextPage = useCallback((href: string) => {
    setTrail((prev) => {
      const top = prev[prev.length - 1];
      if (!top) return prev;
      return [...prev.slice(0, -1), { ...top, pages: [...top.pages, href] }];
    });
  }, []);

  /** Goes back one page in the current feed. */
  const previousPage = useCallback(() => {
    setTrail((prev) => {
      const top = prev[prev.length - 1];
      if (!top || top.pages.length <= 1) return prev;
      return [...prev.slice(0, -1), { ...top, pages: top.pages.slice(0, -1) }];
    });
  }, []);

  /**
   * Reconnects to a saved catalog. Public catalogs connect immediately; a
   * catalog with a username uses the stored password, or fills in the form
   * and asks for the password when none is stored.
   */
  const connectToSaved = useCallback(async (catalog: SavedCatalog) => {
    setUrl(catalog.url);
    setUsername(catalog.username);
    setPassword("");
    setTrail(ROOT_TRAIL);

    if (!catalog.username) {
      setCredentialNotice(null);
      setConnected(true);
      return;
    }

    const stored = await credentialsService.load(catalog.url, catalog.username);
    if (stored) {
      setPassword(stored.password);
      setCredentialNotice(null);
      setConnected(true);
      return;
    }

    setConnected(false);
    setCredentialNotice(`Enter the password for ${catalog.username} to connect.`);
  }, []);

  return {
    url,
    setUrl,
    username,
    setUsername,
    password,
    setPassword,
    connected,
    trail,
    feedHref,
    page,
    credentialNotice,
    connect,
    disconnect,
    openFeed,
    goToFeed,
    nextPage,
    previousPage,
    connectToSaved,
  };
}

export type UseCatalogConnectionResult = ReturnType<typeof useCatalogConnection>;
