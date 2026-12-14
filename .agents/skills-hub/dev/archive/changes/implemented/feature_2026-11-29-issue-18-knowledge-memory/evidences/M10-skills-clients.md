# M10 程序经验与接入完善验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M10-skills-clients.md)

## 实施记录

- 状态 — 实施完成，待 Lead 验收
- 分支 — `wave/knowledge`
- 候选提交 — `4d433a44`（技能审核、受管清理与工作台），`d26f951c`（增强客户端和 Agent Guide）

### 交付行为

- M7b 草案和用户从有证据经验提交的草案均进入 `SkillDrafts`。工作台按修订和完整 hash 确认批准，显示来源、许可证、格式与敏感内容检查，并可比较批准版和工作副本。停用、撤销批准及导出均使用受控能力。
- 外部调用者只看到当前授权的批准版。Git 改写工作副本保留生效内容和 hash。来源授权或修订改变会暂停相关版本，恢复来源权限后仍需重新核对并批准。遗忘移除待审文件和受管批准副本，原始资料按 M8 的作用域留在原处。
- 导出返回固定版本的单文件 Agent Skills 包。源证据必须获准导出，包含原句、内部证据引用或命中凭据检查的内容会被拒。
- 可运行的 Node 示例经实际 Huhu CLI 或真实 MCP SDK 调用同一引擎。每次模型请求之前校验 `snapshotId`、`policyEpoch`、`deletionEpoch`。失效、过期、断线和主体变化清理快照、历史工具结果、摘要。失效后到达的旧请求响应会被丢弃，已经发往模型或外部的调用和副本由持有者管理。[示例](../../../../../../../../apps/cli/examples/knowledge-context.mjs)
- Agent Guide 给出 describe、有限上下文、检索、准确读取、核对原始证据、附引用和日期及冲突的流程。Notes 不派遣 Agent。受控任务沿用 Tasks 的工具授权与 `toolsOnly`。

### 复用

- Agent Skills 的文件布局和前置元数据取固定提交 `83021e2b`，Hermes Agent 来源与审核边界取 `bc66a6e8`。复用 Huhu 的知识发布、墓碑、差异计算、Agent Guide 与 MCP SDK 传输。[固定来源台账](../../../../../../../../docs/upstream/ledger.md)

### Linux 验证

序列化命令前缀为 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm`。每次用 `exec vitest run` 运行单个文件。

| 文件 | 实际结果 |
| --- | --- |
| `plugins/notes/test/knowledge-skills.engine.test.ts` | 1 通过。批准前 MCP 不可发现，修改工作副本后批准 hash 不变。导出许可、私人原句、凭据诊断、撤权、重新授权和遗忘后的磁盘清理均有断言。 |
| `plugins/notes/test/knowledge-context-client.engine.test.ts` | 1 通过。真实 CLI 源入口与真实 SDK 连接同一 Engine，覆盖检查后重取、重连、过期边界、主体切换、断线和丢弃在途的旧响应。 |
| `plugins/notes/test/knowledge-recall.engine.test.ts -t 'offline raw recall\|a single MCP session'` | 2 通过，过滤其他 3 例。核对索引重建失效，以及工具、知识资源和 bootstrap 的可见性与共用预算。 |
| `plugins/notes/test/knowledge-maintenance.engine.test.ts` | 1 通过。核对已有 Automations 整理、原始证据和预算行为。 |
| `plugins/notes/test/knowledge-forget.engine.test.ts` | 2 通过。保留遗忘、恢复隔离与还原入口的回归。 |
| `plugins/agent-guide/test/guide.test.ts` | 10 通过。 |
| `--filter <包名> run typecheck` | `@huhu/contracts`、`@huhu/kernel`、`@huhu/plugin-notes`、`@huhu/plugin-agent-guide`、`@huhu/cli` 逐包退出 0。 |

日志位于 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M10-skills-clients/`。另通过 `node --check apps/cli/examples/knowledge-context.mjs` 和 `git diff --check`。

### 未运行与待 Lead 验收

- 新增 `tests/e2e/knowledge/skill-review.spec.ts` 的「M10 工作台审核固定技能 hash，修改工作副本与撤证有可见状态」，交 Lead 运行。
- 跨入口最终验收归 M11。沿用 `tests/e2e/knowledge/unified-recall.spec.ts` 的「M04 CLI 与真实 MCP SDK 共用记忆修订和原文证据」和 `tests/e2e/workflows/task-journey.spec.ts` 的「受控 Task 只调用授权工具，结束和撤销后旧会话失效」。
- 本轮实测客户端为 Linux Huhu CLI 与 MCP SDK。当前会话名额已满，M10 未启动实际 Codex、Claude Code 或 Pi provider。真实受控 Codex 路径可由 Lead 用 `apps/engine/test/task-mcp.live.test.ts` 复验。Windows、macOS、真实 SSH 与密钥、真实远程 HC machine、发行打包均未验证（用户自测）。

### 第六批技能审核回归

- `main@ba5104c0` 的 `e2e-6-20` 在等待「本地发布验证流程」行时超时。打开「知识库」默认进入「全部资料」，此时记忆列表尚未挂载。原用例保存经验后直接查记忆列表，少了切换视图的步骤。日志与 trace 在 `/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-6-20.log` 和 `/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/e2e-6-20/`。
- `ce15bd31` 通过「知识库视图」的「记忆」页签进入列表。保留经验选择、草案提交、证据展示、固定 hash 批准、工作副本比较、导出和撤权全部断言。
- 持共享锁执行 `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-skills.engine.test.ts`，1 例通过。验证批准版本保持固定、工作副本变化、来源撤销及遗忘。日志 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M10-skills-clients/task09-review-e2e-6-20-skills.log`。
- 交 Lead 复跑 `tests/e2e/knowledge/skill-review.spec.ts` 的「M10 工作台审核固定技能 hash，修改工作副本与撤证有可见状态」。本次为 Playwright 导航夹具修复，包源码未改动。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：技能审批与 CLI/MCP 客户端单测在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/knowledge/skill-review.spec.ts`（`c2-e2e-knowledge-4.log`）、`tests/e2e/knowledge/unified-recall.spec.ts`（`c2-e2e-knowledge-4.log`）、`tests/e2e/workflows/task-journey.spec.ts`（`c2-e2e-workflows-2.log`）与 `tests/e2e/knowledge/knowledge-combined.spec.ts`（`c12-e2e-combined.log`）均通过。真实外部 Harness 与多平台安装包为未验证（用户自测）。
