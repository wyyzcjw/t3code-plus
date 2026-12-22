export type PowerTier = "neutral" | "cobalt" | "prism";
export type StarfieldDensity = "low" | "med" | "high" | "max";

const PRISM_LEVEL_IDS = new Set(["max", "ultra", "ultracode", "ultrathink"]);
const COBALT_LEVEL_IDS = new Set(["high", "xhigh", "extra_high", "extra-high", "extrahigh"]);
const LOW_LEVEL_IDS = new Set(["none", "off", "minimal", "low"]);

export function resolveReasoningPowerVisuals(input: {
  readonly selectedId: string | undefined;
  readonly selectedIndex: number;
  readonly count: number;
}): {
  readonly tier: PowerTier;
  readonly density: StarfieldDensity;
  readonly ratio: number;
} {
  const normalizedId = input.selectedId?.toLowerCase() ?? "";
  const safeCount = Math.max(input.count, 1);
  const stepRatio =
    safeCount <= 1 ? 1 : Math.max(0, Math.min(1, input.selectedIndex / (safeCount - 1)));
  const ratio =
    safeCount <= 1
      ? 1
      : input.selectedIndex <= 0
        ? normalizedId === "none" || normalizedId === "off"
          ? 0.14
          : 0.25
        : 0.25 + stepRatio * 0.75;

  if (
    PRISM_LEVEL_IDS.has(normalizedId) ||
    (safeCount >= 4 && input.selectedIndex === safeCount - 1 && !COBALT_LEVEL_IDS.has(normalizedId))
  ) {
    return { tier: "prism", density: "max", ratio };
  }
  if (COBALT_LEVEL_IDS.has(normalizedId) || stepRatio >= 0.65) {
    return { tier: "cobalt", density: "high", ratio };
  }
  if (LOW_LEVEL_IDS.has(normalizedId) || stepRatio <= 0.25) {
    return { tier: "neutral", density: "low", ratio };
  }
  return { tier: "neutral", density: "med", ratio };
}
