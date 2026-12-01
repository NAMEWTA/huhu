# 08 冷启动插件装配和作用域释放

按实测减少尚未使用模块的初始化，保留清单可发现、默认启用、启动恢复和选择插件后的即时操作。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R1–R3、R7；K1、D2。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 无前置票，可从固定提交和现有夹具开始 |
| 实施与取证 | 用 Engine 的 register/activate 测解析、挂接、恢复与副作用；建立必须立即运行的 handler/工作源清单。候选分离静态描述和重模块时检查动态及外部贡献。 |
| 验收判据 | 未打开插件仍有约定的目录状态，停用无资源泄漏，在途回复按原结果处理；启动更快同时首次点击、冷 CLI/MCP 调用和恢复任务不回退。 |

现有代码与验证入口包括 [boot.ts](../../../../../apps/engine/src/boot.ts)、[plugin-manager.ts](../../../../../packages/kernel/src/plugin-manager.ts)、[capability-catalog.test.ts](../../../../../packages/kernel/test/capability-catalog.test.ts)、[engine-lifecycle.spec.ts](../../../../../tests/e2e/workflows/engine-lifecycle.spec.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/08-plugin-lifecycle.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
