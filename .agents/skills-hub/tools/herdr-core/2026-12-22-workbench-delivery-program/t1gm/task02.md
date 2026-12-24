# task02.md 独立 Diff 审查：A02（桌面压缩、Lingui 宏过滤与 editor 依赖统一）

Lead 发布，发布后保留原文件。worker 按 `dev-review` 双轴（规格轴 + 规范轴）只读核对，严禁修改任何代码或提交。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard，独立于实施者 `t1gp`）
- 当前任务 — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report02.md`
- 业务票据 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\02-desktop-minify-and-babel-scope.md`
- 实施回执 — `t1gp/report01.md`、`t1gp/report02.md`、`t1gp/report03.md`
- 工作目录 — `D:\Document\code\huhu`（只读审查 `05cd30b9ebdb4fd11aa644b546be158f81107c6f..30b6605f8e32e21945a81fddf59cc79556b1cfe7`，`feat/a02-desktop-minify`）

## 目标与输入

对 `feat/a02-desktop-minify` 的累计 3 个提交（`5fcf0c881`、`38af2f612`、`30b6605f8`，基准 `05cd30b9ebdb4fd11aa644b546be158f81107c6f`）按 `dev-review` 双轴独立只读审查：

1. **规格轴**：
   - `apps/desktop/electron.vite.config.ts` 是否仅开启 renderer `minify: true` / `cssMinify: true`，未越界修改 HTML、CSP、preload 或构建图。
   - `scripts/workbench-vite-options.ts` 的 Babel `include` 是否覆盖全仓所有真实 Lingui 宏消费者（POSIX & Windows 路径），同时排除非宏源码。
   - `packages/editor/package.json`、`pnpm-lock.yaml`、`scripts/ok-align-deps.mjs` 是否将 `shadcn@4.13.0` 归入 `devDependencies`（因 CSS 构建期需要）并将 `lucide-react` 统一至 `^1.70.0`（锁定 1.70.0），无未授权依赖升级。
   - `file-tree-icon-sprite.ts`、`env.d.ts`、`PATCHES.md`、`docs/upstream/ok-parity/vendor-replay.{json,patch.gz}` 是否仅改动授权三项且与 `1.70.0` `__iconData.node` 导出完全兼容。
2. **规范轴**：
   - 零兼容直替、无 `any`/无 `TODO`/`FIXME`、测试断言有效、无误伤其他工作区文件。

## 读写范围与产物

- 可写业务范围 — 无（纯只读审查，仅写 `t1gm/report02.md`）。
- 预期产物 — 在 `report02.md` 给出明确结论（**APPROVE** 或 **REQUEST_CHANGES**）、分轴发现与证据、未验证项。

## worker 执行约定

1. 核对 `manifest.tsv` 中 `t1gm` 指向 `task02.md` 且 `active`。
2. 严禁修改源码或提交；完成后原子发布 `t1gm/report02.md`（留空 `## Lead 验收`），在终端输出路径并保持空闲。
