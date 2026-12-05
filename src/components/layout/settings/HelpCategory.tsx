import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";
import type React from "react";

interface HelpCategoryProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}

export const HelpCategory: React.FC<HelpCategoryProps> = ({ icon: Icon, label, onClick }) => {
  return (
    <button
      type="button"
      className="w-full flex items-center gap-3 rounded-lg p-3 text-left hover:bg-base-200 focus-visible:bg-base-200"
      onClick={onClick}
    >
      <Icon className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
      <span className="flex-1 text-sm font-medium">{label}</span>
      <ChevronRight className="w-4 h-4 text-base-content/70" aria-hidden="true" />
    </button>
  );
};
