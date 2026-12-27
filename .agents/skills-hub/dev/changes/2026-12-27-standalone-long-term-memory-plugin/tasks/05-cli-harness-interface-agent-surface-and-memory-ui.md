# 05 外置 CLI/MCP 接入、`huhu-memory` 技能与独立工作台 UI

直接依赖为 [C3.04](../../2026-12-27-standalone-long-term-memory-plugin/tasks/04-biological-sleep-consolidation-and-wiki-synthesis.md)、[C2.05](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/05-agent-first-cli-verbs-and-gateway-ui-refactor.md)。界面对应[走查记录](../prototype-review.md)中的 C3，确认后再实现可见变化。

接 C2.05 命令路由和 C2.02/04 两个注册接口。由本票写 memory.ts 与 huhu-memory 主题，工作台模块、设置、技能与搜索回读一致。

拟新增定向入口 `pnpm exec vitest run plugins/memory/test/memory-module.test.tsx`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-3外置-cli-双层检索无向量优雅降级与项目隔离) · [spec.md](../spec.md#场景-5独立长期记忆工作台-ui)
共享上下文见[计划](../plan.md)和[走查记录](../prototype-review.md)。
交付：将全新 `plugins/memory` 接入 `huhu memory` 完整外置 CLI 命令集、右轨 `packages/agent-surface` 精简工具、`skills/huhu-memory`（Orca 式 CLI 获取），并交付独立「长期记忆」工作台 UI 模块与最新上下文知识文档。
边界：写入 `packages/agent-surface/src/tools/memory.ts`、`apps/cli/src/commands/agent/memory.ts`、`skills/huhu-memory/*`、`plugins/memory/src/ui/*`、`packages/workbench-app/` 模块登记与 `.agents/skills-hub/dev/notes/context/long-term-memory.md`（替代旧 `knowledge-memory.md`）。
当前代码指针：
- 已有 `packages/workbench-app/src/workbench.tsx` 和 `builtin-ui-registry.ts`。C2 提供注册接口，本票新增领域工具、命令文件和模块路由。
- 拟新增：`plugins/memory/src/ui/{contributions,MemoryModule,MemoryWikiView,MemoryPeopleView,MemoryFilesView,MemorySleepView}.tsx`、`plugins/memory/src/ui/memory.css`、`skills/huhu-memory/{SKILL.md,references/*.md}`

## 实施要点
- **外置 CLI 全集（`huhu memory ...`）**：
  - `search <query> [--project] [--scope] [--limit] [--since] [--json]`
  - `grep <keyword> [--project] [--since] [--json]`
  - `context [--project] [--json]`
  - `add <content> [--durability] [--expires] [--project] [--tag...] [--source] [--intent-key] [--json]`
  - `list [--limit] [--cursor] [--json]` / `export [--json]` / `delete <id>` / `forget <id> [--reason]`
  - `people list|show|set|append|delete`
  - `wiki list|read|search|compile`
  - `ingest [--session <id> | --file <path> | --stdin]`
  - `sleep status|preview|run|cancel|restore <id-or-runId>`
  - `stats [--json]`（含提取健康告警、向量覆盖率、最近睡眠报告）
- **右轨 Agent Surface + 技能指南**：在 `packages/agent-surface/src/tools/memory.ts` 接入真实 `memory_search`、`memory_grep`、`memory_context`、`memory_add`、`memory_forget`；完善 `skills/huhu-memory/SKILL.md` 及参考文档，教导所有 AI CLI Harness 遵循双层检索策略与时间锚点契约。
- **独立「长期记忆」工作台 UI**（严守 `design-system.md`：`@layer modules`、`memory-` 前缀、零颜色字面量、`@huhu/ui/controls` 具名控件、按确认原型落位）：
  - 记忆流（严格 `created_at DESC`、检索演练、提取健康告警横幅与重试、遗忘确认）；
  - 主题 Wiki 浏览与手动蒸馏；
  - 人物档案编辑器；
  - 文件层 `USER.md` / `MEMORY.md` / 每日笔记直观编辑；
  - 睡眠巩固控制台（Dry-Run 预览、运行进度、历史统计、30 天软归档单条/整批一键恢复）；
  - 长期记忆设置页（`settingsPages: ["memory"]`）：与 HomeCLI 统一的「默认 AI CLI / 模型 / 档位」选择器（缺省继承 HomeCLI 默认配置）、执行目录只读展示（`<vault>/.huhu/memory/`）、Alma 三档 Embedding 设置与睡眠策略。

## 验收
- [ ] 外部 CLI 完整走通 `huhu skills get huhu-memory` → `huhu memory add` → `search` → `grep` → `context` → `people append` → `wiki list` → `sleep preview/run/restore` → `stats`。
- [ ] MCP 右轨 `memory_*` 工具与 CLI 同名查询语义完全一致并受 `budget.ts` 截断保护。
- [ ] 独立「长期记忆」工作台模块通过组件单测、`check-ui-authors`、`check-css-classes`、本次变更涉及的主题、密度和宽窄布局对照与浏览器 `/memory` 路由刷新往返测试。
- [ ] 更新项目知识文档 `.agents/skills-hub/dev/notes/context/` 与索引，移除对旧 `knowledge-memory.md` 过期实现的所有引用。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run apps/cli/test/memory-cli.test.ts`、`plugins/memory/test/memory-module.test.tsx` 及定向 Playwright E2E（由 Lead 串行执行）。
