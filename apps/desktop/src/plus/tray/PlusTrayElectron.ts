import * as Electron from "electron";
import { getLocale } from "gt-i18n";

import { onLocaleChange } from "../../i18n/messages.ts";
import type {
  PlusTrayController,
  PlusTrayHost,
  PlusTrayIconSpec,
  PlusTrayLike,
  PlusTrayMenuItem,
} from "./PlusTray.ts";

/**
 * Electron factories for the Plus tray controller. Kept separate so
 * PlusTray.ts stays Electron-free and unit-testable.
 */
export const plusTrayElectronHost = {
  createTray(icon: PlusTrayIconSpec): PlusTrayLike {
    let image = Electron.nativeImage.createFromPath(icon.path);
    if (image.isEmpty()) {
      throw new Error(`tray icon image is empty: ${icon.path}`);
    }
    if (icon.size !== null) {
      image = image.resize({ width: icon.size, height: icon.size });
    }
    const tray = new Electron.Tray(image);
    return {
      setToolTip: (toolTip) => tray.setToolTip(toolTip),
      setContextMenu: (menu) => tray.setContextMenu(menu as Electron.Menu),
      on: (event, listener) => {
        if (event === "click") tray.on("click", listener);
        else if (event === "double-click") tray.on("double-click", listener);
        else tray.on("balloon-click", listener);
      },
      displayBalloon: (options) => tray.displayBalloon(options),
      destroy: () => tray.destroy(),
      isDestroyed: () => tray.isDestroyed(),
    };
  },
  buildMenu(template: readonly PlusTrayMenuItem[]): Electron.Menu {
    return Electron.Menu.buildFromTemplate(
      template.map((item) => ({
        ...(item.label === undefined ? {} : { label: item.label }),
        ...(item.type === undefined ? {} : { type: item.type }),
        ...(item.checked === undefined ? {} : { checked: item.checked }),
        ...(item.enabled === undefined ? {} : { enabled: item.enabled }),
        ...(item.click === undefined
          ? {}
          : {
              click: (menuItem: Electron.MenuItem) => item.click?.({ checked: menuItem.checked }),
            }),
      })),
    );
  },
  showNotification(title: string, body: string, onClick: () => void): boolean {
    if (!Electron.Notification.isSupported()) return false;
    const notification = new Electron.Notification({ title, body });
    notification.on("click", onClick);
    notification.show();
    return true;
  },
  getLocale: (): string => {
    try {
      const locale = getLocale();
      const system = Electron.app.getPreferredSystemLanguages()[0];
      return locale === "zh" && system?.toLowerCase().startsWith("zh") ? system : locale;
    } catch {
      return Electron.app.getPreferredSystemLanguages()[0] ?? "en";
    }
  },
  onLocaleChange: (listener: () => void): (() => void) => onLocaleChange(listener),
} satisfies Pick<
  PlusTrayHost,
  "createTray" | "buildMenu" | "showNotification" | "getLocale" | "onLocaleChange"
>;

/**
 * Registers every quit signal that must destroy the tray before windows
 * close: normal quit, final teardown, and the updater's quit-and-install.
 */
export function registerPlusTrayQuitSignals(controller: PlusTrayController): void {
  const prepare = () => controller.prepareForQuit();
  Electron.app.on("before-quit", prepare);
  Electron.app.on("will-quit", prepare);
  Electron.autoUpdater.on("before-quit-for-update", prepare);
}
