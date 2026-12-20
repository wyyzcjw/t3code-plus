# T3 Code Plus

私有自用构建，以 [pingdotgg/t3code](https://github.com/pingdotgg/t3code) stable 为基线，吸收
[Barometer-2002/t3code-enhancer](https://github.com/Barometer-2002/t3code-enhancer) 与
[zds-xiaoxin/stardust](https://github.com/zds-xiaoxin/stardust) 的已确认特性。不对外分发。

- 当前基线：上游 `v0.1.17`（分支 `upstream-v0.1.17` 为纯基线锚点，`main` 为 Plus 主干）
- 特性范围（用户 2026-12-20 确认）：E1–E10 + S3 + S5
- 文档：[特性注册表](docs/plus/README.md) · [架构与开关](docs/plus/ARCHITECTURE.md) · [上游同步](docs/plus/SYNC.md)

上游 README 与使用方式见 [README.md](README.md)，Plus 不改变上游默认行为：
所有增强均有 `plus.*` 开关，全部关闭（Vanilla 预设）即等同上游原版。
