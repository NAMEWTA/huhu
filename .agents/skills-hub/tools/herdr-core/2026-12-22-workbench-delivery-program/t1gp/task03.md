# task03.md A02 收口：同步 vendor-replay.json 与 vendor-replay.patch.gz 使目录校验通过

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report03.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\02-desktop-minify-and-babel-scope.md`
- Lead 回告方式 — 外部 Lead；完成后写终稿回执文件并在终端输出回执绝对路径后等待下一派发
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（当前分支 `feat/a02-desktop-minify`，在 `38af2f612abfa3a6365c3cecccc7bb5e4d4d0552` 上继续）
- 接续依据 — 承接 `t1gp/report02.md`，Lead 授权同步更新重放清单与补丁包。

## 目标与输入

1. 按 `report02.md` 已验证的反向与正向重放核对方法，仅针对本次修改的 3 项（`PATCHES.md`、`app/src/components/file-tree-icon-sprite.ts`、`app/src/env.d.ts`）精确更新 `docs/upstream/ok-parity/vendor-replay.json` 与 `docs/upstream/ok-parity/vendor-replay.patch.gz`（其余条目与上游 blob SHA 保持零改动）。
2. 通过 `with-verify-slot.mjs` 串行验证：
   - `node scripts/ok-patches.mjs --check` 通过
   - `node scripts/ok-patches.mjs --check-vendor-directories` 通过
   - 核对解压并正向重放更新后的 `vendor-replay.patch.gz` 后三文件与当前工作树逐字节一致。
3. 在 `feat/a02-desktop-minify` 分支干净提交（确认 `git status --short` 为空），写入 `t1gp/report03.md`（执行结果 `done`）。

## 读写范围与产物

- 可写业务范围 — 仅限 `wt-slot-2` 内的 `docs/upstream/ok-parity/vendor-replay.json` 与 `docs/upstream/ok-parity/vendor-replay.patch.gz`。
- 禁止改动 — 不改其他代码、不改 `.agents/skills-hub/dev/changes/**`、不运行全仓构建/E2E、不派发子 Agent。

## worker 执行约定

1. 核对 `manifest.tsv` 中 `t1gp` 指向 `task03.md` 且状态为 `active`。
2. 完成后在 `feat/a02-desktop-minify` 提交干净改动，按标准回执模板原子发布 `report03.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
