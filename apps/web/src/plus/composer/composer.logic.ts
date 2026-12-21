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
  readonly description?: string | undefined;
  readonly isDefault: boolean;
  /** Prompt-injected levels cannot be picked from the slider. */
  readonly disabled: boolean;
}

const OFF_LEVELS = new Set(["off", "none"]);

/**
 * Slider steps in ascending order over selectable choices (prompt-injected
 * levels such as Ultrathink are excluded so the highest real level lands at
 * the right edge of the capsule track and triggers max-effort styling).
 * Reversed agent lists (off last) are flipped so the slider grows to the right.
 */
export function buildEffortSliderSteps(input: {
  readonly options: ReadonlyArray<ProviderOptionChoice>;
  readonly promptInjectedValues?: ReadonlyArray<string> | undefined;
}): ReadonlyArray<EffortSliderStep> {
  const injected = new Set(input.promptInjectedValues ?? []);
  const selectable = input.options.filter((option) => !injected.has(option.id));
  const ordered =
    selectable.length > 1 && OFF_LEVELS.has(selectable.at(-1)!.id)
      ? selectable.toReversed()
      : selectable;
  return ordered.map((option) => ({
    id: option.id,
    label: option.label,
    ...(option.description ? { description: option.description } : {}),
    isDefault: option.isDefault === true,
    disabled: false,
  }));
}

/** Index of the default effort step, falling back to "medium" or the first enabled step. */
export function resolveDefaultEffortIndex(steps: ReadonlyArray<EffortSliderStep>): number {
  const explicit = steps.findIndex((step) => step.isDefault && !step.disabled);
  if (explicit >= 0) return explicit;
  const medium = steps.findIndex((step) => step.id === "medium" && !step.disabled);
  if (medium >= 0) return medium;
  const firstEnabled = steps.findIndex((step) => !step.disabled);
  return firstEnabled >= 0 ? firstEnabled : 0;
}

/** Index of the current level, or the default level, or the first enabled step. */
export function effortSliderIndex(
  steps: ReadonlyArray<EffortSliderStep>,
  currentId: string | null | undefined,
): number {
  const current = steps.findIndex((step) => step.id === currentId);
  if (current >= 0) return current;
  return resolveDefaultEffortIndex(steps);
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
  /** Model option id or boolean value selected when this tier is picked. */
  readonly value: string | boolean;
  /** Provider-supplied label when present; undefined falls back to localized tier name. */
  readonly label?: string | undefined;
  readonly description?: string | undefined;
  readonly selected: boolean;
}

export const SPEED_TIER_ORDER: ReadonlyArray<SpeedTierId> = ["standard", "fast", "ultrafast"];

/**
 * Classify a service-tier option into standard/fast/ultrafast.
 * Checks ultrafast before fast so "fast" never shadows "ultrafast".
 */
export function classifySpeedTier(option: ProviderOptionChoice): SpeedTierId {
  const id = option.id.trim().toLowerCase();
  const label = option.label.trim().toLowerCase();
  if (
    id === "ultrafast" ||
    /\bultra[-_\s]?fast\b/i.test(id) ||
    /\bultra[-_\s]?fast\b/i.test(label) ||
    /极速/.test(option.label)
  ) {
    return "ultrafast";
  }
  if (
    id === "fast" ||
    id === "priority" ||
    /\bfast\b/i.test(id) ||
    /\bfast\b/i.test(label) ||
    /快速/.test(option.label)
  ) {
    return "fast";
  }
  return "standard";
}

/**
 * Only the speed tiers the model actually offers: 2-tier models stay 2-tier
 * (Standard / Fast) and 3-tier models show Standard / Fast / Ultrafast,
 * preserving provider labels and tooltips.
 */
export function buildSpeedTiers(input: {
  readonly serviceTierOptions?: ReadonlyArray<ProviderOptionChoice> | undefined;
  readonly serviceTierValue?: string | undefined;
  readonly fastModeValue?: boolean | undefined;
}): ReadonlyArray<SpeedTier> | null {
  if (input.serviceTierOptions && input.serviceTierOptions.length > 1) {
    const current =
      input.serviceTierOptions.find((option) => option.id === input.serviceTierValue) ??
      input.serviceTierOptions.find((option) => option.isDefault) ??
      input.serviceTierOptions[0]!;
    return input.serviceTierOptions.map((option) => ({
      id: classifySpeedTier(option),
      value: option.id,
      label: option.label,
      ...(option.description ? { description: option.description } : {}),
      selected: option.id === current.id,
    }));
  }
  if (input.fastModeValue !== undefined) {
    const fast = input.fastModeValue === true;
    return [
      { id: "standard", value: false, selected: !fast },
      { id: "fast", value: true, selected: fast },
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

/** Order provider entries by saved user order, appending unseen entries at the end. */
export function applyProviderOrder<T extends { readonly instanceId: string }>(
  entries: ReadonlyArray<T>,
  order: ReadonlyArray<string>,
): ReadonlyArray<T> {
  if (order.length === 0) return entries;
  const rank = new Map(order.map((id, index) => [id, index] as const));
  return entries
    .map((entry, index) => ({ entry, rank: rank.get(entry.instanceId) ?? rank.size + index }))
    .toSorted((left, right) => left.rank - right.rank)
    .map((item) => item.entry);
}

/** Move a provider id to another slot in the saved harness grid order. */
export function moveProviderOrder(
  order: ReadonlyArray<string>,
  fromId: string,
  toId: string,
): ReadonlyArray<string> {
  const from = order.indexOf(fromId);
  const to = order.indexOf(toId);
  if (from < 0 || to < 0 || from === to) return order;
  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, fromId);
  return next;
}

/** Default speed tier value (explicit default, else standard tier, else first tier). */
export function resolveDefaultSpeedTier(
  tiers: ReadonlyArray<SpeedTier>,
  serviceTierOptions?: ReadonlyArray<ProviderOptionChoice> | undefined,
): SpeedTier | null {
  if (tiers.length === 0) return null;
  if (serviceTierOptions) {
    const explicit = serviceTierOptions.find((option) => option.isDefault);
    if (explicit) {
      const matched = tiers.find((tier) => tier.value === explicit.id);
      if (matched) return matched;
    }
  }
  return tiers.find((tier) => tier.id === "standard") ?? tiers[0] ?? null;
}
