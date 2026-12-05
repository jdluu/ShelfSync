import { lazy, Suspense, useEffect, useState } from "react";
import { Header } from "@/components/layout/Header";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { ToastContainer } from "@/components/ui/ToastContainer";
import { useUpdater } from "@/hooks/useUpdater";
import { useSettingsStore } from "@/store/settingsStore";

const OpdsCatalogScreenContainer = lazy(() => import("@/features/opds/OpdsCatalogScreenContainer"));
const LibraryScreen = lazy(() => import("@/features/library/LibraryScreen"));

type Section = "catalog" | "library";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "catalog", label: "Catalog" },
  { id: "library", label: "Library" },
];

function SectionNav({
  active,
  onChange,
}: {
  active: Section;
  onChange: (section: Section) => void;
}) {
  return (
    <nav aria-label="Sections" className="flex items-center gap-1">
      {SECTIONS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-current={active === id ? "page" : undefined}
          onClick={() => onChange(id)}
          className={`btn btn-sm rounded-lg ${
            active === id ? "btn-neutral" : "btn-ghost text-base-content/70"
          }`}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}

function InitializingView() {
  return (
    <div
      className="h-screen w-screen flex items-center justify-center bg-base-100"
      style={{
        paddingTop: "var(--safe-area-top, 0px)",
        paddingBottom: "var(--safe-area-bottom, 0px)",
      }}
    >
      <div className="flex flex-col items-center gap-6 animate-in fade-in duration-500">
        <BrandLogo size="xl" title="ShelfSync" />
        <div className="flex flex-col items-center gap-2">
          <span className="loading loading-spinner loading-sm text-primary" />
          <p className="text-xs font-medium text-base-content/70 tracking-widest uppercase">
            Opening your shelf
          </p>
        </div>
      </div>
    </div>
  );
}

function AppContent() {
  const loadSettings = useSettingsStore((state) => state.loadSettings);
  const { checkForUpdates } = useUpdater();

  const [appLoading, setAppLoading] = useState(true);
  const [section, setSection] = useState<Section>("catalog");

  useEffect(() => {
    const init = async () => {
      await loadSettings();
      setTimeout(() => setAppLoading(false), 500);
      checkForUpdates(false);
    };
    init();
  }, [loadSettings, checkForUpdates]);

  if (appLoading) return <InitializingView />;

  return (
    <div className="h-screen w-screen flex flex-col bg-base-100 font-sans">
      <Header nav={<SectionNav active={section} onChange={setSection} />} />
      <main id="main-content" className="flex-1 overflow-y-auto">
        <Suspense fallback={<InitializingView />}>
          {/* The catalog stays mounted so its connection and page survive a visit to the library. */}
          <div hidden={section !== "catalog"} className="p-4 sm:p-6 max-w-7xl mx-auto">
            <OpdsCatalogScreenContainer />
          </div>
          {section === "library" && (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto">
              <LibraryScreen />
            </div>
          )}
        </Suspense>
      </main>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AppContent />
      <ToastContainer />
    </ErrorBoundary>
  );
}

export default App;
