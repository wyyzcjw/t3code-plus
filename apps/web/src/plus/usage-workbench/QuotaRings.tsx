// Dual quota rings (5h outer / 7d inner) + multi-account corner badge.
// E5 topbar rings must reuse this drawing and badgeColor so both surfaces
// show the same account, same letter, same color, from the same data layer.
import type { PlusAccountBadge, PlusQuotaWindow } from "../usage/types";
import { badgeColor, ringSeverity } from "./viewModel";

const SEVERITY_COLOR = {
  ok: "var(--plus-color-accent)",
  warn: "var(--warning, var(--plus-color-accent))",
  danger: "var(--plus-color-danger)",
} as const;

function ringArc(radius: number, usedPercent: number, stroke: string, width: number) {
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, usedPercent));
  return (
    <>
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke="var(--plus-color-border)"
        strokeWidth={width}
      />
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke={stroke}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={`${(clamped / 100) * circumference} ${circumference}`}
        transform="rotate(-90 32 32)"
      />
    </>
  );
}

export function QuotaRings({
  fiveHour,
  sevenDay,
  size = 64,
}: {
  readonly fiveHour: PlusQuotaWindow | null;
  readonly sevenDay: PlusQuotaWindow | null;
  readonly size?: number;
}) {
  const worst = Math.max(fiveHour?.usedPercent ?? 0, sevenDay?.usedPercent ?? 0);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={`${Math.round(worst)}%`}
      className="shrink-0"
    >
      {fiveHour
        ? ringArc(27, fiveHour.usedPercent, SEVERITY_COLOR[ringSeverity(fiveHour.usedPercent)], 6)
        : ringArc(27, 0, "var(--plus-color-border)", 6)}
      {sevenDay
        ? ringArc(18, sevenDay.usedPercent, SEVERITY_COLOR[ringSeverity(sevenDay.usedPercent)], 6)
        : ringArc(18, 0, "var(--plus-color-border)", 6)}
      <text
        x="32"
        y="36"
        textAnchor="middle"
        fontSize="13"
        fontWeight="600"
        fill="var(--plus-color-text)"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {Math.round(worst)}%
      </text>
    </svg>
  );
}

export function AccountBadge({ badge }: { readonly badge: PlusAccountBadge }) {
  return (
    <span
      aria-hidden
      className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-2xs font-semibold "
      style={{ backgroundColor: badgeColor(badge.colorKey), color: "var(--background)" }}
    >
      {badge.letter}
    </span>
  );
}
