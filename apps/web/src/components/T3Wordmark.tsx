import type { SVGProps } from "react";

// TPlus Code T+ mark (own branding). Export name kept for upstream-sync
// compatibility; renders no T3 Tools trademark.
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 96 56" xmlns="http://www.w3.org/2000/svg" role="img">
      <path
        fill="currentColor"
        d="M17.5 56V10.5H0V0H48V10.5H30.5V56H17.5ZM66.25 6H77.75V22.25H94V33.75H77.75V50H66.25V33.75H50V22.25H66.25V6Z"
      />
    </svg>
  );
}
