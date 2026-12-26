# E3 系统托盘（Plus）

自上游 v0.1.18 起，关窗留托盘（close-to-tray）与 Windows/Linux 托盘图标由上游「Keep running in tray (beta)」（`window/DesktopTray.ts`，客户端设置 `keepRunningInTray`）负责。E3 让位：不再拦截主窗口关闭，也不在 Windows/Linux 创建第二个托盘图标。

开关（server `settings.json` 的 `plus` 对象，完整 id 为键，foundation 注册）：

| 开关                                   | 默认 | 说明                                                               |
| -------------------------------------- | ---- | ------------------------------------------------------------------ |
| `plus.workspace.tray`                  | 开   | E3 总开关；关 = 无 macOS 菜单栏图标、无完成提醒                    |
| `plus.workspace.tray.notifyOnComplete` | 关   | 长任务完成提醒（见下；默认关以避免与上游按会话播报的桌面通知重复） |

已移除：`plus.workspace.tray.closeToTray`（关窗行为归上游）、首次隐藏气泡与 `plus-tray-state.json`。旧 settings.json 中残留的 `closeToTray` / `hintShown` 键被忽略。

行为：

- 图标仅 macOS（上游 macOS 无托盘）：菜单栏 PNG 18px，菜单为 打开主窗口 / 隐藏到托盘 / 设置 / 退出；按界面语言显示简中、繁中或英文，通用 zh 跟随系统中文地区，语言切换时重建菜单。全屏时先退出全屏再隐藏。
- 所有退出路径（菜单退出、`before-quit`、`will-quit`、更新 `before-quit-for-update`）先销毁图标。图标创建失败时不重试，其余功能照常。
- settings.json 变更（设置页改开关）经 `fs.watchFile` 轮询感知，图标随之创建/销毁。
- 长任务完成提醒接现有通知角标信号：renderer 经 `desktop:set-notification-badge` 上报有新动态的会话数，`ipc/methods/notificationBadge.ts` 在计数增长时调用 `notifyPlusTrayTaskComplete`；主窗口聚焦时不重复提醒。各平台均走系统通知（不依赖托盘图标），点击唤回窗口。注意该信号语义是「有新动态的会话数」而非严格的任务完成事件，文案按此口径。

上游接线（最小面，`scripts/plus-guard.ts` 锁定）：`window/DesktopWindow.ts` 注册主窗口（`registerPlusTrayMainWindow`，不碰关窗）、`app/DesktopApp.ts` 启动注册（`installPlusTray`）、`ipc/methods/notificationBadge.ts` 计数增长一行。
