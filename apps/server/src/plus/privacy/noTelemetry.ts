import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";

/**
 * T3 Code Plus E2 全链路去遥测（服务端）。
 *
 * 开关存于 server settings.json 的 `plus` 对象，键为完整开关 id；
 * 缺省开（去遥测生效），只有显式 `false` 才恢复上游遥测行为。
 * 读不到/解析失败一律按开处理（fail-closed）。需重启生效：
 * 值在进程启动时读入并缓存，运行期改设置不热切换。
 */
export const NO_TELEMETRY_SWITCH_ID = "plus.privacy.noTelemetry";
export const NO_TELEMETRY_DEFAULT = true;

/** 从已解析的 settings 对象判定开关；只有显式 false 关闭去遥测。 */
export function parseNoTelemetry(settings: unknown): boolean {
  if (typeof settings !== "object" || settings === null) return NO_TELEMETRY_DEFAULT;
  const plus = (settings as { readonly plus?: unknown }).plus;
  if (typeof plus !== "object" || plus === null) return NO_TELEMETRY_DEFAULT;
  const value = (plus as Record<string, unknown>)[NO_TELEMETRY_SWITCH_ID];
  return value === false ? false : NO_TELEMETRY_DEFAULT;
}

/** 从 settings.json 原文判定开关；空/坏 JSON 按缺省开。 */
export function parseNoTelemetryJson(raw: string): boolean {
  if (raw.trim() === "") return NO_TELEMETRY_DEFAULT;
  try {
    return parseNoTelemetry(JSON.parse(raw) as unknown);
  } catch {
    return NO_TELEMETRY_DEFAULT;
  }
}

// 同步缓存：relay 追踪的 isEnabled 是同步回调，无法等文件 IO。
// 启动路径（resolveServerConfig / AnalyticsService / Identify）读入后 prime；
// 未 prime 前按缺省开处理，与「读不到用默认值 true」一致。
let primed: boolean = NO_TELEMETRY_DEFAULT;

export function primeNoTelemetry(enabled: boolean): void {
  primed = enabled;
}

export function noTelemetryEnabledSync(): boolean {
  return primed;
}

/** 读 settings.json 并 prime 同步缓存；任何失败按缺省开。 */
export const loadNoTelemetry = (
  settingsPath: string,
): Effect.Effect<boolean, never, FileSystem.FileSystem> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const raw = yield* fileSystem
      .readFileString(settingsPath)
      .pipe(Effect.orElseSucceed(() => ""));
    const enabled = parseNoTelemetryJson(raw);
    primeNoTelemetry(enabled);
    return enabled;
  });
