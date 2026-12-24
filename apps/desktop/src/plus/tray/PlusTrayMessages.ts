// The tray can render before the app catalogs load.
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

const TRADITIONAL: PlusTrayMessages = {
  openMainWindow: "開啟主視窗",
  hideToTray: "隱藏到系統匣",
  closeToTray: "關閉視窗時隱藏到系統匣",
  settings: "設定…",
  quit: "退出",
  hiddenHintTitle: "已最小化到系統匣",
  hiddenHintBody: "視窗已隱藏到系統匣，點擊系統匣圖示即可重新開啟。",
  taskCompleteTitle: "任務已完成",
  taskCompleteBody: (count) => (count > 1 ? `${count} 個對話有新動態。` : "有對話完成了任務。"),
};

export function plusTrayMessages(locale: string | null | undefined): PlusTrayMessages {
  const tag = locale?.toLowerCase().replaceAll("_", "-");
  if (!tag || !/^zh(?:-|$)/.test(tag)) return ENGLISH;
  return /^zh[-_](?:tw|hk|mo|hant)(?:[-_]|$)/i.test(tag) ? TRADITIONAL : CHINESE;
}
