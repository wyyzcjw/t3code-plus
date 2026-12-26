// oxlint-disable effecttsgo/node-builtin-import -- Synchronous settings file access at the Electron adapter boundary.
// oxlint-disable effecttsgo/global-timers -- Tray callbacks are synchronous Electron event handlers (click, before-quit) that must decide before returning, outside any Effect runtime.

import * as NodeFS from "node:fs";

import { plusTrayMessages, type PlusTrayMessages } from "./PlusTrayMessages.ts";
import { parsePlusTraySettings, type PlusTraySettings } from "./PlusTraySettings.ts";

/**
 * E3 system tray (Plus), Electron-free: host injects tray/menu factories.
 *
 * Since upstream v0.1.18 the Windows/Linux tray and close-to-tray belong to
 * upstream's "Keep running in tray" (window/DesktopTray.ts). E3 never
 * intercepts the window close and only creates its own menu-bar icon on
 * macOS, where upstream has no tray, so there is never a second tray icon.
 * Task-complete notifications need no icon and work on every platform.
 */

export interface PlusTrayWindowLike {
  isDestroyed(): boolean;
  isVisible(): boolean;
  isFocused(): boolean;
  isMinimized(): boolean;
  isFullScreen(): boolean;
  setFullScreen(fullScreen: boolean): void;
  hide(): void;
  once(event: "leave-full-screen", listener: () => void): void;
}

export interface PlusTrayMenuItem {
  readonly label?: string;
  readonly type?: "normal" | "separator" | "checkbox";
  readonly checked?: boolean;
  readonly enabled?: boolean;
  readonly click?: (item: { readonly checked: boolean }) => void;
}

export interface PlusTrayLike {
  setToolTip(toolTip: string): void;
  setContextMenu(menu: unknown): void;
  on(event: "click" | "double-click" | "balloon-click", listener: () => void): void;
  displayBalloon?: (options: { readonly title: string; readonly content: string }) => void;
  destroy(): void;
  isDestroyed(): boolean;
}

export interface PlusTrayIconPaths {
  readonly ico?: string | undefined;
  readonly icns?: string | undefined;
  readonly png?: string | undefined;
}

export interface PlusTrayIconSpec {
  readonly path: string;
  /** Resize edge in px, or null to use the image as-is (Windows .ico). */
  readonly size: number | null;
}

export interface PlusTrayHost {
  readonly platform: NodeJS.Platform;
  readonly displayName: string;
  /** Server settings file holding the `plus` switch object. */
  readonly settingsPath: string;
  readonly iconPaths: PlusTrayIconPaths;
  readonly createTray: (icon: PlusTrayIconSpec) => PlusTrayLike;
  readonly buildMenu: (template: readonly PlusTrayMenuItem[]) => unknown;
  /** Returns false when OS notifications are unavailable. */
  readonly showNotification: (title: string, body: string, onClick: () => void) => boolean;
  readonly getMainWindow: () => PlusTrayWindowLike | null;
  readonly revealMainWindow: () => void;
  readonly openSettings: () => void;
  readonly quit: () => void;
  readonly getLocale: () => string;
  readonly onLocaleChange?: (listener: () => void) => () => void;
  readonly log?: (level: "info" | "warning", message: string) => void;
}

/** Upstream's DesktopTray owns the tray on Windows/Linux; E3 only adds one where upstream has none. */
export function plusTrayOwnsIcon(platform: NodeJS.Platform): boolean {
  return platform === "darwin";
}

export function resolveTrayIcon(
  platform: NodeJS.Platform,
  iconPaths: PlusTrayIconPaths,
): PlusTrayIconSpec | null {
  if (platform === "win32") {
    if (iconPaths.ico) return { path: iconPaths.ico, size: null };
    if (iconPaths.png) return { path: iconPaths.png, size: 16 };
    return null;
  }
  if (platform === "darwin") {
    if (iconPaths.png) return { path: iconPaths.png, size: 18 };
    if (iconPaths.icns) return { path: iconPaths.icns, size: 18 };
    return null;
  }
  if (iconPaths.png) return { path: iconPaths.png, size: 22 };
  return null;
}

