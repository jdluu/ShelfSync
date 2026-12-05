import { isTauri, safeInvoke } from "@/utils/tauri";

/** Provider id shared with the Rust side for catalogs reached over plain OPDS. */
export const OPDS_PROVIDER = "opds";

export interface StoredCredentials {
  username: string;
  password: string;
}

/** The `scheme://host[:port]` a credential is scoped to, or null for an invalid URL. */
export function catalogOrigin(url: string): string | null {
  try {
    return new URL(url.trim()).origin;
  } catch {
    return null;
  }
}

/**
 * Catalog passwords, kept by the platform credential store: encrypted with an
 * Android Keystore key on Android, and in memory for the session on desktop.
 * Every call is best effort; a store failure means "ask the reader again".
 */
export const credentialsService = {
  async save(url: string, username: string, password: string): Promise<void> {
    const origin = catalogOrigin(url);
    if (!isTauri() || !origin || !username) return;
    await safeInvoke<void>("opds_save_credential", {
      provider: OPDS_PROVIDER,
      origin,
      username,
      password,
    });
  },

  async load(url: string, username: string): Promise<StoredCredentials | null> {
    const origin = catalogOrigin(url);
    if (!isTauri() || !origin || !username) return null;
    try {
      return await safeInvoke<StoredCredentials | null>(
        "opds_load_credential",
        { provider: OPDS_PROVIDER, origin, username },
        null,
      );
    } catch {
      return null;
    }
  },

  async remove(url: string, username: string): Promise<void> {
    const origin = catalogOrigin(url);
    if (!isTauri() || !origin || !username) return;
    await safeInvoke<boolean>(
      "opds_delete_credential",
      { provider: OPDS_PROVIDER, origin, username },
      false,
    );
  },
};
