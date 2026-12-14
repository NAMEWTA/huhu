# 17 保险箱与凭据生命周期

核对解锁、锁定、切库、模块凭据读取和导出的真实成本，去除可证明多余的副本。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R3、R7；C1。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 复用现有 Secret Service 或测试凭据宿主，只使用夹具。区分进程常驻、解锁期数据与系统钥匙串；保留原算法、参数、权限与审计。 |
| 验收判据 | 锁后旧调用、跨主体重放、损坏密文和重复导出结果一致；日志、UI、备份均无新增明文。报告能够实际观测的资源释放边界。 |

现有代码与验证入口包括 [safe.ts](../../../../../../../../plugins/safe/src/engine/safe.ts)、[module-credential-host.ts](../../../../../../../../apps/engine/src/module-credential-host.ts)、[safe.engine.test.ts](../../../../../../../../plugins/safe/test/safe.engine.test.ts)、[safe-tags.spec.ts](../../../../../../../../tests/e2e/workflows/safe-tags.spec.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/17-safe.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
