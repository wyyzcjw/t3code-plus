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

export function hasComposerToken(prompt: string, token: string): boolean {
  for (let i = prompt.indexOf(token); i >= 0 && token; i = prompt.indexOf(token, i + 1)) {
    const end = i + token.length;
    if (
      (i === 0 || /[\s([{,"']/.test(prompt.charAt(i - 1))) &&
      (end === prompt.length || /[\s)\]},;:"']/.test(prompt.charAt(end)))
    )
      return true;
  }
  return false;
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
