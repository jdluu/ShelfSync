import type React from "react";

interface SettingsSectionProps {
  title: string;
  children: React.ReactNode;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({ title, children }) => {
  return (
    <section className="space-y-3">
      <h3 className="mx-1 text-xs font-semibold uppercase tracking-wider text-base-content/70">
        {title}
      </h3>
      {children}
    </section>
  );
};
