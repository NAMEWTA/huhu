# 03 同候选结算

**[历史清点中](../evidences/03-acceptance.md)。** 依赖 [01](01-web.md) 的交互与预算结果、[02](02-traces.md) 的成本和实包结果。先可整理[历史与专项账](../../2026-12-13-program-system-alignment/validation.md)。签收还需 Lead 在同一候选产出的公共验证结果，无需等待批次总报告。

- [ ] 对照 `758a21e44` 全量与 `6b67391ec` 复验、`d740dfbeb` 修正和最终候选，逐例追溯四项 E2E、两项 Wiki 首次失败，63 项 E2E、9 项 Vitest 条件跳过。记录重命名、移除原因与替代断言。按最后实际清单追加新用例，禁止固定历史总数凑齐。
- [ ] 对照[旧编排](../../../archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/program.md)的组合旅程 1–9 回读 Linux 实包、Web、H5、输入、连续帧及服务端结果。依 C10 与旅程 10 在当前代码分别做独立规格、规范审查，逐项回查[六项修复](../../../archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/review-closure.md)。旧签图与新工作台验收分别登记。
- [ ] 每项附提交、构建摘要、环境、原结果、复跑原因、最终结果和未验范围。保留当版豁免，不将其外推到本批。本次按[宿主机范围](../../2026-12-13-program-system-alignment/validation.md#本批测试范围)核对，无法执行的逐项注明原因并跳过，不计通过。旅程 11 中发行渠道、标签、各平台正式附件及发布状态只在获得发行授权后核验。此票只提交验证结论。
