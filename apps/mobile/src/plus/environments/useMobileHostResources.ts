import { useAtomValue } from "@effect/atom-react";
import { useIsFocused } from "@react-navigation/native";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { HostDiskSnapshot, HostResourcesSnapshot } from "@t3tools/contracts/resourceTelemetry";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { serverEnvironment } from "../../state/server";

export type MobileHostLoadTone = "error" | "warning" | null;

export interface MobileHostLoadView {
  readonly snapshot: HostResourcesSnapshot;
  readonly cpuCount: number;
  readonly cpuPercent: number | null;
  readonly memoryPercent: number | null;
  readonly memoryUsedBytes: number | null;
  readonly memoryTotalBytes: number | null;
  readonly diskPercent: number | null;
  readonly diskUsedBytes: number | null;
  readonly diskFreeBytes: number | null;
  readonly diskTotalBytes: number | null;
  readonly disks: ReadonlyArray<HostDiskSnapshot>;
  readonly cpuTone: MobileHostLoadTone;
  readonly memoryTone: MobileHostLoadTone;
  readonly diskTone: MobileHostLoadTone;
  readonly overallTone: MobileHostLoadTone;
  readonly load1m: string | null;
  readonly cpuHistory: ReadonlyArray<number>;
  readonly memoryHistory: ReadonlyArray<number>;
}

const IDLE_HOST_RESOURCES_ATOM = Atom.make(
  AsyncResult.initial<HostResourcesSnapshot, never>(),
).pipe(Atom.withLabel("mobile:host-resources:idle"));

function subscribeAppForeground(listener: () => void) {
  const subscription = AppState.addEventListener("change", listener);
  return () => subscription.remove();
}

function readAppForeground(): boolean {
  return AppState.currentState === "active";
}

export function toneForUsagePercent(percent: number | null): MobileHostLoadTone {
  if (percent === null) return null;
  if (percent >= 95) return "error";
  if (percent > 85) return "warning";
  return null;
}

function worstLoadTone(...tones: ReadonlyArray<MobileHostLoadTone>): MobileHostLoadTone {
  if (tones.includes("error")) return "error";
  if (tones.includes("warning")) return "warning";
  return null;
}

function clampPercent(fraction: number): number {
  return Math.max(0, Math.min(100, Math.round(fraction * 100)));
}

/**
 * Subscribes to live host resources only while the device is connected, the owning screen is
 * focused, and the app is in the foreground—zero background polling or battery drain.
 */
export function useMobileHostResources(
  environmentId: EnvironmentId,
  connected: boolean,
): MobileHostLoadView | null {
  const isFocused = useIsFocused();
  const isForeground = useSyncExternalStore(subscribeAppForeground, readAppForeground);
  const pollingActive = connected && isFocused && isForeground;

  const result = useAtomValue(
    pollingActive
      ? serverEnvironment.liveHostResources({ environmentId, input: {} })
      : IDLE_HOST_RESOURCES_ATOM,
  );

  const sample = Option.getOrNull(AsyncResult.value(result));
  if (!pollingActive || sample === null) return null;

  const cpuPercent = sample.cpuUtilization === null ? null : clampPercent(sample.cpuUtilization);
  const memoryTotalBytes = sample.totalMemoryBytes > 0 ? sample.totalMemoryBytes : null;
  const memoryUsedBytes =
    memoryTotalBytes === null ? null : Math.max(0, memoryTotalBytes - sample.availableMemoryBytes);
  const memoryPercent =
    memoryTotalBytes !== null && memoryUsedBytes !== null
      ? clampPercent(memoryUsedBytes / memoryTotalBytes)
      : null;

  const disks = sample.disks ?? [];
  const primaryDisk = disks.find((disk) => disk.isT3Storage) ?? disks[0] ?? null;
  const fallbackDiskTotal = sample.diskTotalBytes ?? null;
  const diskTotalBytes =
    primaryDisk?.totalBytes ??
    (fallbackDiskTotal !== null && fallbackDiskTotal > 0 ? fallbackDiskTotal : null);
  const diskFreeBytes = primaryDisk?.freeBytes ?? sample.diskFreeBytes ?? null;
  const diskUsedBytes =
    diskTotalBytes !== null && diskFreeBytes !== null
      ? Math.max(0, diskTotalBytes - diskFreeBytes)
      : null;
  const diskPercent =
    diskTotalBytes !== null && diskUsedBytes !== null && diskTotalBytes > 0
      ? clampPercent(diskUsedBytes / diskTotalBytes)
      : null;

  const cpuTone = toneForUsagePercent(cpuPercent);
  const memoryTone = toneForUsagePercent(memoryPercent);
  const diskTone = toneForUsagePercent(diskPercent);
  const overallTone = worstLoadTone(cpuTone, memoryTone, diskTone);

  const load1m =
    sample.loadAverage !== undefined && Number.isFinite(sample.loadAverage[0])
      ? sample.loadAverage[0].toFixed(2)
      : null;

  return {
    snapshot: sample,
    cpuCount: sample.cpuCount,
    cpuPercent,
    memoryPercent,
    memoryUsedBytes,
    memoryTotalBytes,
    diskPercent,
    diskUsedBytes,
    diskFreeBytes,
    diskTotalBytes,
    disks,
    cpuTone,
    memoryTone,
    diskTone,
    overallTone,
    load1m,
    cpuHistory: sample.cpuHistory ?? [],
    memoryHistory: sample.memoryHistory ?? [],
  };
}
