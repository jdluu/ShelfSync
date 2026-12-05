import { ArrowLeft, ExternalLink, X } from "lucide-react";
import type React from "react";
import { useId, useState } from "react";
import { useSettingsStore } from "@/store/settingsStore";
import { HELP_ARTICLES } from "./help/helpArticles";
import { HelpArticleView } from "./settings/HelpArticleView";
import { HelpCategory } from "./settings/HelpCategory";
import { SettingsSection } from "./settings/SettingsSection";
import { SystemInfo } from "./settings/SystemInfo";
import { ThemeSwitcher } from "./ThemeSwitcher";

const PROJECT_URL = "https://github.com/jdluu/ShelfSync#readme";

interface SettingsSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const rowClass =
  "flex items-center justify-between gap-3 rounded-xl border border-base-300 bg-base-100 p-4";

/** Full-height panel for preferences, help articles, and build info. */
export const SettingsSidebar: React.FC<SettingsSidebarProps> = ({ isOpen, onClose }) => {
  const eInkMode = useSettingsStore((s) => s.eInkMode);
  const setEInkMode = useSettingsStore((s) => s.setEInkMode);
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);
  const eInkId = useId();
  const eInkHintId = useId();

  const activeArticle = HELP_ARTICLES.find((article) => article.id === activeArticleId) ?? null;

  const handleClose = () => {
    onClose();
    setActiveArticleId(null);
  };

  return (
    <>
      <button
        type="button"
        aria-label="Close settings"
        tabIndex={isOpen ? 0 : -1}
        className={`fixed inset-0 bg-black/50 z-[2000] transition-opacity duration-300 ${
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={handleClose}
      />

      <aside
        aria-label="Settings"
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={`fixed top-0 right-0 h-full w-full sm:w-96 bg-base-100 shadow-2xl z-[2001] transition-transform duration-300 border-l border-base-300 flex flex-col ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div
          className="p-4 sm:p-6 border-b border-base-300 flex items-center justify-between"
          style={{ paddingTop: "calc(var(--safe-area-top, 0px) + 1.5rem)" }}
        >
          <div className="flex items-center gap-2">
            {activeArticle && (
              <button
                type="button"
                onClick={() => setActiveArticleId(null)}
                className="btn btn-ghost btn-sm btn-circle"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <h2 className="text-xl font-bold tracking-tight">
              {activeArticle ? activeArticle.title : "Settings"}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="btn btn-ghost btn-sm btn-circle"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-grow overflow-y-auto p-4 sm:p-6">
          {activeArticle ? (
            <HelpArticleView
              content={activeArticle.content}
              onBack={() => setActiveArticleId(null)}
            />
          ) : (
            <div className="space-y-8">
              <ThemeSwitcher />

              <SettingsSection title="Display">
                <div className={rowClass}>
                  <div>
                    <label htmlFor={eInkId} className="font-semibold text-sm">
                      E-ink mode
                    </label>
                    <p id={eInkHintId} className="text-xs text-base-content/70 mt-0.5">
                      Higher contrast and no animations
                    </p>
                  </div>
                  <input
                    id={eInkId}
                    type="checkbox"
                    role="switch"
                    className="toggle toggle-primary shrink-0"
                    aria-describedby={eInkHintId}
                    aria-checked={eInkMode}
                    checked={eInkMode}
                    onChange={(e) => void setEInkMode(e.target.checked)}
                  />
                </div>
              </SettingsSection>

              <SettingsSection title="Help">
                <nav
                  aria-label="Help articles"
                  className="rounded-xl border border-base-300 bg-base-100 p-1"
                >
                  {HELP_ARTICLES.map((article) => (
                    <HelpCategory
                      key={article.id}
                      icon={article.icon}
                      label={article.title}
                      onClick={() => setActiveArticleId(article.id)}
                    />
                  ))}
                </nav>
              </SettingsSection>

              <SystemInfo />
            </div>
          )}
        </div>

        <div
          className="p-4 border-t border-base-300"
          style={{ paddingBottom: "calc(var(--safe-area-bottom, 0px) + 1rem)" }}
        >
          <a
            href={PROJECT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm w-full justify-between"
          >
            <span className="text-xs font-semibold">Project page and source</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </aside>
    </>
  );
};
