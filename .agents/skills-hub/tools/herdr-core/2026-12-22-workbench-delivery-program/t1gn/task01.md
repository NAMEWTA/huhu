# task01.md A03 前置最小共享 UI 原语、清零过时 CSS 基线与迁出 git-history

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gn`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gn`，`codex-impl-1`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report01.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\03-shared-ui-primitives-and-css-baseline.md`（验收报告由 Lead 独占维护，worker 禁止编辑 `evidences/`）
- Lead 回告方式 — 外部 Lead；完成后写终稿回执文件并在终端输出回执绝对路径后等待下一派发
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（当前分支 `feat/a03-shared-ui-primitives`，基线 `05cd30b9ebdb4fd11aa644b546be158f81107c6f`）
- 接续依据 — 无（首次派发）

## 目标与输入

按 A03 原票（`03-shared-ui-primitives-and-css-baseline.md`）、`spec.md`、`decisions.md`（D-04）、`design-system-v2.md`（第五节第 4 条 M11）与 `architecture-and-code-audit.md`（第一、二节）完成全部交付：

1. **前置现代 Web 规范核查**：涉及 HTML/CSS/前端控件前，先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 执行相关 `search` 与 `retrieve`（如 modal dialog、password input / autofill、keyboard shortcuts、accessibility）。
2. **交付 5 个共享 UI 原语并从 `@huhu/ui` 公开导出**：
   - `<PasswordInput>`：密码显隐切换 + 高熵随机密码生成器（使用 `crypto.getRandomValues`），严守原生 `<input type="password">` 自动填充（`autoComplete`）、IME 组合态保护与 `<form>` 回车提交语义，不吞 `ref` / 表单属性。
   - `<ConfirmDialog>`：基于现有 `<Dialog>`，强制实现遮罩“内按外放不误关”（pointerdown 在遮罩内且 pointerup 在遮罩外不关闭，反之亦然，仅在遮罩本身按下并抬起才关）与 `Esc` 精确还焦触发者；支持确认/取消文案、危险态、加载禁用态。
   - `<ConflictResolver>`：通用字段级冲突对比原语（展示字段名、本地修改、远端/最新版本差异，支持一键复制抢救、取消离开、基于最新版本重提等清晰回调，禁止裸露 `JSON.stringify`）。
   - `<KeyValueGrid>`：清晰对齐的键值对元信息网格原语，支持长值截断/换行、单值复制或操作槽与无障碍语义（`<dl>` / `<dt>` / `<dd>` 或等价）。
   - `<ShortcutKbd>`：按平台渲染真实按键帽（macOS 显示 `⌘` / `⌥` / `⇧`，Windows/Linux 显示 `Ctrl` / `Alt` / `Shift`，绝不输出 `Mod+` 字面量；支持 `platform` 覆盖以便单测跨平台断言）。
   - 核查 `@huhu/ui`（`src/index.ts`）与 `@huhu/ui/controls`（`src/controls.ts`）导出关系，确保新原语在 `@huhu/ui` 统一清晰导出，样式遵循现有 `@layer` 与 `.hu-*` 命名规范（不与 OK `.ok-root` 冲突）。
3. **彻底迁出 `@huhu/ui/git-history` 至 `@huhu/contracts/git-history`（零兼容直替）**：
   - 将 `packages/ui/src/git-history/read.ts` 完整迁至 `packages/contracts/src/git-history/read.ts`，在 `packages/contracts/package.json` 的 `exports` 中新增 `"./git-history": "./src/git-history/read.ts"`（其唯一依赖 `zod` 已在 `@huhu/contracts` 中，无需改 `pnpm-lock.yaml`）。
   - 从 `packages/ui/package.json` 删除 `"./git-history"` 导出，并删除 `packages/ui/src/git-history/`（**严禁留兼容重导出别名**）。
   - 同批更新全仓全部调用方为 `@huhu/contracts/git-history`：
     - `packages/ui/src/components/{CommitGraph,CommitGraphTable,GitFileComparison,commit-graph-model}.ts(x)`
     - `packages/ui/test/{commit-graph-selection.test.tsx,commit-graph.test.ts}`（可将纯算法测试迁至 `packages/contracts/test/` 或更新其导入至 `@huhu/contracts/git-history`）
     - `plugins/versioning/src/engine/{descriptors,repo,sync}.ts` 及 `plugins/versioning/src/ui/sync/SyncPage.tsx`
     - `plugins/homecli/src/engine/{target-workspace-capabilities,target-workspaces,workbench-changes}.ts`
     - 全仓 `git grep` 确认 `@huhu/ui/git-history` 零残留引用。
   - 收紧根 `oxlint.json` 中 `plugins/*/src/engine/**` 与 `plugins/*/src/shared/**` 的 `no-restricted-imports`，新增 `"@huhu/ui/**"`（而不仅是 `"@huhu/ui"`），并确保 `scripts/check-lint-rules.mjs` 或对应单测包含负向用例证明引擎导入 `@huhu/ui/**`（含子路径）会被立即拦截。
4. **清理 61 条已过期 CSS 重复基线**：
   - 运行/核查 `scripts/check-css-duplicates.mjs` 与 `scripts/css-duplicates-baseline.json`，精准删除已过期（仅出现 1 次或 0 次未命中）的条目（按设计审计约 61 条），保留当前真实活重复项（留待 A16 经 AST+渲染复核收敛）。
   - 核对 `scripts/check-css-classes.mjs` 与 `scripts/check-css-duplicates.mjs` 在本工作树均通过，且 `packages/ui/src/styles/vendor-overrides.css` 与七层 `@layer` 首行声明完好无损。

## 读写范围与产物

- 可读范围 — 本工作树内全部规格与源码。
- 可写业务范围 — 仅限 `wt-slot-1` 内的：`packages/ui/**`、`packages/contracts/**`、`plugins/versioning/src/{engine/descriptors,engine/repo,engine/sync,ui/sync/SyncPage}.ts(x)`、`plugins/homecli/src/engine/{target-workspace-capabilities,target-workspaces,workbench-changes}.ts`、`scripts/check-css-classes.mjs`、`scripts/check-css-duplicates.mjs`、`scripts/css-duplicates-baseline.json`、`scripts/check-lint-rules.mjs`、`oxlint.json` 及新增单测文件。
- 禁止改动 —
  - 严禁修改 `packages/ui/src/styles/vendor-overrides.css`（Sonner 白名单）或破坏 `.ok-root` / 七层 `@layer`；
  - 严禁修改 4 套主题 token 色值（主题 token 归 A15）；
  - 严禁修改 `pnpm-lock.yaml` 或引入新依赖；
  - 严禁修改 `.agents/skills-hub/dev/changes/**`（包括 `evidences/` 与 `tasks/`）；
  - 严禁派发子 Agent 或调用 `hc`；
  - 严禁运行 `pnpm build`、`pnpm typecheck`、`pnpm lint`、`pnpm knip`、`pnpm e2e` 或多文件全量 `vitest`（这些由 Lead 串行执行）。
- 预期产物 — 在 `wt-slot-1` 的 `feat/a03-shared-ui-primitives` 分支形成清晰、干净的提交（`git status --short` 为空），并在回执中给出最终提交 SHA、改动文件列表、新增与运行的定向单测结果与脚本检查结果。

## 验收与验证

- 所有命令在 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1` 执行；调用 `pnpm` 时使用垫片 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd`，并把单测或检查命令包在互斥锁中（每次仅跑一个测试文件）：
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <单个测试文件>`
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- node scripts/check-css-duplicates.mjs`
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- node scripts/check-css-classes.mjs`
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- node scripts/check-lint-rules.mjs`
  - 针对 `oxlint` 规则，可运行单文件负向验证：`.\node_modules\.bin\oxlint.cmd -c oxlint.json <临时或测试路径>`（测后删除临时文件，保持工作树干净）。
- 逐项为 5 个新原语（`<PasswordInput>`、`<ConfirmDialog>`、`<ConflictResolver>`、`<KeyValueGrid>`、`<ShortcutKbd>`）提供独立单测并逐文件跑通，验证：显隐与高熵生成、原生自动填充与 IME、遮罩内按外放不误关与 Esc 还焦、字段对比与抢救回调、macOS `⌘` vs Win/Linux `Ctrl`（零 `Mod+`）。
- 跑通受影响的 `commit-graph` 与 `versioning` / `homecli` 现有定向单测（逐文件）。
- 确认 `git grep "@huhu/ui/git-history"` 零命中（排除 `.agents/` 历史文档）。
- 运行附件 — 无（终端/回执交付即可；如产生日志放 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/tasks/03-shared-ui-primitives-and-css-baseline/`，绝不提交进 Git）。

## worker 执行约定

1. 先读 `topic.md` 和 `manifest.tsv`，核对自身 `HC_TERMINAL_ID=t1gn` 与当前行状态为 `active`。
2. 遵循零兼容原则与 `AGENTS.md`，写完代码与定向单测并确认全部通过后，在 `feat/a03-shared-ui-primitives` 分支完整提交全部改动（确认 `git status --short` 干净）。
3. 按 `assets/report.md` 格式写入回执终稿至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report01.md`（先写临时稿再原子发布，留空 `## Lead 验收`），并在终端输出回执绝对路径，随后保持空闲等待 Lead 下一项派发。
