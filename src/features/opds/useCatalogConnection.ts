import { useCallback, useState } from "react";
import { credentialsService } from "@/services/credentials";
import type { SavedCatalog } from "@/services/savedCatalogs";
import { isValidOpdsCatalogUrl } from "@/utils/url";
import type { OpdsConnectPayload } from "./OpdsCatalogScreen";

const DEFAULT_CONTENT_ROOT = "ShelfSync";

export interface UseCatalogConnectionParams {
  /** Called after disconnect so consumers can clear per-feature caches (e.g. downloads). */
  onDisconnect?: () => void;
}

/**
 * Catalog connection state: credentials, connection flag, pagination, and
 * content root, plus the connect/disconnect/page handlers that govern them.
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
  const [page, setPage] = useState(1);
  const [contentRoot, setContentRoot] = useState(DEFAULT_CONTENT_ROOT);
  const [credentialNotice, setCredentialNotice] = useState<string | null>(null);

  const connect = useCallback((payload: OpdsConnectPayload) => {
    if (!isValidOpdsCatalogUrl(payload.url)) return;
    setUrl(payload.url);
    setUsername(payload.username);
    setPassword(payload.password);
    setPage(1);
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

  const changePage = useCallback((nextPage: number) => {
    setPage(() => Math.max(1, nextPage));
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
    setPage(1);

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
    page,
    contentRoot,
    setContentRoot,
    credentialNotice,
    connect,
    disconnect,
    changePage,
    connectToSaved,
  };
}

export type UseCatalogConnectionResult = ReturnType<typeof useCatalogConnection>;
