import type { SVGProps } from "react";

// Tcode-Plus T+ mark (own branding). Export name kept for upstream-sync
// compatibility; renders no T3 Tools trademark.
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="12 20 82 60" xmlns="http://www.w3.org/2000/svg" role="img">
      <path
        d="M18 26h44M40 26v48"
        fill="none"
        stroke="currentColor"
        strokeWidth="11"
        strokeLinecap="round"
      />
      <path
        d="M76 50v24M64 62h24"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.6"
        strokeWidth="10"
        strokeLinecap="round"
      />
    </svg>
  );
}
