import type React from "react";

interface BrandLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  /** Accessible name; omit when a visible wordmark sits next to the logo. */
  title?: string;
}

const SIZE_CLASSES = {
  sm: "w-6 h-6",
  md: "w-8 h-8",
  lg: "w-12 h-12",
  xl: "w-16 h-16",
} as const;

/**
 * An open book under a lit lamp (DESIGN.md "Logo"). Ink strokes use
 * `currentColor`, so the mark follows the theme's text color and stays
 * visible on the dark lamplight theme; the lamp glow is the amber accent.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ className = "", size = "md", title }) => (
  <svg
    viewBox="0 0 64 64"
    className={`${SIZE_CLASSES[size]} ${className} text-base-content`}
    role={title ? "img" : undefined}
    aria-label={title}
    aria-hidden={title ? undefined : true}
    focusable="false"
  >
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Cover */}
      <path d="M5 23v33h20q7 0 7 4q0-4 7-4h20V23" />
      {/* Pages */}
      <path d="M10 25v-5q6-2 13-1.5M54 25v-5q-6-2-13-1.5M10 25v26h15q7 0 7 4q0-4 7-4h15V25" />
      {/* Lamp shade */}
      <path d="M24 4h16l6 22H18z" />
    </g>
    <circle cx="32" cy="15" r="5.5" className="fill-primary" />
  </svg>
);
