# 18 指南、示例与外部插件的依赖闭包

减少无变化的指南重写和外部插件的重复注册，保留运行时发现的资源与用户自己的内容。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R4、R7；D2、D3。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 从 Guide 的生成、保留、恢复以及三个示例的安装/启用/关闭走通；对照 manifest、依赖、命令、assets 和动态文件查找。 |
| 验收判据 | 未变内容探查实际写次数；变更后更新正确。名称冲突、缺依赖、失败安装和再启用分别核实，打包和离线示例可用。 |

现有代码与验证入口包括 [engine](../../../../../../../../plugins/agent-guide/src/engine)、[plugins](../../../../../../../../examples/plugins)、[external.ts](../../../../../../../../packages/kernel/src/plugins/external.ts)、[guide.test.ts](../../../../../../../../plugins/agent-guide/test/guide.test.ts)、[external-plugins.test.ts](../../../../../../../../apps/engine/test/external-plugins.test.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/18-guide-external.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
