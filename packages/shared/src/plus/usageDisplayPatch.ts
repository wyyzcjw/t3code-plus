import { deepMerge } from "../Struct.ts";

export const PLUS_USAGE_DISPLAY_PREFS_KEY = "plus.usage.displayPrefs";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Only the display-preference subtree uses null to clear a field or provider.
// Arrays (orders and hidden windows) are one editable field, not index maps.
function mergeDisplayFields(current: unknown, patch: unknown): unknown {
  if (!isRecord(patch)) return patch;
  const fields = new Map(Object.entries(isRecord(current) ? current : {}));
  for (const [key, value] of Object.entries(patch)) {
    const next = mergeDisplayFields(fields.get(key), value);
    if (next === null) fields.delete(key);
    else fields.set(key, next);
  }
  return fields.size ? Object.fromEntries(fields) : null;
}

export function applyPlusSettingsPatch(
  current: Readonly<Record<string, unknown>>,
  patch: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const { [PLUS_USAGE_DISPLAY_PREFS_KEY]: display, ...other } = patch;
  const merged = deepMerge(current, other);
  if (display === undefined) return merged;
  const next = mergeDisplayFields(current[PLUS_USAGE_DISPLAY_PREFS_KEY], display);
  if (next === null) {
    const { [PLUS_USAGE_DISPLAY_PREFS_KEY]: _removed, ...rest } = merged;
    return rest;
  }
  return { ...merged, [PLUS_USAGE_DISPLAY_PREFS_KEY]: next };
}
