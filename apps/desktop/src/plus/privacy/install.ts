import * as Electron from "electron";

import {
  applyNoTelemetryEnv,
  isTelemetryBlockedUrl,
  readNoTelemetrySync,
  TELEMETRY_BLOCKED_URL_PATTERNS,
} from "./noTelemetry.ts";

/**
 * 幂等安装：重复调用只生效一次。关时完全不注册拦截、不写 env。
 * 返回开关生效值。webRequest 只挂 defaultSession（主窗口会话）；
 * preview 等独立 partition 不在此列。须在 main 最早期调用，
 * 使 env 在 shell 发现 / observability / 后端子进程之前落位。
 */
let installed = false;
let installedEnabled = false;

export function installDesktopPlusPrivacy(): boolean {
  if (installed) return installedEnabled;
  installed = true;
  installedEnabled = readNoTelemetrySync();
  applyNoTelemetryEnv(process.env, installedEnabled);
  if (!installedEnabled) return false;
  void Electron.app.whenReady().then(() => {
    Electron.session.defaultSession.webRequest.onBeforeRequest(
      { urls: [...TELEMETRY_BLOCKED_URL_PATTERNS] },
      (details, callback) => {
        callback({ cancel: isTelemetryBlockedUrl(details.url) });
      },
    );
  });
  return true;
}
