# task01.md A02 桌面渲染器开启压缩与 Babel 编译精准过滤

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report01.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\02-desktop-minify-and-babel-scope.md`（验收报告由 Lead 独占维护，worker 禁止编辑 `evidences/`）
- Lead 回告方式 — 外部 Lead；完成后写终稿回执文件并在终端输出回执绝对路径后等待下一派发
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（当前分支 `feat/a02-desktop-minify`，基线 `05cd30b9ebdb4fd11aa644b546be158f81107c6f`）
- 接续依据 — 无（首次派发）

## 目标与输入

按 A02 原票（`02-desktop-minify-and-babel-scope.md`）、`spec.md`、`decisions.md`（D-01）、`performance-engineering.md`（第一节）与 `architecture-and-code-audit.md`（第五节第 1 条）完成低风险先行切片：

1. **开启桌面渲染器生产构建压缩**：
   - 在 `apps/desktop/electron.vite.config.ts` 的 `renderer.build` 中显式开启 `minify: true` 与 `cssMinify: true`（不改 HTML 入口文件名、CSP、preload 或单构建图；单构建图归 A14）。
2. **精准过滤 `@rolldown/plugin-babel` 的 Lingui 宏范围**：
   - 检查 `scripts/workbench-vite-options.ts` 第 19 行 `babel({ plugins: [linguiMacro], presets: [] })`，同时全仓 `git grep` 核对所有使用 `@lingui/core/macro` 或 `@lingui/react/macro` 的文件位置（确认是否仅在 `packages/editor/src/vendor/open-knowledge/`，以及 `packages/editor/src/**` 是否有其他文件使用 Lingui 宏）。
   - 为 `babel(...)` 添加精确 `include`（注意兼容 Windows 反斜杠 `\\` 与 POSIX 正斜杠 `/` 路径正则，如 `/packages[\\/]editor[\\/]src[\\/]vendor[\\/]open-knowledge[\\/]/` 及核查到的实际宏路径），并确保非命中文件不再经过 Babel 转换（零宏编译错误）。
   - 编写专门的单元/配置测试验证该 `include` 过滤器在 POSIX 和 Windows 路径下均精准匹配目标目录并排除其余工作区源码。
3. **核实并清理 `packages/editor/package.json` 的 `shadcn` 依赖与统一 `lucide-react` 版本**：
   - 仔细检查 `packages/editor/src/`、`packages/editor/src/vendor/open-knowledge/`、`scripts/ok-align-deps.mjs` 与 `scripts/ok-css-build.mjs` 是否引用 `shadcn`（如 `@import "shadcn/tailwind.css"`）或对 `lucide-react` 有硬性对齐检查。
   - 若 `shadcn` 确为无用运行时依赖（或在 `devDependencies` / 无需保留），按实证移除或归位，同步处理 `lucide-react` 版本与 `scripts/ok-align-deps.mjs`（**注意**：若修改 `packages/editor/package.json` 依赖版本会影响 `pnpm-lock.yaml`，请勿擅自运行全仓联网升级或破坏锁文件一致性；可使用 `pnpm.cmd install --lockfile-only --offline` 仅在离线 store 内已有版本间更新，或将需 Lead 在集成树同步锁文件的说明写清；绝对禁止引入任何未授权依赖升级，也不得破坏 `packages/editor` 现有测试与 OK vendor 规则）。

## 读写范围与产物

- 可读范围 — 本工作树内全部规格与源码。
- 可写业务范围 — 仅限 `wt-slot-2` 内的：`apps/desktop/electron.vite.config.ts`、`scripts/workbench-vite-options.ts`、`packages/editor/package.json`（及必要时 `scripts/ok-align-deps.mjs`、新增配置过滤单测文件；若离线锁文件确需同步则明确记录）。
- 禁止改动 —
  - 严禁修改桌面/Web HTML 入口、CSP 或运行业务逻辑；
  - 严禁修改 `packages/editor/src/vendor/open-knowledge/` 上游源码；
  - 严禁修改 `.agents/skills-hub/dev/changes/**`；
  - 严禁派发子 Agent 或调用 `hc`；
  - 严禁运行 `pnpm build`、`pnpm typecheck`、`pnpm lint`、`pnpm knip`、`pnpm e2e` 或多文件全量 `vitest`（由 Lead 串行执行）。
- 预期产物 — 在 `wt-slot-2` 的 `feat/a02-desktop-minify` 分支形成清晰、干净的提交（`git status --short` 为空），并在回执中给出最终提交 SHA、改动文件列表、实证分析（`shadcn`/`lucide-react`/`lingui` 命中范围）与定向单测结果。

## 验收与验证

- 所有单测在 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2` 执行，每次仅跑单个测试文件，使用互斥锁与 pnpm 垫片：
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <单个测试文件>`
- 验证 `packages/editor` 受影响单测（逐文件）及新增的 `workbench-vite-options` Babel `include` 过滤测试通过。
- 构建产物字节对照与 `pnpm build` + `pnpm check:ok-css` 由 Lead 在整合验收时串行执行。
- 运行附件 — 无。

## worker 执行约定

1. 先读 `topic.md` 和 `manifest.tsv`，核对自身 `HC_TERMINAL_ID=t1gp` 与当前行状态为 `active`。
2. 遵循零兼容原则与 `AGENTS.md`，写完代码与定向单测并确认全部通过后，在 `feat/a02-desktop-minify` 分支完整提交全部改动（确认 `git status --short` 干净）。
3. 按 `assets/report.md` 格式写入回执终稿至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report01.md`（先写临时稿再原子发布，留空 `## Lead 验收`），并在终端输出回执绝对路径，随后保持空闲等待 Lead 下一项派发。
