/**
 * T3 Code Plus E2 开关判定（纯函数，无运行时依赖）。
 * 开关存于 server settings.json 的 `plus` 对象，键为完整开关 id；
 * 缺省开，只有显式 `false` 才恢复上游行为。需重启生效。
 */
export const NO_TELEMETRY_SWITCH_ID = "plus.privacy.noTelemetry";
export const NO_TELEMETRY_DEFAULT = true;

/** 从 settings.plus record 判定；只有显式 false 关闭去遥测。 */
export function parseNoTelemetry(record: unknown): boolean {
  if (typeof record !== "object" || record === null) return NO_TELEMETRY_DEFAULT;
  const value = (record as Record<string, unknown>)[NO_TELEMETRY_SWITCH_ID];
  return value === false ? false : NO_TELEMETRY_DEFAULT;
}