export interface PlusTrayMenuHandlers {
  readonly openMainWindow: () => void;
  readonly hideToTray: () => void;
  readonly openSettings: () => void;
  readonly quit: () => void;
}

export function buildPlusTrayMenuTemplate(
  messages: PlusTrayMessages,
  input: { readonly displayName: string },
  handlers: PlusTrayMenuHandlers,
): readonly PlusTrayMenuItem[] {
  return [
    { label: messages.openMainWindow, click: () => handlers.openMainWindow() },
    { label: messages.hideToTray, click: () => handlers.hideToTray() },
    { type: "separator" },
    { label: messages.settings, click: () => handlers.openSettings() },
    { label: `${messages.quit} ${input.displayName}`, click: () => handlers.quit() },
  ];
}

const SETTINGS_POLL_INTERVAL_MS = 2_000;
const FULLSCREEN_EXIT_FALLBACK_MS = 1_000;

function readFileOrNull(path: string): string | null {
  try {
    return NodeFS.readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

export class PlusTrayController {
  readonly #host: PlusTrayHost;
  #settings: PlusTraySettings;
  #tray: PlusTrayLike | null = null;
  #creationFailed = false;
  #quitting = false;
  #settingsMtimeMs: number | null = null;
  #unsubscribeLocale: (() => void) | null = null;
  #disposed = false;

  constructor(host: PlusTrayHost) {
    this.#host = host;
    this.#settings = parsePlusTraySettings(readFileOrNull(host.settingsPath));
  }

  get settings(): PlusTraySettings {
    return this.#settings;
  }

  get trayAlive(): boolean {
    return this.#tray !== null && !this.#tray.isDestroyed();
  }

  get quitting(): boolean {
    return this.#quitting;
  }

  install(): void {
    if (this.#settings.enabled) this.#createTray();
    NodeFS.watchFile(
      this.#host.settingsPath,
      { interval: SETTINGS_POLL_INTERVAL_MS, persistent: false },
      () => this.#reloadSettings(),
    );
    this.#unsubscribeLocale = this.#host.onLocaleChange?.(() => this.#refreshMenu()) ?? null;
  }

  dispose(): void {
    this.#disposed = true;
    NodeFS.unwatchFile(this.#host.settingsPath);
    this.#unsubscribeLocale?.();
    this.#unsubscribeLocale = null;
    this.#destroyTray();
  }

  hideMainWindowToTray(): void {
    const window = this.#host.getMainWindow();
    if (window && !window.isDestroyed()) this.#hideWindow(window);
  }

  /**
   * Long-task completion reminder. Wired from the existing notification-badge
   * IPC (renderer reports threads with new notifications); only surfaces
   * while the main window is not focused, so it never duplicates the badge
   * the user is already looking at.
   */
  notifyTaskComplete(count: number): boolean {
    if (
      !this.#settings.enabled ||
      !this.#settings.notifyOnComplete ||
      this.#quitting ||
      count <= 0
    ) {
      return false;
    }
    const window = this.#host.getMainWindow();
    if (window && !window.isDestroyed() && window.isVisible() && window.isFocused()) {
      return false;
    }
    const messages = plusTrayMessages(this.#host.getLocale());
    return this.#announce(messages.taskCompleteTitle, messages.taskCompleteBody(count));
  }

  /** Every quit path funnels here first: drop the icon before windows close. */
  prepareForQuit(): void {
    this.#quitting = true;
    this.#destroyTray();
  }

  quitFromTray(): void {
    this.prepareForQuit();
    this.#host.quit();
  }

  #createTray(): void {
    if (this.#tray !== null || this.#creationFailed || this.#quitting || this.#disposed) return;
    if (!plusTrayOwnsIcon(this.#host.platform)) return;
    const icon = resolveTrayIcon(this.#host.platform, this.#host.iconPaths);
    if (icon === null) {
      this.#creationFailed = true;
      this.#host.log?.("warning", "plus tray: no tray icon available");
      return;
    }
    try {
      const tray = this.#host.createTray(icon);
      this.#tray = tray;
      tray.setToolTip(this.#host.displayName);
      // macOS opens the context menu on click (setContextMenu).
      tray.on("balloon-click", () => this.#host.revealMainWindow());
      this.#refreshMenu();
      this.#host.log?.("info", "plus tray: tray created");
    } catch (error) {
      this.#tray = null;
      this.#creationFailed = true;
      this.#host.log?.(
        "warning",
        `plus tray: creation failed, continuing without the menu-bar icon: ${String(error)}`,
      );
    }
  }

  #destroyTray(): void {
    const tray = this.#tray;
    this.#tray = null;
    if (tray && !tray.isDestroyed()) {
      try {
        tray.destroy();
      } catch {
        // Already gone with the OS shell; nothing to recover during quit.
      }
    }
  }

  #refreshMenu(): void {
    if (!this.trayAlive || this.#tray === null) return;
    const template = buildPlusTrayMenuTemplate(
      plusTrayMessages(this.#host.getLocale()),
      { displayName: this.#host.displayName },
      {
        openMainWindow: () => this.#host.revealMainWindow(),
        hideToTray: () => this.hideMainWindowToTray(),
        openSettings: () => this.#host.openSettings(),
        quit: () => this.quitFromTray(),
      },
    );
    try {
      this.#tray.setContextMenu(this.#host.buildMenu(template));
    } catch (error) {
      this.#host.log?.("warning", `plus tray: could not refresh menu: ${String(error)}`);
    }
  }

  #reloadSettings(): void {
    if (this.#disposed || this.#quitting) return;
    let mtimeMs: number | null = null;
    try {
      mtimeMs = NodeFS.statSync(this.#host.settingsPath).mtimeMs;
    } catch {
      mtimeMs = null;
    }
    if (mtimeMs === this.#settingsMtimeMs) return;
    this.#settingsMtimeMs = mtimeMs;
    const next = parsePlusTraySettings(readFileOrNull(this.#host.settingsPath));
    const wasEnabled = this.#settings.enabled;
    this.#settings = next;
    if (next.enabled && !wasEnabled) this.#createTray();
    if (!next.enabled && wasEnabled) this.#destroyTray();
    this.#refreshMenu();
  }

  #hideWindow(window: PlusTrayWindowLike): void {
    const doHide = () => {
      if (window.isDestroyed() || this.#quitting) return;
      window.hide();
    };
    // Hiding a fullscreen macOS window leaves a black Space behind; exit
    // fullscreen first, then hide once the transition reports back.
    if (this.#host.platform === "darwin" && window.isFullScreen()) {
      let hidden = false;
      const hideOnce = () => {
        if (hidden) return;
        hidden = true;
        doHide();
      };
      window.once("leave-full-screen", hideOnce);
      window.setFullScreen(false);
      setTimeout(hideOnce, FULLSCREEN_EXIT_FALLBACK_MS).unref?.();
      return;
    }
    doHide();
  }

  #announce(title: string, body: string): boolean {
    try {
      return this.#host.showNotification(title, body, () => this.#host.revealMainWindow());
    } catch (error) {
      this.#host.log?.("warning", `plus tray: notification failed: ${String(error)}`);
      return false;
    }
  }
}

let installedController: PlusTrayController | null = null;
let registeredMainWindow: PlusTrayWindowLike | null = null;

/**
 * DesktopWindow registers each main window here so tray actions and
 * notifications target the real main window (not a splash or pop-out).
 * Returns an unregister callback for the window's `closed` event.
 */
export function registerPlusTrayMainWindow(window: PlusTrayWindowLike): () => void {
  registeredMainWindow = window;
  return () => {
    if (registeredMainWindow === window) registeredMainWindow = null;
  };
}

export function getPlusTrayMainWindow(): PlusTrayWindowLike | null {
  if (registeredMainWindow?.isDestroyed()) registeredMainWindow = null;
  return registeredMainWindow;
}

export function installPlusTray(host: PlusTrayHost): PlusTrayController {
  installedController?.dispose();
  const controller = new PlusTrayController(host);
  installedController = controller;
  controller.install();
  return controller;
}

export function getPlusTrayController(): PlusTrayController | null {
  return installedController;
}

export function notifyPlusTrayTaskComplete(count: number): void {
  installedController?.notifyTaskComplete(count);
}

export function preparePlusTrayForQuit(): void {
  installedController?.prepareForQuit();
}
