import type { HostResourcesSnapshot } from "@t3tools/contracts/resourceTelemetry";

const WINDOW_MS = 120_000;
const MAX_POINTS = 24;
const MIN_GAP_MS = 4_000;

function createSeries() {
  const points: Array<{ at: number; percent: number }> = [];
  return (at: number, fraction: number | null) => {
    while (points.length && points[0]!.at <= at - WINDOW_MS) points.shift();
    const last = points.at(-1);
    if (fraction !== null && (!last || at - last.at >= MIN_GAP_MS)) {
      points.push({ at, percent: Math.round(Math.min(1, Math.max(0, fraction)) * 100) });
      if (points.length > MAX_POINTS) points.shift();
    }
    return points;
  };
}

export function createLoadHistory() {
  const cpu = createSeries();
  const memory = createSeries();
  return {
    record(at: number, utilization: number | null, used: number | null) {
      cpu(at, utilization);
      memory(at, used);
    },
    snapshot(
      sample: HostResourcesSnapshot,
      loadAverage: readonly number[] | null,
    ): HostResourcesSnapshot {
      const [one, five, fifteen] = loadAverage ?? [];
      const used =
        sample.totalMemoryBytes > 0
          ? 1 - sample.availableMemoryBytes / sample.totalMemoryBytes
          : null;
      return {
        ...sample,
        ...(one !== undefined && five !== undefined && fifteen !== undefined
          ? { loadAverage: [one, five, fifteen] as const }
          : {}),
        cpuHistory: cpu(sample.sampledAt, sample.cpuUtilization).map((p) => p.percent),
        memoryHistory: memory(sample.sampledAt, used).map((p) => p.percent),
      };
    },
  };
}
