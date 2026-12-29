# C5 实施计划

[规格](spec.md) · [设计与固定来源](design.md) · [原型](prototype/index.html) · [走查与确认](prototype-review.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md)

本轮只交规划。后续从 T01 开始，T02 需要外层帧，T05 需要邀请样本，两者不互等。T03 接现有宿主，T04 与 Android 分开推进。T05 用批准样本开发，T06 真正接入宿主时再核对 T03。C1、C4 只阻塞对应控制场景。

| 票据 | 直接输入 | 对应规格与回归编号 |
| --- | --- | --- |
| [01 跨语言握手、帧、流控与样本](tasks/01-relay-e2e-crypto-frames-multiplex-and-bbr-window.md) | 无，先冻结协议与脱敏向量 | R1/R2，#1–3、7、8 |
| [02 Node 与 Workers 中继](tasks/02-stateless-relay-server-cf-and-node.md) | 01 的外层帧和恢复约定 | R2，#4、5 |
| [03 设备授权、受限入口与连接生命周期](tasks/03-device-authorization-and-remote-ingress.md) | 02、C2.01，沿用 01 样本 | R1/R3，#1–6 |
| [04 桌面常驻、配对管理与健康诊断](tasks/04-desktop-pairing-and-diagnostics.md) | 03 的配对服务与设备状态 | R1/R3，宿主操作 |
| [05 Android 工程、扫码与按库配对](tasks/05-android-pairing.md) | 01 的邀请与互通样本，批准可用固定样本 | R1/R4，手机建连 |
| [06 Android 隧道、前后台恢复与状态合并](tasks/06-android-tunnel-state.md) | 05 的绑定、02 的恢复语义，共用 01 样本 | R2/R4，#1–5、7–9 |
| [07 Android 主机与 HomeCLI 会话控制](tasks/07-android-sessions.md) | 06 的连接与账本、C1.05 的会话与受控投递、[C1.06](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/06-shared-topic-and-progress.md) 的可见进度 | R4，#6、9 |
| [08 Android 待处理、答复与交付确认](tasks/08-android-needs-me.md) | 07 的待确认模型、C4.03 的任务与动作契约 | R4，#6、9 |
| [09 局域网、Mesh 与 WebRTC 选路](tasks/09-direct-routing.md) | 03 的认证入口、06 的传输端口 | R2，#10 |

## 定向验证

沿用原风险编号。#1 中继无正文，#2 错误确认或损坏帧拒绝，#3 单设备撤销，#4 同机顶替，#5 停车恢复，#6 写入只生效一次，#7 慢下载不阻塞普通调用，#8 取消不漏窗口，#9 切机迟到隔离，#10 直连选择。按差异命中编号选票，不固定跑十条 E2E。

- TS 在仓库根逐文件执行。Android 以 `apps/android` 为工作目录，包路径规划为 `app/src/main/java/app/huhu/remote/`，单测在 `app/src/test/java/app/huhu/remote/`。Windows 用 `.\gradlew.bat :app:testDebugUnitTest --tests "*.PairingStoreTest"`，其余按票替换类名。测试前核对 JDK、SDK、依赖缓存及 Gradle 临时卷。只跑本地 JVM 定向类，不做设备、安装、打包或跨平台测试。
- UI 实施前核对各自页面和确认范围。宿主必要时由 Lead 仅在当前环境跑拟新增 `tests/e2e/workflows/remote-access.spec.ts` 中的“撤销指定设备后同库另一台仍可读”，使用脱敏模拟端。Android 不加入该 E2E。
- 改了哪里就测哪里。进度和实际结果写回原票，未实测环境按约放行。终点是本地变更与定向证据，不推送，不触发 Actions。
