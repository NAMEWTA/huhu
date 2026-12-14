# 08 冷启动插件装配和作用域释放

按实测减少尚未使用模块的初始化，保留清单可发现、默认启用、启动恢复和选择插件后的即时操作。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R1–R3、R7；K1、D2。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 用 Engine 的 register/activate 测解析、挂接、恢复与副作用；建立必须立即运行的 handler/工作源清单。候选分离静态描述和重模块时检查动态及外部贡献。 |
| 验收判据 | 未打开插件仍有约定的目录状态，停用无资源泄漏，在途回复按原结果处理；启动更快同时首次点击、冷 CLI/MCP 调用和恢复任务不回退。 |

现有代码与验证入口包括 [boot.ts](../../../../../../../../apps/engine/src/boot.ts)、[plugin-manager.ts](../../../../../../../../packages/kernel/src/plugin-manager.ts)、[capability-catalog.test.ts](../../../../../../../../packages/kernel/test/capability-catalog.test.ts)、[engine-lifecycle.spec.ts](../../../../../../../../tests/e2e/workflows/engine-lifecycle.spec.ts)。

懒激活不得改变动效 Change 的图标展开：转场照常播放、不等待模块加载，首次反馈不超过 100ms P95（[B5](../../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b5)、[D12](../decisions.md)）。

执行结果和未验证项写入[同名验收报告](../evidences/08-plugin-lifecycle.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
