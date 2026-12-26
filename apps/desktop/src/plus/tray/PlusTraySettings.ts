// Tray switches live in settings.json under `plus`, keyed by full switch id.
// Malformed input falls back to defaults so the tray can never break startup.
// Close-to-tray belongs to upstream's "Keep running in tray" since v0.1.18.

export const PLUS_TRAY_SWITCH_ID = "plus.workspace.tray";
export const PLUS_TRAY_NOTIFY_ON_COMPLETE_SWITCH_ID = "plus.workspace.tray.notifyOnComplete";

export interface PlusTraySettings {
  readonly enabled: boolean;
  readonly notifyOnComplete: boolean;
}

export const DEFAULT_PLUS_TRAY_SETTINGS: PlusTraySettings = {
  enabled: true,
  notifyOnComplete: false,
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
    notifyOnComplete: readBooleanSwitch(
      switches,
      PLUS_TRAY_NOTIFY_ON_COMPLETE_SWITCH_ID,
      DEFAULT_PLUS_TRAY_SETTINGS.notifyOnComplete,
    ),
  };
}
