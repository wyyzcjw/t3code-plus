# TPlus Code

非官方 fork（unofficial fork based on the T3 Code source code, not affiliated with or endorsed by T3 Tools, Inc.）。以 [pingdotgg/t3code](https://github.com/pingdotgg/t3code) stable 为基线，吸收
[Barometer-2002/t3code-enhancer](https://github.com/Barometer-2002/t3code-enhancer) 与
[imetn/t4code](https://github.com/imetn/t4code) 的已确认特性（明确不再纳入 stardust S 组）。

- 当前基线：上游 `v0.1.17`（分支 `upstream-v0.1.17` 为纯基线锚点，`main` 为 Plus 主干）
- 特性范围（用户确认）：E1–E10 + T1–T32（其中 T6 为开发期与 CI 同步保护）
- 文档：[特性注册表](docs/plus/README.md) · [产品规范](docs/plus/PRODUCT.md) · [设计规范](docs/plus/DESIGN.md) · [开发规范](docs/plus/DEVELOPMENT.md) · [架构与开关](docs/plus/ARCHITECTURE.md) · [上游同步](docs/plus/SYNC.md)；接手先读 [AGENTS.md](AGENTS.md) 的 Plus 增补区

## 模型选择与思考强度

Web 和桌面端点击输入框底部的模型名，即可切换提供方、查看收藏或搜索模型。选中模型后，面板保持打开。模型支持调节思考强度时，可以点击或拖动滑块选择档位。

在「设置 → TPlus Code」关闭「T4 模型选择器与思考强度滑块」即可恢复原版选择器。附件菜单、常驻权限和速度档位有各自的开关。移动端的思考深度滑块由 T31 单独控制。

## 项目与许可

项目说明见 [README.md](README.md)，许可与归属见 [NOTICE](NOTICE)。Plus 不改变上游默认行为：
所有增强均有 `plus.*` 开关，全部关闭（Vanilla 预设）即等同上游原版。
