# task07.md 集成修正第七轮：全仓 lint 的 CSS 类名检查

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task07.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task07.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report07.md
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings（`t3/frame` @ `0559f477`，已含 0.0.3 版本号）
- 回告 — 回执发布后终端最后输出一行 `DONE t2c5 task07` 并等待
- 注意：Lead 正在同一检出上以**已构建产物**串行跑全量 E2E（`playwright test` 读取 `apps/desktop/out`），你只改源码与测试，**不要**运行 build 或删除 `out/`、`test-results/`。

## Lead 结果

全量 `pnpm test`、`pnpm typecheck`、`pnpm knip` 全部通过。`pnpm lint` 中 oxlint、规则自检、stylelint、颜色、层检查通过，`node scripts/check-css-classes.mjs` 报 27 处问题（之后的 `check-css-ownership`、`check-css-duplicates` 因 && 未执行），日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/lint.log`：

1. `packages/workbench/src/settings/appearance.css` 的 `.appearance-density*` 不符合前缀规则（工作台用 `shell-`）。按未发布不兼容原则直接改名为 `shell-appearance-density*`，同批改 `AppearancePage.tsx` 与所有测试/E2E 引用；**不要**登记到 exceptions。
2. `plugins/notes/src/ui/notes.css:1499` 的 `.tableWrapper`（编辑器 vendor 产生的类）— 按该文件现有做法改为属性选择器 `[class~="tableWrapper"]`（参见同文件 `[class~="tiptap-editor-portal-content"]`），保持特异性与 OK 守护（`:where(:not([class~="ok-root"] *))` 写法约束）一致。
3. 未定义类：`PluginCenterModule.tsx:350` 的 `shell-plugin-detail`、`AppShell.tsx:474/499` 的 `shell-drawer-item` — 确认是否为被删 CSS 的残留：若无样式需求就从 JSX 删除；若视觉需要就补定义（对照原型）。
4. `plugins/notes/src/ui/KnowledgeSearch.tsx:123/124/200/201` 使用的 `hu-data-table-skeleton` 已被票 03 从 `data.css` 删除。按票 03/D7「加载仅提示（纯文字）、无残留骨架」把知识搜索的加载态改为同一纯文字加载提示（复用 DataTable/EmptyState 现有加载呈现），删除骨架用法；同步其单测。

完成后自行用 `node scripts/check-css-classes.mjs`、`node scripts/check-css-ownership.mjs`、`node scripts/check-css-duplicates.mjs`（这三个是只读快速脚本，允许运行）确认通过，并对改动文件跑 oxfmt/oxlint、受影响单测（加锁逐个）。

## 提交与回执

中文 conventional 提交，末行 `Refs: Issue #22 集成修正`；回执 .tmp 后 ln 发布，身份字段为 task07/report07；列出需 Lead 复跑的 E2E（引用 `appearance-density` 类名或知识搜索加载的用例）。
