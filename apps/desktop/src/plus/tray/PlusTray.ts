// oxlint-disable effecttsgo/global-timers -- Tray callbacks are synchronous Electron event handlers (close, click, before-quit) that must decide before returning, outside any Effect runtime.

import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import { plusTrayMessages, type PlusTrayMessages } from "./PlusTrayMessages.ts";
import {
  parsePlusTraySettings,
  withPlusSwitch,
  PLUS_TRAY_CLOSE_TO_TRAY_SWITCH_ID,
  type PlusTraySettings,
} from "./PlusTraySettings.ts";

/**
 * E3 system tray (Plus). Electron-free by design: the host injects tray/menu/
 * notification factories (see PlusTrayElectron.ts) and window/app callbacks,
 * so the lifecycle logic is unit-testable without a GUI.
 *
 * Invariants:
 * - Closing the main window hides it only while the tray is actually alive,
 *   both switches are on, and no quit is in progress. Every other close is
 *   left untouched (upstream behavior).
 * - Any quit path (tray menu, app menu, updater, before-quit) destroys the
 *   tray first and disarms close interception, so quitting can never be
 *   trapped by a hidden window.
 * - Tray creation failure degrades to plain upstream closing and is never
 *   retried within the process.
 * - The first-hide hint flag is kept in a desktop-owned state file, not in
 *   server `settings.json`, to avoid write contention with the server. A
 *   `hintShown: true` already present in settings.json is still honored.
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
  /** Desktop-owned file recording the first-hide hint. */
  readonly statePath: string;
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

export function shouldInterceptClose(input: {
  readonly settings: PlusTraySettings;
  readonly trayAlive: boolean;
  readonly quitting: boolean;
}): boolean {
  return input.settings.enabled && input.settings.closeToTray && input.trayAlive && !input.quitting;
}

export interface PlusTrayMenuHandlers {
  readonly openMainWindow: () => void;
  readonly hideToTray: () => void;
  readonly setCloseToTray: (value: boolean) => void;
  readonly openSettings: () => void;
  readonly quit: () => void;
}

