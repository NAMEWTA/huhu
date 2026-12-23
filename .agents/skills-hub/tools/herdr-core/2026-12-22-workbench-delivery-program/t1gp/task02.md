# task02.md A02 续做：统一 packages/editor 的 lucide-react 至 ^1.70.0 并补齐 vendor 补丁登记

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report02.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\02-desktop-minify-and-babel-scope.md`
- Lead 回告方式 — 外部 Lead；完成后写终稿回执文件并在终端输出回执绝对路径后等待下一派发
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（当前分支 `feat/a02-desktop-minify`，在 `5fcf0c881fb9c675136b20dd8af145a67736b164` 上继续）
- 接续依据 — 承接 `t1gp/task01.md` 与 `t1gp/report01.md`（`5fcf0c881`），Lead 正式扩展本次写入范围以完成 `lucide-react` 统一。

## 目标与输入

`report01.md` 已核实 `packages/editor/src/vendor/open-knowledge/app/src/components/file-tree-icon-sprite.ts` 与 `app/src/env.d.ts` 已登记于 `PATCHES.md`，且全仓其余 13 个包均已使用 `lucide-react@^1.70.0`（离线 store 已有 `1.70.0`）。Lead 现授权完成以下精确收口：

1. 将 `packages/editor/package.json` 的 `"lucide-react": "1.24.0"` 统一为 `"lucide-react": "^1.70.0"`，并在 `scripts/ok-align-deps.mjs` 按现行约定加入 `lucide-react` 保留说明（防止脚本将其回退至 `1.24.0`）。
2. 更新 `packages/editor/src/vendor/open-knowledge/app/src/components/file-tree-icon-sprite.ts`（参照 `packages/ui/src/components/FileIcon.tsx:129`，将 `bot`/`link-2`/`lock` 的 `__iconNode` 切换为 `__iconData.node`）与 `packages/editor/src/vendor/open-knowledge/app/src/env.d.ts`（同步类型声明），并在 `packages/editor/src/vendor/open-knowledge/PATCHES.md` 补充记录本次补丁理由。
3. 使用离线安装同步 `pnpm-lock.yaml` 与当前 `wt-slot-2` 依赖链接（经互斥锁调用 `pnpm.cmd install --offline --ignore-scripts`，确认锁文件仅更新 `packages/editor` 的 `lucide-react` 到 `1.70.0`，不引入任何未授权包升级）。
4. 核对 `node scripts/ok-patches.mjs --check` 与 `node scripts/ok-patches.mjs --check-vendor-directories` 均通过（若 `vendor-replay` 检查受影响请一并核查并说明），并逐文件运行受影响的 `packages/editor/test/file-tree-feedback.test.tsx` 等定向单测（全部包在 `with-verify-slot.mjs` 内）。

## 读写范围与产物

- 可写业务范围 — 仅限 `wt-slot-2` 内的：`packages/editor/package.json`、`pnpm-lock.yaml`、`scripts/ok-align-deps.mjs`、`packages/editor/src/vendor/open-knowledge/app/src/components/file-tree-icon-sprite.ts`、`packages/editor/src/vendor/open-knowledge/app/src/env.d.ts`、`packages/editor/src/vendor/open-knowledge/PATCHES.md` 及必要测试。
- 禁止改动 — 不触碰其余 vendor 文件、不触碰 `.agents/skills-hub/dev/changes/**`、不运行全仓构建/E2E/typecheck/lint、不派发子 Agent。
- 预期产物 — 在 `feat/a02-desktop-minify` 分支追加干净提交（`git status --short` 为空），写入 `t1gp/report02.md`（执行结果 `done`）并在终端输出回执绝对路径。

## 验收与验证

- 全部命令通过 `with-verify-slot.mjs` 串行运行：
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- node scripts/ok-patches.mjs --check`
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- node scripts/ok-patches.mjs --check-vendor-directories`
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run packages/editor/test/file-tree-feedback.test.tsx`
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run apps/desktop/test/workbench-lingui-filter.test.ts`
- 运行附件 — 无。

## worker 执行约定

1. 核对 `manifest.tsv` 中 `t1gp` 指向 `task02.md` 且状态为 `active`。
2. 完成后在 `feat/a02-desktop-minify` 提交干净改动，按标准回执模板写入 `report02.md`（先写临时稿再原子发布，留空 `## Lead 验收`），并在终端输出路径后保持空闲等待。
