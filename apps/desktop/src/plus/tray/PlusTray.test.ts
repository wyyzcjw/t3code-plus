// oxlint-disable effecttsgo/node-builtin-import -- Tests write real settings/state files in a temp dir.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  buildPlusTrayMenuTemplate,
  PlusTrayController,
  resolveTrayIcon,
  shouldInterceptClose,
  type PlusTrayHost,
  type PlusTrayLike,
  type PlusTrayWindowLike,
} from "./PlusTray.ts";
import { plusTrayMessages } from "./PlusTrayMessages.ts";
import {
  DEFAULT_PLUS_TRAY_SETTINGS,
  parsePlusTraySettings,
  withPlusSwitch,
} from "./PlusTraySettings.ts";

const tempDirs: string[] = [];
const controllers: PlusTrayController[] = [];

afterEach(() => {
  for (const controller of controllers.splice(0)) controller.dispose();
  for (const dir of tempDirs.splice(0)) NodeFS.rmSync(dir, { recursive: true, force: true });
});

function makeWindow(overrides: Partial<PlusTrayWindowLike> = {}): PlusTrayWindowLike & {
  hidden: boolean;
  leaveFullScreen: () => void;
} {
  let leaveListener: (() => void) | null = null;
  const window: PlusTrayWindowLike & { hidden: boolean; leaveFullScreen: () => void } = {
    hidden: false,
    isDestroyed: () => false,
    isVisible: () => !window.hidden,
    isFocused: () => false,
    isMinimized: () => false,
    isFullScreen: () => false,
    setFullScreen: vi.fn(),
    hide: () => {
      window.hidden = true;
    },
    once: (_event: "leave-full-screen", listener: () => void) => {
      leaveListener = listener;
    },
    leaveFullScreen: () => leaveListener?.(),
    ...overrides,
  };
  return window;
}

function makeHost(overrides: Partial<PlusTrayHost> = {}): {
  host: PlusTrayHost;
  trays: Array<PlusTrayLike & { destroyed: boolean; listeners: Map<string, () => void> }>;
  notifications: Array<{ title: string; body: string }>;
  reveal: ReturnType<typeof vi.fn>;
  quit: ReturnType<typeof vi.fn>;
  dir: string;
} {
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "plus-tray-"));
  tempDirs.push(dir);
  const trays: Array<PlusTrayLike & { destroyed: boolean; listeners: Map<string, () => void> }> =
    [];
  const notifications: Array<{ title: string; body: string }> = [];
  const reveal = vi.fn();
  const quit = vi.fn();
  const host: PlusTrayHost = {
    platform: "linux",
    displayName: "T3 Code",
    settingsPath: NodePath.join(dir, "settings.json"),
    statePath: NodePath.join(dir, "plus-tray-state.json"),
    iconPaths: { png: "/icons/icon.png", ico: "/icons/icon.ico" },
    createTray: () => {
      const tray = {
        destroyed: false,
        listeners: new Map<string, () => void>(),
        setToolTip: vi.fn(),
        setContextMenu: vi.fn(),
        on: (event: string, listener: () => void) => {
          tray.listeners.set(event, listener);
        },
        displayBalloon: vi.fn(),
        destroy: () => {
          tray.destroyed = true;
        },
        isDestroyed: () => tray.destroyed,
      };
      trays.push(tray);
      return tray;
    },
    buildMenu: (template) => template,
    showNotification: (title, body) => {
      notifications.push({ title, body });
      return true;
    },
    getMainWindow: () => null,
    revealMainWindow: reveal,
    openSettings: vi.fn(),
    quit,
    getLocale: () => "zh-CN",
    ...overrides,
  };
  return { host, trays, notifications, reveal, quit, dir };
}

function install(host: PlusTrayHost): PlusTrayController {
  const controller = new PlusTrayController(host);
  controllers.push(controller);
  controller.install();
  return controller;
}

