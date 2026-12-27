# 05 外置 CLI/MCP 接入、`huhu-memory` 技能与独立工作台 UI

规格：[spec.md](../spec.md#场景-3外置-cli-双层检索无向量优雅降级与项目隔离) · [spec.md](../spec.md#场景-5独立长期记忆工作台-ui)
共享上下文：[plan.md](../plan.md) · **UI 实施前提**：编码 UI 前必须执行 `zh-modern-web-guidance` 并通过 `dev-prototype` 取得用户确认的长期记忆界面原型。
交付：将全新 `plugins/memory` 接入 `huhu memory` 完整外置 CLI 命令集、右轨 `packages/agent-surface` 精简工具、`skills/huhu-memory`（Orca 式 CLI 获取），并交付独立「长期记忆」工作台 UI 模块与最新上下文知识文档。
直接依赖：[02](02-memory-plugin-layered-storage-and-vectorless-search.md)–[04](04-biological-sleep-consolidation-and-wiki-synthesis.md)；C2 [T02](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/02-agent-surface-package-and-core-tools.md) 与 [T04](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/04-orca-style-cli-skills-and-remove-vault-skill-sync.md)；以及经确认的长期记忆 UI 原型。
边界：写入 `packages/agent-surface/src/tools/memory.ts`、`apps/cli/src/commands/agent/memory.ts`、`skills/huhu-memory/*`、`plugins/memory/src/ui/*`、`packages/workbench-app/` 模块登记与 `.agents/skills-hub/dev/notes/context/long-term-memory.md`（替代旧 `knowledge-memory.md`）。
当前代码指针：
- 已有：`packages/agent-surface/src/tools/memory.ts`（C2 T02 槽位）、`apps/cli/src/commands/agent/memory.ts`（C2 T05 槽位）、`packages/workbench-app/src/workbench.tsx`、`packages/contracts/src/public-host.ts`（新增 `/memory` 路由）（观察于 `ea1aabcba`，2026-12-27）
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
- [ ] 独立「长期记忆」工作台模块通过组件单测、`check-ui-authors`、`check-css-classes`、四主题×三密度视觉对照与浏览器 `/memory` 路由刷新往返测试。
- [ ] 更新项目知识文档 `.agents/skills-hub/dev/notes/context/` 与索引，移除对旧 `knowledge-memory.md` 过期实现的所有引用。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run apps/cli/test/memory-cli.test.ts`、`plugins/memory/test/memory-module.test.tsx` 及定向 Playwright E2E（由 Lead 串行执行）。
