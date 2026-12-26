/**
 * E5 topbar machine-load rings (CPU / memory / disk).
 * Quota, context and streaming tok/s live in the composer footer (PlusComposerUsage);
 * the header only hosts opt-in machine-load rings when E5 rings and loadRings are on.
 */
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { HostResourcesSnapshot } from "@t3tools/contracts/resourceTelemetry";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import { part, plural, useGT } from "gt-react";
import { useSyncExternalStore, type ReactNode } from "react";

import { percentOf, summarizeHostStorage } from "@t3tools/client-runtime/host-storage";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../../components/ui/tooltip";
import { useEnvironmentSettings } from "../../hooks/useSettings";
import { formatBytes } from "../../lib/formatBytes";
import { cn } from "../../lib/utils";
import { environmentHostPressureAtom, environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { isPlusEnabled, resolvePlusValue } from "../registry";
import {
  formatPercent,
  loadTone,
  resolveTopbarMode,
  ringGeometry,
  type QuotaTone,
} from "./usageRings.logic";

export interface PlusUsageTopbarProps {
  readonly environmentId: EnvironmentId;
}

function toneStroke(tone: QuotaTone): string {
  return tone === "exceeded"
    ? "var(--plus-color-danger)"
    : tone === "warning"
      ? "var(--warning)"
      : "var(--plus-color-accent)";
}

function toneTextClass(tone: QuotaTone): string | undefined {
  return tone === "exceeded"
    ? "text-error-foreground"
    : tone === "warning"
      ? "text-warning-foreground"
      : undefined;
}

function RingCircle(props: {
  readonly center: number;
  readonly size: number;
  readonly strokeWidth: number;
  readonly percent: number | null;
  readonly tone: QuotaTone;
}) {
  const geometry = ringGeometry(props);
  const circle = {
    cx: props.center,
    cy: props.center,
    r: geometry.radius,
    fill: "none",
    strokeWidth: props.strokeWidth,
  } as const;
  return (
    <>
      {/* Track in the border token so it survives dark mode. */}
      <circle {...circle} stroke="var(--plus-color-border)" />
      {props.percent !== null && props.percent > 0 ? (
        <circle
          {...circle}
          stroke={toneStroke(props.tone)}
          strokeLinecap="round"
          strokeDasharray={geometry.circumference}
          strokeDashoffset={geometry.dashOffset}
          transform={`rotate(-90 ${props.center} ${props.center})`}
        />
      ) : null}
    </>
  );
}

function StatsRow(props: { readonly label: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="shrink-0 text-muted-foreground">{props.label}</span>
      <span className="text-end text-foreground tabular-nums">{props.children}</span>
    </div>
  );
}

const IDLE_HOST_RESOURCES_ATOM = Atom.make(
  AsyncResult.initial<HostResourcesSnapshot, never>(),
).pipe(Atom.withLabel("plus-usage-rings:machine-load:idle"));

function subscribeDocumentVisibility(onStoreChange: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  document.addEventListener("visibilitychange", onStoreChange);
  return () => document.removeEventListener("visibilitychange", onStoreChange);
}

function readDocumentVisible(): boolean {
  return typeof document === "undefined" || document.visibilityState !== "hidden";
}

const readServerDocumentVisible = () => true;

/**
 * CPU / memory / disk rings over the details panel's live host-resources
 * source; subscribed only while loadRings is on, hidden while disconnected.
 */
export function MachineLoadRings(props: {
  readonly environmentId: EnvironmentId;
  details?: boolean;
}) {
  const gt = useGT();
  const documentVisible = useSyncExternalStore(
    subscribeDocumentVisibility,
    readDocumentVisible,
    readServerDocumentVisible,
  );
  const result = useAtomValue(
    documentVisible
      ? serverEnvironment.liveHostResources({ environmentId: props.environmentId, input: {} })
      : IDLE_HOST_RESOURCES_ATOM,
  );
  const pressure = useAtomValue(environmentHostPressureAtom, (pressures) =>
    pressures.get(props.environmentId),
  );
  const connected = useAtomValue(
    environmentPresentations.presentationsAtom,
    (presentations) => presentations.get(props.environmentId)?.connection.phase === "connected",
  );
  const sample = result._tag === "Success" ? result.value : null;
  if (!connected || sample === null) return null;

  const usedMemory = Math.max(0, sample.totalMemoryBytes - sample.availableMemoryBytes);
  const storage = summarizeHostStorage(sample);
  const rings = [
    {
      key: "cpu",
      label: gt({ context: "machine load row label" })`CPU`,
      percent: sample.cpuUtilization === null ? null : percentOf(sample.cpuUtilization),
      tone: loadTone(pressure?.cpu),
      detail:
        sample.cpuUtilization === null
          ? gt`Unavailable`
          : gt`${plural(
              { count: sample.cpuCount },
              {
                one: part`${{ count: sample.cpuCount }} CPU`,
                other: part`${{ count: sample.cpuCount }} CPUs`,
              },
            )}`,
    },
    {
      key: "memory",
      label: gt({ context: "machine load row label" })`Memory`,
      percent: sample.totalMemoryBytes > 0 ? percentOf(usedMemory / sample.totalMemoryBytes) : null,
      tone: loadTone(pressure?.memory),
      detail: gt`${{ used: formatBytes(usedMemory) }} / ${{
        total: formatBytes(sample.totalMemoryBytes),
      }}`,
    },
    ...(storage !== null
      ? [
          {
            key: "disk",
            label: gt({ context: "machine load row label" })`Disk`,
            percent: storage.primary.usedPercent,
            tone: loadTone(pressure?.disk),
            detail: props.details
              ? gt`${{ available: formatBytes(storage.primary.freeBytes) }} available`
              : gt`${{ used: formatBytes(storage.primary.usedBytes) }} / ${{
                  total: formatBytes(storage.primary.totalBytes),
                }}`,
          },
        ]
      : []),
  ];
  if (props.details) {
    const cards = rings.map((ring) => ({
      ...ring,
      tone:
        ring.tone !== "normal" || ring.percent === null
          ? ring.tone
          : ring.percent >= 90
            ? ("exceeded" as const)
            : ring.percent >= 80
              ? ("warning" as const)
              : ring.tone,
    }));
    return (
      <div className="flex flex-col gap-2 px-2 py-1">
        {cards.map((ring) => (
          <Tooltip key={ring.key}>
            <TooltipTrigger
              render={
                <div
                  tabIndex={0}
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, " + toneStroke(ring.tone) + " 10%, transparent)",
                  }}
                  className="flex min-h-14 items-center gap-2.5 rounded-xl px-3 py-2.5"
                />
              }
            >
              <svg className="shrink-0" width={32} height={32} aria-hidden>
                <RingCircle
                  center={16}
                  size={32}
                  strokeWidth={3.2}
                  percent={ring.percent}
                  tone={ring.tone}
                />
              </svg>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-(length:--plus-label-size)">
                  {ring.label}
                  <span
                    className={cn("text-base font-medium tabular-nums", toneTextClass(ring.tone))}
                  >
                    {formatPercent(ring.percent)}
                  </span>
                </div>
                <div className="truncate text-xs text-muted-foreground">{ring.detail}</div>
              </div>
            </TooltipTrigger>
            <TooltipPopup side="left">
              {ring.key === "memory"
                ? ring.tone === "normal"
                  ? gt`${{ available: formatBytes(sample.availableMemoryBytes) }} available`
                  : gt`Agents keep waiting while the system frees up memory.`
                : ring.key === "cpu" && ring.tone !== "normal"
                  ? gt`Some tasks are waiting for a free CPU.`
                  : ring.detail}
            </TooltipPopup>
          </Tooltip>
        ))}
      </div>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            tabIndex={0}
            aria-label={gt`Machine load`}
            className="flex items-center gap-2 rounded-lg px-1 py-0.5 outline-none [-webkit-app-region:no-drag] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring max-[900px]:hidden"
          />
        }
      >
        {rings.map((ring) => (
          <span key={ring.key} className="flex flex-col items-center gap-0.5">
            <span className="relative block size-[30px] shrink-0">
              <svg width={30} height={30} viewBox="0 0 30 30" aria-hidden>
                <RingCircle
                  center={15}
                  size={30}
                  strokeWidth={3}
                  percent={ring.percent}
                  tone={ring.tone}
                />
              </svg>
              <span
                className={cn(
                  "absolute inset-0 flex items-center justify-center text-3xs leading-none font-medium text-foreground tabular-nums",
                  toneTextClass(ring.tone),
                )}
              >
                {formatPercent(ring.percent)}
              </span>
            </span>
            <span className="max-w-12 truncate text-3xs leading-none text-muted-foreground">
              {ring.label}
            </span>
          </span>
        ))}
      </TooltipTrigger>
      <TooltipPopup side="bottom" align="end">
        <div className="flex w-56 flex-col gap-1 py-0.5">
          <div className="font-medium text-foreground">{gt`Machine load`}</div>
          {rings.map((ring) => (
            <StatsRow key={ring.key} label={ring.label}>
              {formatPercent(ring.percent)} · {ring.detail}
            </StatsRow>
          ))}
        </div>
      </TooltipPopup>
    </Tooltip>
  );
}

export function useDetailRings(environmentId: EnvironmentId) {
  const switches = useEnvironmentSettings(environmentId, (settings) => ({
    dataLayer: isPlusEnabled(settings.plus, "plus.usage.dataLayer"),
    topbar: resolvePlusValue(settings.plus, "plus.usage.topbar"),
    loadRings: isPlusEnabled(settings.plus, "plus.usage.loadRings"),
  }));
  const mode = resolveTopbarMode(switches);
  return { rings: mode === "rings", load: mode === "rings" && switches.loadRings };
}
export function PlusUsageTopbar(props: PlusUsageTopbarProps) {
  const { load } = useDetailRings(props.environmentId);
  if (!load) return null;
  return (
    <div className="flex shrink-0 items-center gap-2" data-plus-usage-topbar="rings">
      <MachineLoadRings environmentId={props.environmentId} />
    </div>
  );
}
