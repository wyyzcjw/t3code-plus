import { appAtomRegistry } from "../../rpc/atomRegistry";
import { primaryServerSettingsAtom } from "../../state/server";
import { parseNoTelemetry } from "./parse";

export { NO_TELEMETRY_DEFAULT, NO_TELEMETRY_SWITCH_ID, parseNoTelemetry } from "./parse";

/**
 * 当前主环境 settings 的 E2 开关值。settings 未加载时为缺省开
 * （fail-closed）；调用方应在每次导航/重试时重新判定，
 * settings 到达且开关为关后放行。foundation 的 registry
 * （apps/web/src/plus/registry.ts）是设置页集中注册表，本模块只做门控判定。
 */
export function isNoTelemetryEnabled(): boolean {
  const settings = appAtomRegistry.get(primaryServerSettingsAtom) as {
    readonly plus?: unknown;
  };
  return parseNoTelemetry(settings.plus);
}
