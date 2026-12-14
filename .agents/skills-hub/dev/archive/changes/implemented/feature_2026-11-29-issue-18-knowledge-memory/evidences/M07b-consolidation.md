# M7b 持续整理验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M07b-consolidation.md)

## 实施记录

- 状态 — 实施完成，待 Lead 验收。实现提交 `13d9c1583c918f3ef36201df5449cbbcf9487430`，分支 `wave/knowledge`。
- A43、A44 — 整理沿用 Automations 的同一个计划和发生。按作用域、行修订、来源代次、治理代次与处理预算生成工作键。Notes 在调用模型前持久记录 45 秒租约，提交时核对持有者和发布代次。写入、最终用量和工作完成状态同一事务提交。暂时失败按 15 秒、30 秒退避，最多三次。预算、永久解析、无模型和取消由同一作业与发生显示。缺模型按既有计划入口返回 `blocked`。因租约过期而未收到用量回包的尝试保留预算预留。
- U02、A16 — 合并同文本、类型、作用域及有效区间的重复项，并保留来源引用。规范化 fact key 在重叠区间检出冲突。模型更正带经逐字核准的原句，原记忆在审核决定前继续有效。审核可确认替换或保留争议，人工锁定和已编辑文件受保护。
- U05、A14、A49 — Vault 原文和 Wiki 精确证据共用原件内容 hash 的根。引用回执只记录使用的记忆修订、会话摘要和日期，重复会话不计作独立使用，也不计入证据根。晋升核对 active、来源可信或已确认、根证据、30 天内两个会话和核心预算。长期未使用、失效或 superseded 的条目可降级。核心索引以文件 hash 做比较，人工改动时保留原文件，作业记录原因。
- U11 — 反思检查同一 Task 流程有至少两次证据根互异的真实成功回执，再发布待审 `SkillDrafts/<id>/SKILL.md` 和带 hash、作用域、来源及根证据的 `.huhu/knowledge/records/skills/` 记录。审核、启用及导出归 M10。
- 实施取舍 — 默认 6 条一批、每日 48,000 tokens。桌面的单次及每日用量采用模型回报和失败预留计量。M8 已收到工作日志、用量回执、核心导航、记忆修订及技能草案的路径和共享入口。 [复用台账](../../../../../../../../docs/upstream/ledger.md#18-持续整理m7b)

### 已运行

- 持 `/home/wta/projects/huhu/temp/dev/verify.lock`，逐文件执行 `volta run --node 24.22.1 pnpm exec vitest run <文件>`。`knowledge-maintenance.test.ts` 6 项通过，覆盖重开与旧 lease、dead-letter、重复和冲突、核心 hash、晋降级与双会话、Wiki 根、SkillDraft 独立成功证据。真实 Engine 配合回环假模型的 `knowledge-maintenance.engine.test.ts` 1 项通过，覆盖预算、冲突审核、取消，以及同一会话反复引用只留一份耐久回执，证据根数不变。M7a 作业 2 项、M4 统一读取 4 项通过。
- 持同一锁执行 `volta run --node 24.22.1 pnpm --filter <包名> run typecheck`。Contracts、Kernel、Notes 包均为 0 错误。日志在 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M07b-consolidation/`。

### 未运行

- Lead 运行 `tests/e2e/knowledge/memory-maintenance.spec.ts`「M7b 桌面显示整理预算和运行结果并保留人工锁定核心项」。跨入口最终签收归 M11。
- Windows/macOS、真实 SSH 主机及密钥、真实远程 HC machine、release 打包未验证（用户自测）。

### 第五批整合复查

- 状态 — 实施完成，待 Lead 复跑。测试修复提交 `7da828c6`。
- `main@7eff73d3` 的 `e2e-5-21.log` 在 `memory-maintenance.spec.ts:43` 记录 `memory.remember` 因缺少必填的 `scope` 返回 `INVALID_INPUT`。夹具现传入 `scope: {}` 表示本 Vault 默认范围，并以 `KnowledgeCapabilityInput<"memory.remember">` 约束调用。整理完成、单次及当日预算、锁定项提示、原版本及核心快照断言均保留。
- 持共享锁以 `volta run --node 24.22.1 pnpm exec vitest run <文件>` 运行真实 Engine 探针。原请求因缺少 `scope` 返回预期的 `INVALID_INPUT`。补齐后得到 `no-op`、一次模型调用与 40/4000 tokens、`locked-or-edited`，且 `knowledge.read` 和 `knowledge.context.get` 仍返回同一个锁定引用。M7b 原有引擎回归一并复跑。无产品代码改动或新增上游移植。日志在 M09a 既有附件目录的 `task07-locked-core.probe.log` 与 `task07-memory-engine.log`。
- 待 Lead 复跑 `tests/e2e/knowledge/memory-maintenance.spec.ts`「M7b 桌面显示整理预算和运行结果并保留人工锁定核心项」。本轮 worker 未运行 Electron E2E、全量验证、构建或发布打包。Windows/macOS、真实 SSH/密钥和远程 HC 未验证（用户自测）。

## 第三轮审查修复

- `cf959fa3` 将临时日额度等待记为独立状态。模型未调用且未产生费用时保留既有失败次数，按 UTC 下一日重领；整日预算本身装不下材料时仍报告配置预算失败。
- 跨日夹具先记录一次真正失败，连续三天耗尽共享额度，恢复预算后以第二次处理继续并提交。永久失败用例仍在第三次进入死信。
- 持锁 `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-maintenance.test.ts` 通过 7 例。同入口运行 `plugins/notes/test/knowledge-maintenance.engine.test.ts` 通过 1 例。引擎夹具等待 Automations 外层发生进入终态后再触发同计划。
- 日志位于 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M11-workbench-release/` 下 `maintenance-budget-{red,green,engine-rerun}.log`。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：含额度等待补丁 `cf959fa3` 的整理与维护单测在全量 Vitest（`c12-vitest.log`）通过，`tests/e2e/knowledge/memory-maintenance.spec.ts`（`c2-e2e-knowledge-3.log`）通过。真实模型整理质量为未验证（用户自测）。
