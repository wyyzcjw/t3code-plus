import { createContext, use, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useGT, useMessages } from "gt-react";
import {
  displayLimitWindows,
  paceOf,
  remainingPercent,
  usageLimitDisplayPercent,
  type LimitPool,
  type LimitPoolWindow,
  type LimitAccount,
  type LimitPoolMember,
} from "@t3tools/shared/usageLimits";
import {
  cursorUsageWindowDetails,
  formatDuration,
  formatResetsIn,
} from "@t3tools/shared/usageLimitsCopy";
import { useClientSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import {
  appendLimitHistory,
  buildPaceCurveModel,
  historyKey,
  readLimitHistory,
  HISTORY_STORAGE_KEY,
  type PaceCurveModel,
  type LimitHistoryStore,
} from "./usageLimitHistory";
const HistoryContext = createContext<LimitHistoryStore>({});
export function CompactGrid({
  pools,
  now,
  children,
}: {
  pools: readonly LimitPool[];
  now: number;
  children: ReactNode;
}) {
  const [history, setHistory] = useState(readLimitHistory);
  const persisted = useRef(history);
  const next = appendLimitHistory(history, pools, now);
  if (next !== history) setHistory(next);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- flush new samples to local storage without overwriting other tabs' series
  useEffect(() => {
    if (persisted.current === history) return;
    persisted.current = history;
    const previous = readLimitHistory();
    const updated = appendLimitHistory(previous, pools, now);
    if (previous === updated) return;
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      /* Unavailable storage leaves the in-memory trace intact. */
    }
  }, [history, pools, now]);
  return (
    <HistoryContext value={history}>
      <div className="@container/limits">
        <div className="grid grid-cols-1 gap-3 @3xl/limits:grid-cols-2">{children}</div>
      </div>
    </HistoryContext>
  );
}
export function CompactLimits({
  pool,
  now,
  color,
  renderAccountName,
  renderSegment,
}: {
  pool: LimitPool;
  now: number;
  color: string;
  renderAccountName: (account: LimitAccount) => ReactNode;
  renderSegment: (row: LimitPoolWindow, member: LimitPoolMember) => ReactNode;
}) {
  const m = useMessages();
  const gt = useGT();
  const showUsed = useClientSettings((s) => s.usageLimitsShowUsed);
  const history = use(HistoryContext);
  const windows = displayLimitWindows(pool);
  const entries = [
    ...windows.filter((w) => w.kind === "weekly"),
    ...windows.filter((w) => w.kind !== "weekly"),
  ]
    .flatMap((w) => {
      const model = buildPaceCurveModel(w, history[historyKey(pool, w)], now);
      return model ? [{ label: w.label, model }] : [];
    })
    .slice(0, 2);
  return (
    <>
      <div className="flex flex-col gap-2.5 divide-y divide-border/40">
        {pool.accounts.map((account) => {
          const rows = windows.flatMap((row) => {
            const member = row.members.find((item) => item.account.key === account.key);
            if (!member) return [];
            const details =
              pool.driver === "cursor" ? cursorUsageWindowDetails(row.id, pool, m) : undefined;
            const reset = formatResetsIn(member.window, now, m, "in");
            return [
              <div key={row.kind + ":" + row.id} className="flex min-w-0 flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex min-w-0 items-baseline gap-1.5">
                    <span className="truncate text-xs font-medium text-foreground/90">
                      {details?.label ?? member.window.label}
                    </span>
                    {paceOf(member.window, now) === "ahead" ? (
                      <span className="shrink-0 text-2xs text-muted-foreground">{gt`Ahead of pace`}</span>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
                    {reset ? (
                      <span className="text-2xs text-muted-foreground">↻ {reset}</span>
                    ) : null}
                    <span className="text-xs font-semibold">
                      {usageLimitDisplayPercent(remainingPercent(member.window), showUsed)}%
                    </span>
                  </div>
                </div>
                {renderSegment(row, member)}
                {details?.description ? (
                  <p className="text-2xs text-muted-foreground">{details.description}</p>
                ) : null}
              </div>,
            ];
          });
          if (!rows.length) return null;
          return (
            <div key={account.key} className="flex flex-col gap-2 not-first:pt-2.5">
              {pool.accounts.length > 1 || account.displayName || account.sourceLabel ? (
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  {renderAccountName(account)}
                  {account.plan ? (
                    <span className="rounded bg-muted px-1.5 text-3xs">{account.plan}</span>
                  ) : null}
                  <span className="truncate text-muted-foreground">{account.sourceLabel}</span>
                </div>
              ) : null}
              {rows}
            </div>
          );
        })}
      </div>
      <CompactPaceCurve entries={entries} now={now} color={color} />
    </>
  );
}
function CompactPaceCurve({
  entries,
  color,
  now,
}: {
  readonly entries: ReadonlyArray<{
    readonly label: string;
    readonly model: PaceCurveModel;
  }>;
  readonly color: string;
  readonly now: number;
}) {
  const gt = useGT();
  const m = useMessages();
  const gradientId = useId();
  const primary = entries[0];
  if (!primary) return null;

  const width = 200;
  const height = 40;
  const padY = 4;
  const plotH = height - padY * 2;
  const toX = (x: number) => Math.max(0, Math.min(1, x)) * width;
  const toY = (y: number) => padY + ((100 - Math.max(0, Math.min(100, y))) / 100) * plotH;
  const polyline = (points: ReadonlyArray<{ readonly x: number; readonly y: number }>) =>
    points.map((pt) => `${toX(pt.x).toFixed(1)},${toY(pt.y).toFixed(1)}`).join(" ");

  const primaryPoints = primary.model.actualPoints;
  const lastPrimary = primaryPoints[primaryPoints.length - 1]!;
  const areaPath =
    primaryPoints.length >= 2
      ? `M ${toX(primaryPoints[0]!.x).toFixed(1)},${toY(0).toFixed(1)} ` +
        primaryPoints.map((pt) => `L ${toX(pt.x).toFixed(1)},${toY(pt.y).toFixed(1)}`).join(" ") +
        ` L ${toX(lastPrimary.x).toFixed(1)},${toY(0).toFixed(1)} Z`
      : "";

  const primaryDepletesAt = primary.model.depletesAtMs;
  const primaryDepletesIn =
    primaryDepletesAt !== null && primaryDepletesAt > now ? primaryDepletesAt - now : null;
  const statusText =
    primary.model.remainingPercent === 0
      ? gt`0% left`
      : primaryDepletesIn !== null
        ? gt`Runs out in ${{ duration: formatDuration(primaryDepletesIn, m) }}`
        : primary.model.elapsedFraction < 0.03
          ? null
          : primary.model.resetsAtMs > now
            ? gt`Lasts to reset`
            : gt`Resetting`;

  return (
    <div className="flex flex-col gap-1 border-t border-border/50 pt-2.5">
      <div className="flex items-center justify-between gap-2 text-2xs">
        <span className="truncate font-medium text-muted-foreground">
          {entries.length > 1 ? gt`${{ label: primary.label }} pace` : gt`Pace curve`}
        </span>
        <span
          className={cn(
            "shrink-0 tabular-nums",
            primaryDepletesIn !== null ? "text-warning-foreground" : "text-muted-foreground",
          )}
        >
          {statusText}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="h-10 w-full overflow-visible"
        aria-hidden
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.22} />
            <stop offset="100%" stopColor={color} stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <line
          x1={0}
          y1={toY(100)}
          x2={width}
          y2={toY(0)}
          stroke="currentColor"
          strokeOpacity={0.22}
          strokeWidth={1}
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
        {entries[1] ? (
          <polyline
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.35}
            strokeWidth={1.25}
            vectorEffect="non-scaling-stroke"
            points={polyline(entries[1].model.actualPoints)}
          />
        ) : null}
        <path d={areaPath} fill={`url(#${gradientId})`} />
        <polyline
          fill="none"
          stroke={color}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          points={polyline(primaryPoints)}
        />
        <line
          x1={toX(lastPrimary.x)}
          y1={toY(lastPrimary.y)}
          x2={toX(primary.model.projectedEnd.x)}
          y2={toY(primary.model.projectedEnd.y)}
          stroke={color}
          strokeOpacity={0.55}
          strokeWidth={1.25}
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={toX(lastPrimary.x)} cy={toY(lastPrimary.y)} r={2.25} fill={color} />
      </svg>
    </div>
  );
}
