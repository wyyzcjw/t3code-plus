// oxlint-disable-next-line effecttsgo/node-builtin-import -- Pre-ready startup must read settings synchronously before any layer (shell env, observability, backend) captures the process env.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
// oxlint-disable-next-line effecttsgo/node-builtin-import -- See above.
import * as NodePath from "node:path";

import * as Option from "effect/Option";

import { resolveDesktopBaseDir, resolveDesktopStateDir } from "../../app/DesktopStatePaths.ts";

// E2 no-telemetry (desktop main): switch in settings.json `plus`, default
// on, restart to change. On: set telemetry env off and block domains.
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

/**
 * 与 DesktopEnvironment.serverSettingsPath 同推导，但不依赖 layer：
 * baseDir = T3CODE_HOME 或 ~/.tplus；stateDir 在 dev 且未显式 T3CODE_HOME 时
 * 为 dev/，否则 userdata/（见 DesktopStatePaths）。
 */
export function resolveServerSettingsPath(env: NodeJS.ProcessEnv, homeDirectory: string): string {
  const t3Home = Option.fromUndefinedOr(env.T3CODE_HOME);
  const baseDir = resolveDesktopBaseDir({ homeDirectory, joinPath: NodePath.join, t3Home });
  const stateDir = resolveDesktopStateDir({
    baseDir,
    isDevelopment: (env.VITE_DEV_SERVER_URL?.trim() ?? "") !== "",
    joinPath: NodePath.join,
    t3Home,
  });
  return NodePath.join(stateDir, "settings.json");
}

export function readNoTelemetrySync(
  env: NodeJS.ProcessEnv = process.env,
  homeDirectory: string = NodeOS.homedir(),
): boolean {
  try {
    return parseNoTelemetryJson(
      NodeFS.readFileSync(resolveServerSettingsPath(env, homeDirectory), "utf8"),
    );
  } catch {
    return NO_TELEMETRY_DEFAULT;
  }
}

export function applyNoTelemetryEnv(env: NodeJS.ProcessEnv, enabled: boolean): void {
  if (!enabled) return;
  env.T3CODE_TELEMETRY_ENABLED = "false";
  env.T3CODE_OTEL_SDK_DISABLED = "true";
}

export const TELEMETRY_BLOCKED_HOST_SUFFIXES = [
  "posthog.com",
  "axiom.co",
  "clerk-telemetry.com",
] as const;
export const TELEMETRY_BLOCKED_HOSTS = ["ingest.t3.codes"] as const;

export function isTelemetryBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if ((TELEMETRY_BLOCKED_HOSTS as ReadonlyArray<string>).includes(host)) return true;
  return TELEMETRY_BLOCKED_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

export function isTelemetryBlockedUrl(url: string): boolean {
  try {
    return isTelemetryBlockedHost(new URL(url).hostname);
  } catch {
    return false;
  }
}

// Electron match pattern 的 *.host 覆盖子域；裸域由回调里的 host 判定兜底。
export const TELEMETRY_BLOCKED_URL_PATTERNS = [
  "*://*.posthog.com/*",
  "*://ingest.t3.codes/*",
  "*://*.axiom.co/*",
  "*://*.clerk-telemetry.com/*",
] as const;
