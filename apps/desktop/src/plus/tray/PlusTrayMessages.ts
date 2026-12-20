// Tray copy is intentionally not routed through the GT catalogs: Plus UI is
// Chinese/English only (see docs/plus/ARCHITECTURE.md), and the tray must be
// able to render before/without a catalog load. The active UI locale decides.

export interface PlusTrayMessages {
  readonly openMainWindow: string;
  readonly hideToTray: string;
  readonly closeToTray: string;
  readonly settings: string;
  readonly quit: string;
  readonly hiddenHintTitle: string;
  readonly hiddenHintBody: string;
  readonly taskCompleteTitle: string;
  readonly taskCompleteBody: (count: number) => string;
}

const ENGLISH: PlusTrayMessages = {
  openMainWindow: "Open Main Window",
  hideToTray: "Hide to Tray",
  closeToTray: "Minimize to Tray on Close",
  settings: "Settings...",
  quit: "Quit",
  hiddenHintTitle: "Still running in the tray",
  hiddenHintBody: "The window was minimized to the system tray. Click the tray icon to reopen it.",
  taskCompleteTitle: "Task finished",
  taskCompleteBody: (count) =>
    count > 1 ? `${count} threads have new activity.` : "A thread has new activity.",
};

const CHINESE: PlusTrayMessages = {
  openMainWindow: "打开主窗口",
  hideToTray: "隐藏到托盘",
  closeToTray: "关闭时最小化到托盘",
  settings: "设置…",
  quit: "退出",
  hiddenHintTitle: "已最小化到托盘",
  hiddenHintBody: "窗口已隐藏到系统托盘，点击托盘图标即可重新打开。",
  taskCompleteTitle: "任务已完成",
  taskCompleteBody: (count) => (count > 1 ? `${count} 个会话有新动态。` : "有会话完成了任务。"),
};

/** Chinese for any `zh*` locale (zh, zh-CN, zh-Hans, ...), English otherwise. */
export function plusTrayMessages(locale: string | null | undefined): PlusTrayMessages {
  return locale?.toLowerCase().startsWith("zh") ? CHINESE : ENGLISH;
}
