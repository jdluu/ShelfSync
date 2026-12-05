import { create } from "zustand";
import { notifyError } from "@/utils/notifications";
import { safeStoreLoad } from "@/utils/tauri";

const STORE_PATH = "shelfsync_settings.json";

interface SettingsState {
  eInkMode: boolean;

  setEInkMode: (enabled: boolean) => Promise<void>;
  loadSettings: () => Promise<void>;
}

/** App preferences persisted in the settings store. Today only the e-ink display mode. */
export const useSettingsStore = create<SettingsState>((set) => ({
  eInkMode: false,

  setEInkMode: async (enabled) => {
    set({ eInkMode: enabled });
    if (enabled) {
      document.documentElement.classList.add("e-ink");
    } else {
      document.documentElement.classList.remove("e-ink");
    }
    try {
      const store = await safeStoreLoad(STORE_PATH);
      await store.set("e_ink_mode", enabled);
      await store.save();
    } catch (_) {
      notifyError("Settings Error", "Failed to save e-ink display setting.");
    }
  },

  loadSettings: async () => {
    try {
      const store = await safeStoreLoad(STORE_PATH);
      const eInk = await store.get<boolean>("e_ink_mode");
      set({ eInkMode: !!eInk });
      if (eInk) {
        document.documentElement.classList.add("e-ink");
      }
    } catch (_) {
      // Settings load failure is non-fatal; defaults apply.
      notifyError("Settings Error", "Failed to load e-ink display settings.");
    }
  },
}));
