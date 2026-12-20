import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";

// E2 no-telemetry (server): switch in settings.json `plus`, default on,
// only explicit false restores upstream. Read once at startup (restart).
export const NO_TELEMETRY_SWITCH_ID = "plus.privacy.noTelemetry";
export const NO_TELEMETRY_DEFAULT = true;

export function parseNoTelemetry(settings: unknown): boolean {
  if (typeof settings !== "object" || settings === null) return NO_TELEMETRY_DEFAULT;
  const plus = (settings as { readonly plus?: unknown }).plus;
  if (typeof plus !== "object" || plus === null) return NO_TELEMETRY_DEFAULT;
  const value = (plus as Record<string, unknown>)[NO_TELEMETRY_SWITCH_ID];
  return value === false ? false : NO_TELEMETRY_DEFAULT;
}

export function parseNoTelemetryJson(raw: string): boolean {
  if (raw.trim() === "") return NO_TELEMETRY_DEFAULT;
  try {
    return parseNoTelemetry(JSON.parse(raw) as unknown);
  } catch {
    return NO_TELEMETRY_DEFAULT;
  }
}

// Sync cache for relay tracing callbacks; primed at startup, default on.
let primed: boolean = NO_TELEMETRY_DEFAULT;

export function primeNoTelemetry(enabled: boolean): void {
  primed = enabled;
}

export function noTelemetryEnabledSync(): boolean {
  return primed;
}

export const loadNoTelemetry = Effect.fn("PlusPrivacy.loadNoTelemetry")(function* (
  settingsPath: string,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const raw = yield* fileSystem.readFileString(settingsPath).pipe(Effect.orElseSucceed(() => ""));
  const enabled = parseNoTelemetryJson(raw);
  primeNoTelemetry(enabled);
  return enabled;
});
