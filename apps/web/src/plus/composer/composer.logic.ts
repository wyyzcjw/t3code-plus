// E4 decision logic adapted from t3code-enhancer's composer module
// (`usage-rings-ui.mjs`) as pure functions over upstream state.
import type { ProviderOptionChoice, RuntimeMode } from "@t3tools/contracts";

const PERMISSION_RANK: Readonly<Record<RuntimeMode, number>> = {
  "approval-required": 0,
  "auto-accept-edits": 1,
  auto: 2,
  "full-access": 3,
};

export function permissionRank(mode: RuntimeMode): number {
  return PERMISSION_RANK[mode];
}

/** Modes where the agent acts without asking first. */
export function isHighPermission(mode: RuntimeMode): boolean {
  return mode === "auto" || mode === "full-access";
}

export type PermissionTone = "normal" | "warning" | "danger";

export function permissionTone(mode: RuntimeMode): PermissionTone {
  if (mode === "full-access") return "danger";
  if (mode === "auto") return "warning";
  return "normal";
}

/**
 * Escalating into a high-permission mode needs a second confirmation;
 * de-escalating or moving between supervised modes applies immediately.
 */
export function requiresPermissionConfirmation(from: RuntimeMode, to: RuntimeMode): boolean {
  return from !== to && isHighPermission(to) && permissionRank(to) > permissionRank(from);
}

export type PermissionNotice = "high-from-default" | "high-override" | null;

/**
 * A new draft starts from the user's default mode, never silently from the
 * previous thread's mode (upstream draft store). When that default itself
 * is high-permission the resident chip must say so instead of looking like
 * an ordinary inherited state.
 */
export function resolvePermissionNotice(input: {
  readonly mode: RuntimeMode;
  readonly defaultMode: RuntimeMode | undefined;
  readonly isDraft: boolean;
}): PermissionNotice {
  if (!isHighPermission(input.mode)) return null;
  if (input.isDraft && input.defaultMode === input.mode) return "high-from-default";
  return "high-override";
}

export interface EffortSliderStep {
  readonly id: string;
  readonly label: string;
  readonly isDefault: boolean;
  /** Prompt-injected levels (e.g. Ultrathink) cannot be picked from the slider. */
  readonly disabled: boolean;
}

const OFF_LEVELS = new Set(["off", "none"]);

/**
 * Slider steps in ascending order. Some agents list levels high-to-low with
 * an off level last; that order is reversed so the slider always grows to
 * the right. Prompt-injected values stay visible but disabled rather than
 * pretending the slider can select them.
 */
export function buildEffortSliderSteps(input: {
  readonly options: ReadonlyArray<ProviderOptionChoice>;
  readonly promptInjectedValues?: ReadonlyArray<string> | undefined;
}): ReadonlyArray<EffortSliderStep> {
  const injected = new Set(input.promptInjectedValues ?? []);
  const ordered =
    input.options.length > 1 && OFF_LEVELS.has(input.options.at(-1)!.id)
      ? input.options.toReversed()
      : input.options;
  return ordered.map((option) => ({
    id: option.id,
    label: option.label,
    isDefault: option.isDefault === true,
    disabled: injected.has(option.id),
  }));
}

/** Index of the current level, or the default level, or the first enabled step. */
export function effortSliderIndex(
  steps: ReadonlyArray<EffortSliderStep>,
  currentId: string | null | undefined,
): number {
  const current = steps.findIndex((step) => step.id === currentId);
  if (current >= 0) return current;
  const fallback = steps.findIndex((step) => step.isDefault && !step.disabled);
  if (fallback >= 0) return fallback;
  const firstEnabled = steps.findIndex((step) => !step.disabled);
  return firstEnabled >= 0 ? firstEnabled : 0;
}

/**
 * The step a slider position lands on: clamped to the track and snapped
 * away from disabled steps in the direction of travel.
 */
export function effortStepAtIndex(
  steps: ReadonlyArray<EffortSliderStep>,
  index: number,
  direction: 1 | -1 = 1,
): EffortSliderStep | null {
  if (steps.length === 0) return null;
  const clamped = Math.max(0, Math.min(steps.length - 1, Math.round(index)));
  for (let offset = 0; offset < steps.length; offset += 1) {
    const candidate = steps[clamped + offset * direction];
    if (candidate && !candidate.disabled) return candidate;
    const other = steps[clamped - offset * direction];
    if (other && !other.disabled) return other;
  }
  return null;
}

export type SpeedTierId = "standard" | "fast" | "ultrafast";

export interface SpeedTier {
  readonly id: SpeedTierId;
  /** The model option value that selects this tier; null when unsupported. */
  readonly value: string | boolean | null;
  readonly supported: boolean;
  readonly selected: boolean;
}

