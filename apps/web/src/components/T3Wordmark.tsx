import type { SVGProps } from "react";

// TPlus Code T+ mark (own branding). Export name kept for upstream-sync
// compatibility; renders no T3 Tools trademark.
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 725 462" xmlns="http://www.w3.org/2000/svg" role="img">
      <path
        fill="currentColor"
        d="M0 0H410V95H260V462H155V95H0ZM527 59H610V174H725V259H610V380H527V259H413V174H527Z"
      />
    </svg>
  );
}
