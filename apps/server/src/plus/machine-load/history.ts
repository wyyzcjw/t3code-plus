import * as NodeOS from "node:os";
import type { HostResourcesSnapshot } from "@t3tools/contracts";
export function createLoadHistory(platform: string) {
  const bins = new Map<number, { cpu: number | null; memory: number }>();
  return (sample: HostResourcesSnapshot, enabled: boolean): HostResourcesSnapshot => {
    if (!enabled) {
      bins.clear();
      return sample;
    }
    const slot = Math.floor(sample.sampledAt / 12500);
    for (const key of bins.keys()) if (key <= slot - 24 || key > slot) bins.delete(key);
    bins.set(slot, {
      cpu: sample.cpuUtilization,
      memory: sample.totalMemoryBytes
        ? Math.max(0, Math.min(1, 1 - sample.availableMemoryBytes / sample.totalMemoryBytes))
        : 0,
    });
    const points = [...bins.values()];
    const [one, five, fifteen] = NodeOS.loadavg();
    return {
      ...sample,
      ...(platform !== "win32" && one !== undefined && five !== undefined && fifteen !== undefined
        ? { loadAverage: [one, five, fifteen] as const }
        : {}),
      cpuHistory: points.flatMap((p) => (p.cpu === null ? [] : [p.cpu * 100])),
      memoryHistory: points.map((p) => p.memory * 100),
    };
  };
}