export const SPEED_TIER_ORDER: ReadonlyArray<SpeedTierId> = ["standard", "fast", "ultrafast"];

/** Classify a service-tier option the way enhancer's `t3ClassifySpeedTier` does. */
export function classifySpeedTier(option: ProviderOptionChoice): SpeedTierId {
  if (option.id === "ultrafast" || option.label === "Ultrafast") return "ultrafast";
  if (option.id === "fast" || option.id === "priority" || option.label === "Fast") return "fast";
  return "standard";
}

/**
 * Standard / Fast / Ultrafast over whatever the model actually offers:
 * a `serviceTier` select, or Claude's boolean `fastMode` (Standard/Fast,
 * Ultrafast shown disabled). No speed capability at all returns null so
 * the control hides instead of faking tiers.
 */
export function buildSpeedTiers(input: {
  readonly serviceTierOptions?: ReadonlyArray<ProviderOptionChoice> | undefined;
  readonly serviceTierValue?: string | undefined;
  readonly fastModeValue?: boolean | undefined;
}): ReadonlyArray<SpeedTier> | null {
  if (input.serviceTierOptions && input.serviceTierOptions.length > 0) {
    const byTier = new Map<SpeedTierId, ProviderOptionChoice>();
    for (const option of input.serviceTierOptions) {
      const tier = classifySpeedTier(option);
      if (!byTier.has(tier)) byTier.set(tier, option);
    }
    const current =
      input.serviceTierOptions.find((option) => option.id === input.serviceTierValue) ??
      input.serviceTierOptions.find((option) => option.isDefault) ??
      null;
    const selectedTier = current ? classifySpeedTier(current) : "standard";
    return SPEED_TIER_ORDER.map((id) => {
      const option = byTier.get(id);
      return {
        id,
        value: option?.id ?? null,
        supported: option !== undefined,
        selected: id === selectedTier,
      };
    });
  }
  if (input.fastModeValue !== undefined) {
    const fast = input.fastModeValue === true;
    return [
      { id: "standard", value: false, supported: true, selected: !fast },
      { id: "fast", value: true, supported: true, selected: fast },
      { id: "ultrafast", value: null, supported: false, selected: false },
    ];
  }
  return null;
}

/**
 * Ultracode is a workflow switch under the speed tiers, not a fourth tier.
 * It shows when the Plus sub-switch allows it, and always while it is on so
 * the user can turn it back off even after disabling the sub-switch.
 */
export function shouldShowUltracode(input: {
  readonly supported: boolean;
  readonly subSwitchEnabled: boolean;
  readonly currentlyOn: boolean;
}): boolean {
  return input.supported && (input.subSwitchEnabled || input.currentlyOn);
}

export type PlusContextCategoryId =
  | "files"
  | "folder"
  | "preview"
  | "workspace"
  | "pull-request"
  | "environment"
  | "skill";

export interface PlusContextCategory {
  readonly id: PlusContextCategoryId;
  readonly enabled: boolean;
  /** Why the category cannot run here; present only when disabled. */
  readonly disabledReason?: "no-folder-picker" | "preview-panel" | "no-linked-environment";
}

// Seven categories over upstream entries; preview has no composer-side
// attach API, so it is listed disabled rather than faked.
export function buildPlusContextCategories(input: {
  readonly canPickFolder: boolean;
  readonly linkedEnvironmentCount: number;
}): ReadonlyArray<PlusContextCategory> {
  return [
    { id: "files", enabled: true },
    input.canPickFolder
      ? { id: "folder", enabled: true }
      : { id: "folder", enabled: false, disabledReason: "no-folder-picker" },
    { id: "preview", enabled: false, disabledReason: "preview-panel" },
    { id: "workspace", enabled: true },
    { id: "pull-request", enabled: true },
    input.linkedEnvironmentCount > 0
      ? { id: "environment", enabled: true }
      : { id: "environment", enabled: false, disabledReason: "no-linked-environment" },
    { id: "skill", enabled: true },
  ];
}

/** Trigger text inserted at the prompt end to open the upstream search menu. */
export function plusContextTriggerText(id: PlusContextCategoryId): string | null {
  switch (id) {
    case "workspace":
    case "environment":
      return "@";
    case "pull-request":
      return "#";
    case "skill":
      return "$";
    default:
      return null;
  }
}

export type PlusComposerLayout = "full" | "compact" | "overflow";

/**
 * Below 900px the resident permission chip drops its label (icon + tooltip
 * + aria-label remain) so the input area is never squeezed; below 640px it
 * also yields to the upstream overflow menu measurement. The composer row
 * never scrolls horizontally.
 */
export function resolvePlusComposerLayout(width: number): PlusComposerLayout {
  if (width >= 900) return "full";
  if (width >= 640) return "compact";
  return "overflow";
}
