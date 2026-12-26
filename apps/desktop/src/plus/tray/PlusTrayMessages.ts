// The tray can render before the app catalogs load.
export interface PlusTrayMessages {
  readonly openMainWindow: string;
  readonly hideToTray: string;
  readonly settings: string;
  readonly quit: string;
  readonly taskCompleteTitle: string;
  readonly taskCompleteBody: (count: number) => string;
}

const ENGLISH: PlusTrayMessages = {
  openMainWindow: "Open Main Window",
  hideToTray: "Hide to Tray",
  settings: "Settings...",
  quit: "Quit",
  taskCompleteTitle: "Task finished",
  taskCompleteBody: (count) =>
    count > 1 ? `${count} threads have new activity.` : "A thread has new activity.",
};

const CHINESE: PlusTrayMessages = {
  openMainWindow: "打开主窗口",
  hideToTray: "隐藏到托盘",
  settings: "设置…",
  quit: "退出",
  taskCompleteTitle: "任务已完成",
  taskCompleteBody: (count) => (count > 1 ? `${count} 个会话有新动态。` : "有会话完成了任务。"),
};

const TRADITIONAL: PlusTrayMessages = {
  openMainWindow: "開啟主視窗",
  hideToTray: "隱藏到系統匣",
  settings: "設定…",
  quit: "退出",
  taskCompleteTitle: "任務已完成",
  taskCompleteBody: (count) => (count > 1 ? `${count} 個對話有新動態。` : "有對話完成了任務。"),
};

export function plusTrayMessages(locale: string | null | undefined): PlusTrayMessages {
  const tag = locale?.toLowerCase().replaceAll("_", "-");
  if (!tag || !/^zh(?:-|$)/.test(tag)) return ENGLISH;
  return /^zh[-_](?:tw|hk|mo|hant)(?:[-_]|$)/i.test(tag) ? TRADITIONAL : CHINESE;
}
