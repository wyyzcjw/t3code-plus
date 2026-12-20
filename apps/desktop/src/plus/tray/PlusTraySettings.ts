// Plus tray switches live in the server settings file (`settings.json`) under
// the top-level `plus` object, keyed by the full switch id. This module only
// reads that shape; the settings page (foundation) owns registering/editing
// the switches. Anything unreadable or malformed falls back to the defaults
// below so a broken settings file can never break window closing.

export const PLUS_TRAY_SWITCH_ID = "plus.workspace.tray";
export const PLUS_TRAY_CLOSE_TO_TRAY_SWITCH_ID = "plus.workspace.tray.closeToTray";
export const PLUS_TRAY_NOTIFY_ON_COMPLETE_SWITCH_ID = "plus.workspace.tray.notifyOnComplete";
export const PLUS_TRAY_HINT_SHOWN_SWITCH_ID = "plus.workspace.tray.hintShown";

export interface PlusTraySettings {
  readonly enabled: boolean;
  readonly closeToTray: boolean;
  readonly notifyOnComplete: boolean;
  readonly hintShown: boolean;
}

export const DEFAULT_PLUS_TRAY_SETTINGS: PlusTraySettings = {
  enabled: true,
  closeToTray: true,
  notifyOnComplete: true,
  hintShown: false,
};

function readBooleanSwitch(
  plus: Record<string, unknown>,
  switchId: string,
  fallback: boolean,
): boolean {
  const value = plus[switchId];
  return typeof value === "boolean" ? value : fallback;
}

/** Parses raw `settings.json` contents; never throws. */
export function parsePlusTraySettings(raw: string | null | undefined): PlusTraySettings {
  if (!raw) return DEFAULT_PLUS_TRAY_SETTINGS;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_PLUS_TRAY_SETTINGS;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return DEFAULT_PLUS_TRAY_SETTINGS;
  }
  const plus = (parsed as Record<string, unknown>)["plus"];
  if (typeof plus !== "object" || plus === null || Array.isArray(plus)) {
    return DEFAULT_PLUS_TRAY_SETTINGS;
  }
  const switches = plus as Record<string, unknown>;
  return {
    enabled: readBooleanSwitch(switches, PLUS_TRAY_SWITCH_ID, DEFAULT_PLUS_TRAY_SETTINGS.enabled),
    closeToTray: readBooleanSwitch(
      switches,
      PLUS_TRAY_CLOSE_TO_TRAY_SWITCH_ID,
      DEFAULT_PLUS_TRAY_SETTINGS.closeToTray,
    ),
    notifyOnComplete: readBooleanSwitch(
      switches,
      PLUS_TRAY_NOTIFY_ON_COMPLETE_SWITCH_ID,
      DEFAULT_PLUS_TRAY_SETTINGS.notifyOnComplete,
    ),
    hintShown: readBooleanSwitch(
      switches,
      PLUS_TRAY_HINT_SHOWN_SWITCH_ID,
      DEFAULT_PLUS_TRAY_SETTINGS.hintShown,
    ),
  };
}

/**
 * Returns new `settings.json` contents with one Plus switch set, preserving
 * every other key. Returns null when the existing contents cannot be parsed
 * as a JSON object, so callers never clobber a file they do not understand.
 */
export function withPlusSwitch(
  raw: string | null | undefined,
  switchId: string,
  value: boolean,
): string | null {
  let parsed: Record<string, unknown> = {};
  if (raw && raw.trim().length > 0) {
    try {
      const candidate: unknown = JSON.parse(raw);
      if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) {
        return null;
      }
      parsed = candidate as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  const existingPlus = parsed["plus"];
  const plus: Record<string, unknown> =
    typeof existingPlus === "object" && existingPlus !== null && !Array.isArray(existingPlus)
      ? { ...(existingPlus as Record<string, unknown>) }
      : {};
  plus[switchId] = value;
  return `${JSON.stringify({ ...parsed, plus }, null, 2)}\n`;
}
