# M7b 持续整理

实现 §11.1 的处理器：Consolidation、Reflection、Promotion、Demotion，按 §11.1.1 的 A–E 阶段执行。补齐 lease/fence、dead-letter、成本与预算展示。Reflection 中同一流程两次以上独立验证成功时，才提出 SkillDraft 候选，交给 M10 审核。

- 规格定位：§11.1、§11.1.1、§11.2、§6.3。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：记忆的持续整理。直接依赖：[M5 历史与异步准入](M05-evidence-ingestion.md)、[M7a 知识计划与有界模型调用](M07a-knowledge-plans.md)。
- 对应验收：A43、A44、A49，并回归 A14、A16。跨入口最终签收归 M11。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#知识库)

## 实施入口

[index.ts](../../../../../../../../plugins/notes/src/engine/index.ts) · [periodic-occurrences.ts](../../../../../../../../plugins/automations/src/engine/periodic-occurrences.ts) · [ai-transport.ts](../../../../../../../../plugins/mail/src/engine/ai-transport.ts)

## 验收

- [x] 模拟崩溃、旧租约返回、取消、缺模型和预算不足：从耐久待办接续，只接纳一次；失败进入可重试或 dead-letter，游标不静默跳过；旧 worker 不能释放新租约。
- [x] 晋升同时满足 §11.1.1 E 的全部条件；改写 L0 前 hash 已变则只追加或跳过，并写明原因；人工锁定项不被覆盖。
- [x] Wiki 与 Memory 往返、`knowledge.cite` 回执、召回回声都不增加独立根证据。

[本票验收报告](../evidences/M07b-consolidation.md)
