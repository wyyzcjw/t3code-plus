// E2 switch parsing: settings.json `plus` record, default on, restart.
export const NO_TELEMETRY_SWITCH_ID = "plus.privacy.noTelemetry";
export const NO_TELEMETRY_DEFAULT = true;

export function parseNoTelemetry(record: unknown): boolean {
  if (typeof record !== "object" || record === null) return NO_TELEMETRY_DEFAULT;
  const value = (record as Record<string, unknown>)[NO_TELEMETRY_SWITCH_ID];
  return value === false ? false : NO_TELEMETRY_DEFAULT;
}
