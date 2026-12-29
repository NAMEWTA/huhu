# C4 · 任务实施计划

[现有 65 项能力与渠道切换](capabilities.md)明确本票的保留行为、调用方和定向验收范围。

[简报](brief.md) · [规格](spec.md) · [设计](design.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

当前只交规划，计划内的测试与产品改动尚未执行。以下依赖按交付产物列出。界面确认只约束对应界面，独立的引擎、数据和测试准备不受其阻塞。

| 票据 | 直接依赖 | 体验范围 | 主要验收入口 |
| --- | --- | --- | --- |
| [01 任务文件、依赖与派生缓存](tasks/01-schema-v4-sqlite-store-and-legacy-deletion.md) | 无 | 行为回归 | `plugins/tasks/test/task-files.test.ts`（拟增） |
| [02 派发、追问与对账](tasks/02-four-dim-homecli-dispatch-and-unified-respond.md) | [C4.01](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/01-schema-v4-sqlite-store-and-legacy-deletion.md)、[C1.05](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md) | 行为回归 | `plugins/tasks/test/run-coordinator.test.ts`（拟增） |
| [03 双向动作与收件结清](tasks/03-omni-ingress-and-multica-inbox-engine.md) | [C4.02](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/02-four-dim-homecli-dispatch-and-unified-respond.md) | 行为回归 | `plugins/tasks/test/inbox-engine.test.ts`（拟增） |
| [04 收件台、控制台与看板](tasks/04-omni-console-ui-target-picker-and-board.md) | [C4.03](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/03-omni-ingress-and-multica-inbox-engine.md)、[C0.11](../2026-12-25-issue-2026-12-23-fixes/tasks/11-unified-secondary-nav-collapse.md) | 待确认 | `plugins/tasks/test/inbox-workbench.test.tsx`（拟增） |
| [05 插件接入、通知深链与对外工具](tasks/05-workbench-deeplink-badges-channels-and-cli-surface.md) | [C4.04](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/04-omni-console-ui-target-picker-and-board.md)、[C2.05](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/05-agent-first-cli-verbs-and-gateway-ui-refactor.md)、[C3.04](../2026-12-27-standalone-long-term-memory-plugin/tasks/04-biological-sleep-consolidation-and-wiki-synthesis.md)、[C1.07](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/07-mode-launch-and-skill-selection.md) | 待确认 | `apps/cli/test/tasks-cli.test.ts`（拟增） |

## 交接与整合

01 文件模型可独立着手，02 取 C1.05，03 提供可执行动作与通知，04 接入 C0.11 侧栏，05 接 C2.05、C3.04 与 C1.07。T01 至 T05 统一替换旧消费者，不能单独交付中断状态。核对 tasks-and-automations.md、docs/workbench.md、CLI 与技能。

[根运行关联](spec.md#一次业务运行关联一个协作主题)由 02 保留原运行和问题标识，03 合并收件，04 验运行卡和返回路径。05 取得 C1.07 的受控能力后验证人工显式选择模式与真实订阅。单人派发不需要等待协作界面。

## 规格覆盖
| 规格要求或明确产物 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| 场景 1 · 纯 Markdown 真相源、可重建 `index.sqlite`、`runtime.sqlite` 与旧代码清零 | T01 | T01 文件真相/索引删库重建/DAG/删除单测 + 全仓 grep 零残留 |
| 场景 2 · `TaskHubBridge` 双向总线（推入、反向动作回调、结案订阅）与 `triage` 隔离 | T03 + T05 | T03 总线与幂等回执单测 + T05 `mail`/`notes`/`memory` 双向联动测试 |
| 场景 3 · 四维多机派发、`bound_status` 与唯一 `tasks.respond` | T02 + T04 | T02 协调器/续跑联调单测 + T04 `TargetPicker` 组件测试 |
| 场景 4 · Turn Settlement、零 Cron Snooze、`actedAt` 结清与 `Z` 撤销 | T03 + T04 | T03 收件引擎单测 + `oxlint` 零定时检查 |
| 场景 5 · Outcome-First UI、5 列看板、角标与灵动岛深链 | T04 + T05 | T04/T05 UI 测试 + Playwright E2E + 视觉对照 |

## 验收边界

改了哪里就测哪里。实施者按票逐个文件运行 `pnpm exec vitest run <文件>`。仅在需要验证跨入口行为时，由 Lead 在当时的本机环境串行执行对应 spec 和用例。其他环境默认放行并标为未实测。无需全量测试、推送、Actions 或发版。每票在本票记录接续点，实测后才创建同名报告。共享文件顺序与直接消费者见[总计划](../2026-12-27-huhu-next-architecture-program/plan.md)。
