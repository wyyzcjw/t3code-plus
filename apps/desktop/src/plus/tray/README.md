# E3 系统托盘（Plus）

开关（server `settings.json` 的 `plus` 对象，完整 id 为键，foundation 注册）：

| 开关                                   | 默认 | 说明                                                                                                                                                             |
| -------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plus.workspace.tray`                  | 开   | 托盘总开关；关 = 无托盘、关窗走上游行为                                                                                                                          |
| `plus.workspace.tray.closeToTray`      | 开   | 关窗隐藏到托盘；托盘菜单勾选项可切换并写回 settings.json                                                                                                         |
| `plus.workspace.tray.notifyOnComplete` | 开   | 长任务完成提醒（见下）                                                                                                                                           |
| `plus.workspace.tray.hintShown`        | 关   | 首次隐藏气泡；桌面端实际记录在自有状态文件 `plus-tray-state.json`（stateDir 下），避免与 server 并发写 settings.json；settings.json 里已有 `true` 时同样不再提示 |

行为：

- 菜单：打开主窗口 / 隐藏到托盘 / 关闭时最小化到托盘（勾选）/ 设置 / 退出；中英按当前 UI 语言自适应，语言切换时重建菜单。
- 图标用 `DesktopAssets.iconPaths` 现有 app 图标：Windows `.ico` 原样、Linux PNG 22px、macOS PNG 18px。
- 关窗拦截仅当托盘存活、两开关开、非退出中；macOS 全屏先退出全屏再隐藏。托盘单击唤回（Win/Linux），右键菜单（mac 单击即菜单）。
- 所有退出路径（托盘菜单退出、`before-quit`、`will-quit`、更新 `before-quit-for-update`）先销毁托盘并解除拦截。托盘创建失败降级为上游直接关闭，进程内不重试。
- settings.json 变更（设置页改开关）经 `fs.watchFile` 轮询感知，托盘随之创建/销毁、菜单勾选同步。
- 长任务完成提醒接现有通知角标信号：renderer 经 `desktop:set-notification-badge` 上报有新动态的会话数，`ipc/methods/notificationBadge.ts` 在计数增长时调用 `notifyPlusTrayTaskComplete`；主窗口聚焦时不重复提醒。Windows 用托盘气泡，其余平台用系统通知，点击唤回窗口。注意该信号语义是「有新动态的会话数」而非严格的任务完成事件，文案按此口径。

上游接线（最小面）：`window/DesktopWindow.ts` 关窗一行、`app/DesktopApp.ts` 启动注册、`ipc/methods/notificationBadge.ts` 计数增长一行。