export function buildPlusTrayMenuTemplate(
  messages: PlusTrayMessages,
  input: { readonly closeToTray: boolean; readonly displayName: string },
  handlers: PlusTrayMenuHandlers,
): readonly PlusTrayMenuItem[] {
  return [
    { label: messages.openMainWindow, click: () => handlers.openMainWindow() },
    { label: messages.hideToTray, click: () => handlers.hideToTray() },
    { type: "separator" },
    {
      label: messages.closeToTray,
      type: "checkbox",
      checked: input.closeToTray,
      click: (item) => handlers.setCloseToTray(item.checked),
    },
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
  #hintShown: boolean;
  #settingsMtimeMs: number | null = null;
  #unsubscribeLocale: (() => void) | null = null;
  #disposed = false;

  constructor(host: PlusTrayHost) {
    this.#host = host;
    this.#settings = parsePlusTraySettings(readFileOrNull(host.settingsPath));
    this.#hintShown = this.#settings.hintShown || this.#readHintState();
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

  /**
   * Main-window `close` handler. Returns true when the close was intercepted
   * (window hidden to tray); the caller must not close the window then.
   */
  handleWindowClose(
    event: { preventDefault(): void },
    window: PlusTrayWindowLike,
  ): boolean {
    if (
      !shouldInterceptClose({
        settings: this.#settings,
        trayAlive: this.trayAlive,
        quitting: this.#quitting,
      })
    ) {
      return false;
    }
    event.preventDefault();
    this.#hideWindow(window, { hint: true });
    return true;
  }

  hideMainWindowToTray(): void {
    const window = this.#host.getMainWindow();
    if (window && !window.isDestroyed()) this.#hideWindow(window, { hint: false });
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

  /** Every quit path funnels here first: disarm interception, drop the tray. */
  prepareForQuit(): void {
    this.#quitting = true;
    this.#destroyTray();
  }

  quitFromTray(): void {
    this.prepareForQuit();
    this.#host.quit();
  }

  setCloseToTray(value: boolean): void {
    if (this.#settings.closeToTray === value) return;
    this.#settings = { ...this.#settings, closeToTray: value };
    this.#refreshMenu();
    this.#persistCloseToTray(value);
  }

  #readHintState(): boolean {
    const raw = readFileOrNull(this.#host.statePath);
    if (!raw) return false;
    try {
      const parsed: unknown = JSON.parse(raw);
      return (
        typeof parsed === "object" &&
        parsed !== null &&
        (parsed as Record<string, unknown>)["hintShown"] === true
      );
    } catch {
      return false;
    }
  }

  #markHintShown(): void {
    this.#hintShown = true;
    try {
      NodeFS.mkdirSync(NodePath.dirname(this.#host.statePath), { recursive: true });
      NodeFS.writeFileSync(this.#host.statePath, `${JSON.stringify({ hintShown: true })}\n`);
    } catch (error) {
      this.#host.log?.("warning", `plus tray: could not persist hint state: ${String(error)}`);
    }
  }

  #createTray(): void {
    if (this.#tray !== null || this.#creationFailed || this.#quitting || this.#disposed) return;
    const icon = resolveTrayIcon(this.#host.platform, this.#host.iconPaths);
    if (icon === null) {
      this.#creationFailed = true;
      this.#host.log?.("warning", "plus tray: no tray icon available; closing stays upstream");
      return;
    }
    try {
      const tray = this.#host.createTray(icon);
      this.#tray = tray;
      tray.setToolTip(this.#host.displayName);
      // macOS opens the context menu on click; Windows/Linux reveal on click
      // and open the menu on right-click (setContextMenu handles both).
      if (this.#host.platform !== "darwin") {
        tray.on("click", () => this.#host.revealMainWindow());
        tray.on("double-click", () => this.#host.revealMainWindow());
      }
      tray.on("balloon-click", () => this.#host.revealMainWindow());
      this.#refreshMenu();
      this.#host.log?.("info", "plus tray: tray created");
    } catch (error) {
      this.#tray = null;
      this.#creationFailed = true;
      this.#host.log?.(
        "warning",
        `plus tray: creation failed, degrading to upstream close: ${String(error)}`,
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
      { closeToTray: this.#settings.closeToTray, displayName: this.#host.displayName },
      {
        openMainWindow: () => this.#host.revealMainWindow(),
        hideToTray: () => this.hideMainWindowToTray(),
        setCloseToTray: (value) => this.setCloseToTray(value),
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
    if (next.hintShown) this.#hintShown = true;
    if (next.enabled && !wasEnabled) this.#createTray();
    if (!next.enabled && wasEnabled) this.#destroyTray();
    this.#refreshMenu();
  }

  #persistCloseToTray(value: boolean): void {
    // Read-modify-write preserving unknown keys; the server may rewrite the
    // file concurrently, in which case the in-memory value still applies for
    // this session and the settings page remains the source of truth.
    try {
      const next = withPlusSwitch(
        readFileOrNull(this.#host.settingsPath),
        PLUS_TRAY_CLOSE_TO_TRAY_SWITCH_ID,
        value,
      );
      if (next === null) {
        this.#host.log?.("warning", "plus tray: settings.json unparsable; toggle kept in memory");
        return;
      }
      NodeFS.mkdirSync(NodePath.dirname(this.#host.settingsPath), { recursive: true });
      const temporaryPath = `${this.#host.settingsPath}.plus-tray.tmp`;
      NodeFS.writeFileSync(temporaryPath, next);
      NodeFS.renameSync(temporaryPath, this.#host.settingsPath);
      try {
        this.#settingsMtimeMs = NodeFS.statSync(this.#host.settingsPath).mtimeMs;
      } catch {
        this.#settingsMtimeMs = null;
      }
    } catch (error) {
      this.#host.log?.(
        "warning",
        `plus tray: could not persist closeToTray, kept in memory: ${String(error)}`,
      );
    }
  }

  #hideWindow(window: PlusTrayWindowLike, options: { readonly hint: boolean }): void {
    const doHide = () => {
      if (window.isDestroyed() || this.#quitting) return;
      window.hide();
      if (options.hint && !this.#hintShown) {
        this.#markHintShown();
        const messages = plusTrayMessages(this.#host.getLocale());
        this.#announce(messages.hiddenHintTitle, messages.hiddenHintBody);
      }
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
    const tray = this.#tray;
    if (this.#host.platform === "win32" && tray?.displayBalloon && this.trayAlive) {
      try {
        tray.displayBalloon({ title, content: body });
        return true;
      } catch {
        // Fall through to the OS notification below.
      }
    }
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
 * DesktopWindow registers each main window here so tray actions target the
 * real main window (not a splash or pop-out). Returns an unregister callback
 * for the window's `closed` event.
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

/** One-line close wiring for DesktopWindow; false leaves the close untouched. */
export function handlePlusTrayWindowClose(
  event: { preventDefault(): void },
  window: PlusTrayWindowLike,
): boolean {
  return installedController?.handleWindowClose(event, window) ?? false;
}

export function notifyPlusTrayTaskComplete(count: number): void {
  installedController?.notifyTaskComplete(count);
}

export function preparePlusTrayForQuit(): void {
  installedController?.prepareForQuit();
}
