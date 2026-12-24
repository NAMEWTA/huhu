# task03.md 独立 Diff 复审：A03 返修提交 49ddd7f7f（S1 与 N1）

Lead 发布，发布后保留原文件。只读复审，严禁修改任何代码或提交。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard，独立于实施者 `t1gn`）
- 当前任务 — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report03.md`
- 前序记录 — `t1gm/report01.md`（S1 Major / N1 Minor）与 `t1gn/report02.md`（`49ddd7f7f3af22f555f505014f20da2c78e89ad8`）
- 工作目录 — `D:\Document\code\huhu`（只读复审 `9c14719d1981e93cc4c66a0ae7210668e8157e3a..49ddd7f7f3af22f555f505014f20da2c78e89ad8`，对应 `feat/a03-shared-ui-primitives` 最终提交）

## 目标与输入

复审 `t1gn` 为解决 `t1gm/report01.md` S1 与 N1 提交的 `49ddd7f7f3af22f555f505014f20da2c78e89ad8`：
1. 核对 `scripts/lint-plugin-boundaries.mjs`、`oxlint.json` 与 `scripts/check-lint-rules.mjs` 是否完整封堵 `require("@huhu/ui...")`（含 CJS）与 TS `import("@huhu/ui...").X` 内联类型引用，且对 `@huhu/contracts/*` 放行，无重复报错或误伤。
2. 核对 `packages/ui/src/components/KeyValueGrid.tsx` 与 `packages/ui/test/key-value-grid.test.tsx` 是否为无操作截断长值补齐键盘 `Tab` 聚焦展开路径，且不给已有操作/非截断行增加多余 Tab 停靠点。
3. 核对是否引入任何新违规或越界改动。

## 读写范围与产物

- 可写业务范围 — 无（纯只读复审，仅写 `t1gm/report03.md`）。
- 预期产物 — 在 `report03.md` 给出明确结论（**APPROVE** 或 **REQUEST_CHANGES**）及复核证据，留空 `## Lead 验收`，在终端输出路径并保持空闲。