describe("parsePlusTraySettings", () => {
  it("defaults when the file is missing or malformed", () => {
    expect(parsePlusTraySettings(null)).toEqual(DEFAULT_PLUS_TRAY_SETTINGS);
    expect(parsePlusTraySettings("{nope")).toEqual(DEFAULT_PLUS_TRAY_SETTINGS);
    expect(parsePlusTraySettings(JSON.stringify({ plus: "x" }))).toEqual(
      DEFAULT_PLUS_TRAY_SETTINGS,
    );
  });

  it("reads full switch ids and ignores non-boolean values", () => {
    const settings = parsePlusTraySettings(
      JSON.stringify({
        plus: {
          "plus.workspace.tray": false,
          "plus.workspace.tray.closeToTray": "yes",
          "plus.workspace.tray.notifyOnComplete": true,
          "plus.workspace.tray.hintShown": true,
        },
      }),
    );
    expect(settings).toEqual({
      enabled: false,
      closeToTray: true,
      notifyOnComplete: true,
      hintShown: true,
    });
  });
});

describe("withPlusSwitch", () => {
  it("preserves unrelated keys and refuses unparsable files", () => {
    const next = withPlusSwitch(
      JSON.stringify({ theme: "dark", plus: { "plus.theme.chatgpt": true } }),
      "plus.workspace.tray.closeToTray",
      false,
    );
    expect(JSON.parse(next ?? "{}")).toEqual({
      theme: "dark",
      plus: { "plus.theme.chatgpt": true, "plus.workspace.tray.closeToTray": false },
    });
    expect(withPlusSwitch("{broken", "plus.workspace.tray", true)).toBeNull();
  });
});

describe("resolveTrayIcon", () => {
  it("picks platform icon and size", () => {
    const paths = { ico: "a.ico", icns: "a.icns", png: "a.png" };
    expect(resolveTrayIcon("win32", paths)).toEqual({ path: "a.ico", size: null });
    expect(resolveTrayIcon("linux", paths)).toEqual({ path: "a.png", size: 22 });
    expect(resolveTrayIcon("darwin", paths)).toEqual({ path: "a.png", size: 18 });
    expect(resolveTrayIcon("linux", {})).toBeNull();
  });
});

describe("plusTrayMessages", () => {
  it("uses Chinese for zh locales, English otherwise", () => {
    expect(plusTrayMessages("zh-Hans").quit).toBe("退出");
    for (const locale of ["zh-Hant", "zh_TW", "zh-HK", "zh-MO"]) {
      expect(plusTrayMessages(locale).openMainWindow).toBe("開啟主視窗");
      expect(plusTrayMessages(locale).taskCompleteBody(2)).toContain("個對話");
    }
    expect(plusTrayMessages("en-US").quit).toBe("Quit");
    expect(plusTrayMessages(undefined).quit).toBe("Quit");
  });
});

