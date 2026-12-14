# 06　复制一套流程并批量整理任务

整夹复制出独立的一套未完成事项，按可见顺序串联、移动，或在已完成页多选重开。

| 实施约定 | 内容 |
| --- | --- |
| 规格 | S2 的模板/删除、S4 的批量、S7。[行为契约](../spec.md) · [产品决定](../decisions.md) |
| 直接前置 | [03](03-task-dependencies.md) |
| 复刻依据 | [固定提交与复用台账](../reuse.md) · [界面映射](../design.md) |
| 原型位置 | 分类复制、已选工具条和删除确认。[已确认的 v2 入口](../prototype/index.html) · [走查与确认范围](../prototype-review.md) |

拥有子树复制、ID 重映射、批量写入与跨边删除清理，复用 Vault OperationLog 和系统删除。业务读者只看到一致快照或明确待核实的操作。

### 可观察验收

1. 复制含已完成任务、Agent 任务、内外部边的子树。新 ID、重新打开、只保留副本内边。旧运行/权限/活动计划不复制。
2. 串联、混合选中完成/重开及移动各自演示。全选仅当前可见，成环整组拒绝。
3. 取消删除无写入。崩溃、版本变化、系统回收失败需永久确认时，按同一操作恢复。列出已移除与未处理项，恢复期间不误派。

### 接手位置与验证

[service.ts](../../../../../../../../plugins/tasks/src/engine/service.ts) · [operations.ts](../../../../../../../../packages/vault/src/operations.ts) · [system-deletion.ts](../../../../../../../../packages/vault/src/system-deletion.ts)

实施者可从 `pnpm exec vitest run packages/vault/test/operations.test.ts` 开始，按行为缺口补定向用例，一次只运行一个文件。Lead 的实际 E2E 入口为 [task-journey.spec.ts](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts)，场景「复制分类、批量串联和删除恢复」为拟增或修订的用例名。相关布局落地前核对具体原型确认范围。真实结果回填 [同名报告](../evidences/06-folders-and-batch.md)。
