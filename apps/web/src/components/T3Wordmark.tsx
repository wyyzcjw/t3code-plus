import type { SVGProps } from "react";

// Code Plus wordmark (own branding). Export name kept for upstream-sync
// compatibility; renders no T3 Tools trademark.
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 300 64" xmlns="http://www.w3.org/2000/svg" role="img">
      <path
        d="M46 14 A22 22 0 1 0 46 50"
        fill="none"
        stroke="currentColor"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M52 22v20M42 32h20"
        stroke="currentColor"
        strokeOpacity="0.55"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <text
        x="72"
        y="45"
        fill="currentColor"
        fontFamily="inherit"
        fontSize="34"
        fontWeight="700"
        letterSpacing="-0.5"
      >
        {/* oxlint-disable-next-line t3code/no-untranslated-copy -- product name, not translated */}
        Code Plus
      </text>
    </svg>
  );
}
