# 02 同一候选的速度、内存与包基线

建立可复测数据集、版本、分母和各入口的完成信号，产生 A/A 噪声和成本分解。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R1–R4、R8。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)） |
| 实施与取证 | 在阶段一提交上采集，新增 Tasks（接下来、文件夹、关系图、派发）与 16 项交互旅程，动画按设计时长完整播放。先完成空库、2k、大库三档启动；再固定冷/暖编辑、查询、转换、终端及离线包。内存分树、稳定、峰值及关闭后占用。 |
| 验收判据 | 采样必须证明原数据确实加载、最后文件可发现；运行身份、fixture 散列和错误数可重算。四种包各有 SHA、解包清单，A/B 使用同配置。 |

现有代码与验证入口包括 [perf.spec.ts](../../../../../../../../tests/e2e/perf.spec.ts)、[index.bench.ts](../../../../../../../../tests/perf/index.bench.ts)、[compare-inventory-resources.mjs](../../../../../../../../scripts/compare-inventory-resources.mjs)。

执行结果和未验证项写入[同名验收报告](../evidences/02-baselines.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
