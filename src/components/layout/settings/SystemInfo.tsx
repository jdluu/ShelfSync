import type React from "react";

interface SystemInfoProps {
  version?: string;
}

/** Build details for bug reports. */
export const SystemInfo: React.FC<SystemInfoProps> = ({ version = __APP_VERSION__ }) => {
  return (
    <dl className="flex items-center justify-between rounded-xl border border-dashed border-base-300 px-4 py-3 text-xs">
      <dt className="text-base-content/70">Version</dt>
      <dd className="font-mono text-base-content">{version}</dd>
    </dl>
  );
};
