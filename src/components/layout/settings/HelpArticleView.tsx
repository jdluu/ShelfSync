import { ArrowLeft } from "lucide-react";
import type React from "react";

interface HelpArticleViewProps {
  content: React.ReactNode;
  onBack: () => void;
}

/** Body of a help article; the sidebar header carries its title. */
export const HelpArticleView: React.FC<HelpArticleViewProps> = ({ content, onBack }) => {
  return (
    <article className="space-y-6">
      <div className="text-sm leading-relaxed">{content}</div>
      <button type="button" onClick={onBack} className="btn btn-ghost btn-sm w-full gap-2">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to settings
      </button>
    </article>
  );
};
