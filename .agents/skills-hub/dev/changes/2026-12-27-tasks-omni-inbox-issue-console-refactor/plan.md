# `plugins/tasks` 从零彻底重构实施计划（C4）

目标：按零兼容原则彻底清除旧 `plugins/tasks` 历史包袱，重建以「纯文本 Markdown 单一真相源 + 可重建 SQLite 派生缓存」为底座、以「双向插件事务总线 `TaskHubBridge`」为中枢的全新 `plugins/tasks`（Omni-Inbox × Issue × Todo × HomeCLI 四维多机指挥台），并打通工作台角标/灵动岛深链、CLI 与 Agent Surface。
共享上下文：[需求简报](brief.md) · [架构设计](design.md) · [行为规格](spec.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md)
接续点：待用户审核规格；正式开工前按最新 `HEAD` 校准受影响消费者，T02 依赖 C1 [T05](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md) 的 `homecli.herdr`，T04 界面编码前须先通过 `dev-prototype` 确认交互原型。
交付点：合入整合分支并通过全部新引擎/UI/CLI 单测、工作台深链与视觉 E2E 终验。

| 票据 | 交付摘要 | 直接依赖与产物 |
| --- | --- | --- |
| [01 纯 Markdown 真相源、可重建 SQLite 缓存与旧包袱清零](tasks/01-schema-v4-sqlite-store-and-legacy-deletion.md) | 升级 `TaskFrontmatterSchema` 至 v4，删除旧 `KINDS["task-run"]`/14 个 `dispatch*.ts`/千行删除机/渠道硬编码；落地 `.huhu/tasks/items/<id>/{task.md,thread/*.md,inbox.json}` 纯文本真相源、可删重建的 `.huhu/cache/tasks/index.sqlite`、`runtime.sqlite`、`folders-deps`、`presets` 与 `task-service` | 无 |
| [02 HomeCLI 四维多机派发协调与统一 `tasks.respond`](tasks/02-four-dim-homecli-dispatch-and-unified-respond.md) | 对接 C1 `homecli.herdr` 落地 6 态 `RunCoordinator`（`bound_status` 防过期覆写、离线排队、`inspect` 对账，里程碑自动落盘 `thread/*.md`）与唯一 `tasks.respond`（屏蔽 `native_deferred`/`normal`/`steer` 差异） | [01](tasks/01-schema-v4-sqlite-store-and-legacy-deletion.md) 的 `task-files`/`runtime-store` + C1 [T05](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md) 的 `homecli.herdr` |
| [03 双向插件事务总线（`TaskHubBridge`）与融合 Inbox 引擎](tasks/03-omni-ingress-and-multica-inbox-engine.md) | 落地 `TaskHubBridge`（`ingest` 带交互动作按钮推入 + `registerActionHandler` 卡片反向执行并沉淀 `action_receipt.md` + `subscribe` 结案广播）、Turn Settlement 回合合并、零 Cron 查询期 Snooze、`actedAt` 结清/归档与 `automations` 提醒桥接 | [01](tasks/01-schema-v4-sqlite-store-and-legacy-deletion.md) 的 `index-cache`/`task-files` + [02](tasks/02-four-dim-homecli-dispatch-and-unified-respond.md) 的运行事件流 |
| [04 Outcome-First 指挥台 UI、可交互动作卡、四级 `TargetPicker` 与看板](tasks/04-omni-console-ui-target-picker-and-board.md) | 交付 `OmniCaptureBar`、4 入口 `TasksNav`、`InboxWorkbench`、`TaskDetailConsole`、`TimelineStream`（含渲染插件交互动作按钮）、`SmartComposer`、四级 `TargetPicker`、`SnoozePopover`、`TaskBoardView` 与 `J/K/D/H/E/U/Z` 键盘分诊 | [01](tasks/01-schema-v4-sqlite-store-and-legacy-deletion.md)–[03](tasks/03-omni-ingress-and-multica-inbox-engine.md) + 经用户确认的 Tasks 交互原型 |
| [05 宿主深链角标、首批插件双向接入与 CLI/Agent Surface](tasks/05-workbench-deeplink-badges-channels-and-cli-surface.md) | 注册 `ModuleRail.badge`、补齐顶部灵动岛 `tasks` 深链、升级 `HomeWidget`；将 `mail`/`notes`/`memory` 首批双向接入 `TaskHubBridge`；接入 C2 `packages/agent-surface`、`huhu tasks` CLI 与 `skills/huhu-tasks` | [03](tasks/03-omni-ingress-and-multica-inbox-engine.md)、[04](tasks/04-omni-console-ui-target-picker-and-board.md) + C2 [T02/T04](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/plan.md) |

## 规格覆盖

| 规格要求或明确产物 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| 场景 1 · 纯 Markdown 真相源、可重建 `index.sqlite`、`runtime.sqlite` 与旧代码清零 | T01 | T01 文件真相/索引删库重建/DAG/删除单测 + 全仓 grep 零残留 |
| 场景 2 · `TaskHubBridge` 双向总线（推入、反向动作回调、结案订阅）与 `triage` 隔离 | T03 + T05 | T03 总线与幂等回执单测 + T05 `mail`/`notes`/`memory` 双向联动测试 |
| 场景 3 · 四维多机派发、`bound_status` 与唯一 `tasks.respond` | T02 + T04 | T02 协调器/续跑联调单测 + T04 `TargetPicker` 组件测试 |
| 场景 4 · Turn Settlement、零 Cron Snooze、`actedAt` 结清与 `Z` 撤销 | T03 + T04 | T03 收件引擎单测 + `oxlint` 零定时检查 |
| 场景 5 · Outcome-First UI、5 列看板、角标与灵动岛深链 | T04 + T05 | T04/T05 UI 测试 + Playwright E2E + 视觉对照 |

## 完成边界

- **跨仓替换说明**：T01 一次性替换 `TaskFrontmatterSchema` 并清除旧 63 项能力，在整合分支内随 T02–T05 完成全部消费者（`automations`、`homecli`、`workbench-app`、`agent-surface`、`cli`）切换后统一验收。
- 最终验收：由 Lead 串行执行 `pnpm typecheck`、`pnpm lint`（含 `lint-scheduling`、`check-ui-authors`、`check-plugin-manifests`）、`pnpm knip`、`pnpm build`、四主题×三密度视觉对照与定向 Playwright E2E；同步更新 `.agents/skills-hub/dev/notes/context/tasks-and-automations.md` 与 `docs/workbench.md`。