describe("PlusTrayController", () => {
  it("intercepts close, hides, and hints only the first time", () => {
    const { host, notifications } = makeHost();
    const controller = install(host);
    const window = makeWindow();
    const event = { preventDefault: vi.fn() };

    expect(controller.handleWindowClose(event, window)).toBe(true);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(window.hidden).toBe(true);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.title).toBe("已最小化到托盘");

    window.hidden = false;
    expect(controller.handleWindowClose({ preventDefault: vi.fn() }, window)).toBe(true);
    expect(notifications).toHaveLength(1);
  });

  it("does not intercept when disabled, closeToTray is off, or quitting", () => {
    const disabled = makeHost();
    NodeFS.writeFileSync(
      disabled.host.settingsPath,
      JSON.stringify({ plus: { "plus.workspace.tray": false } }),
    );
    const disabledController = install(disabled.host);
    expect(disabled.trays).toHaveLength(0);
    expect(disabledController.handleWindowClose({ preventDefault: vi.fn() }, makeWindow())).toBe(
      false,
    );

    const { host, trays } = makeHost();
    const controller = install(host);
    controller.setCloseToTray(false);
    expect(controller.handleWindowClose({ preventDefault: vi.fn() }, makeWindow())).toBe(false);
    // The toggle persisted into settings.json under the full switch id.
    expect(parsePlusTraySettings(NodeFS.readFileSync(host.settingsPath, "utf8")).closeToTray).toBe(
      false,
    );

    controller.setCloseToTray(true);
    controller.prepareForQuit();
    expect(trays[0]?.destroyed).toBe(true);
    expect(controller.handleWindowClose({ preventDefault: vi.fn() }, makeWindow())).toBe(false);
  });

  it("degrades to upstream close when tray creation fails, without retry", () => {
    const createTray = vi.fn(() => {
      throw new Error("no tray host");
    });
    const { host } = makeHost({ createTray });
    const controller = install(host);
    expect(createTray).toHaveBeenCalledOnce();
    expect(controller.trayAlive).toBe(false);
    expect(controller.handleWindowClose({ preventDefault: vi.fn() }, makeWindow())).toBe(false);
  });

  it("exits macOS fullscreen before hiding", () => {
    const { host } = makeHost({ platform: "darwin" });
    const controller = install(host);
    const setFullScreen = vi.fn();
    const window = makeWindow({ isFullScreen: () => true, setFullScreen });
    expect(controller.handleWindowClose({ preventDefault: vi.fn() }, window)).toBe(true);
    expect(setFullScreen).toHaveBeenCalledWith(false);
    expect(window.hidden).toBe(false);
    window.leaveFullScreen();
    expect(window.hidden).toBe(true);
  });

  it("reveals on tray click (non-mac) and quits through prepareForQuit", () => {
    const { host, trays, reveal, quit } = makeHost();
    const controller = install(host);
    trays[0]?.listeners.get("click")?.();
    expect(reveal).toHaveBeenCalledOnce();
    controller.quitFromTray();
    expect(trays[0]?.destroyed).toBe(true);
    expect(quit).toHaveBeenCalledOnce();
  });

  it("notifies on task completion only while unfocused and explicitly enabled", () => {
    const window = makeWindow();
    const defaultHost = makeHost({ getMainWindow: () => window });
    const defaultController = install(defaultHost.host);
    expect(defaultController.notifyTaskComplete(1)).toBe(false);
    expect(defaultHost.notifications).toHaveLength(0);

    const { host, notifications } = makeHost({ getMainWindow: () => window });
    NodeFS.writeFileSync(
      host.settingsPath,
      JSON.stringify({ plus: { "plus.workspace.tray.notifyOnComplete": true } }),
    );
    const controller = install(host);
    expect(controller.notifyTaskComplete(1)).toBe(true);
    expect(notifications[0]?.title).toBe("任务已完成");

    const focused = makeWindow({ isFocused: () => true });
    const focusedHost = makeHost({ getMainWindow: () => focused });
    NodeFS.writeFileSync(
      focusedHost.host.settingsPath,
      JSON.stringify({ plus: { "plus.workspace.tray.notifyOnComplete": true } }),
    );
    const focusedController = install(focusedHost.host);
    expect(focusedController.notifyTaskComplete(1)).toBe(false);
    expect(focusedHost.notifications).toHaveLength(0);
  });
});

describe("buildPlusTrayMenuTemplate", () => {
  it("builds the full menu with a checked close-to-tray item", () => {
    const handlers = {
      openMainWindow: vi.fn(),
      hideToTray: vi.fn(),
      setCloseToTray: vi.fn(),
      openSettings: vi.fn(),
      quit: vi.fn(),
    };
    const template = buildPlusTrayMenuTemplate(
      plusTrayMessages("en"),
      { closeToTray: true, displayName: "T3 Code" },
      handlers,
    );
    expect(template.map((item) => item.label)).toEqual([
      "Open Main Window",
      "Hide to Tray",
      undefined,
      "Minimize to Tray on Close",
      undefined,
      "Settings...",
      "Quit T3 Code",
    ]);
    expect(template[3]).toMatchObject({ type: "checkbox", checked: true });
    template[3]?.click?.({ checked: false });
    expect(handlers.setCloseToTray).toHaveBeenCalledWith(false);
  });

  it("shouldInterceptClose requires every condition", () => {
    const base = { settings: DEFAULT_PLUS_TRAY_SETTINGS, trayAlive: true, quitting: false };
    expect(shouldInterceptClose(base)).toBe(true);
    expect(shouldInterceptClose({ ...base, trayAlive: false })).toBe(false);
    expect(shouldInterceptClose({ ...base, quitting: true })).toBe(false);
  });
});
