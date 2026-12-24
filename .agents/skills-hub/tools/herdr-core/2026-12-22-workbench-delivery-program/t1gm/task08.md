# task08.md A06 返修独立只读复审（`feat/a06-notes-inline-find`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task08.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task08.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report08.md`
- 工作目录 — `D:\Document\code\huhu`（只读复审，严禁改写任何工作树文件）

## 复审范围与核对重点

- 实施者：`t1gp`（`wt-slot-2`，分支 `feat/a06-notes-inline-find`）
- 返修差异范围：`19c186ac780898761d322068baa7f9eec00c31ad..aaecedcc5496e06d3443f347777de06e5bb4e2ab`（10 文件，+396 / -52）
- 承接首审报告 `t1gm/report07.md` 与实施返修回执 `t1gp/report08.md`（Lead 已明确追加授权 `plugins/notes/src/ui/archives/ArchivesViews.tsx` 最小接线）。
- 请逐项复核首审全部 5 项问题是否彻底关闭且无新引入问题：
  1. **B1（Blocker）**：`inline-find.ts` / `InlineFind.tsx` 仅同父且结构直接相邻文本块拼接换行、遇非文本块（含空非原子 `jsxComponent` 图片/Mermaid/`<Card />`、分隔线、表格）即断开并在替换前逐项复核边界与实际切片、非法批次整批拒写；使用真实 OK `mdManager`/schema 回归断言有效。
  2. **M1（Major）**：`plugins/notes/src/ui/archives/ArchivesViews.tsx` `BodyEditor` 将 `editor` 作为 `attachDrainer` 第二参数并沿用解绑；档案测试覆盖长组合（1000ms）0 次写、取消回基线 0 次写、确认后单次写且保留 YAML 与空行。
  3. **M2（Major）**：`InlineFind.tsx` 捕获阶段正确按原生 `dialog[open]` 模态归属让出按键（覆盖按钮/非输入/window 事件及编辑器位于对话框内），新增真实 `<Dialog>` 单测与 E2E 断言。
  4. **m1（Minor）**：`.editor-ref-menu .editor-ref-path` 局部作用域覆盖工作台、body、dialog 且不污染全局。
  5. **m2（Minor）**：`host-lifetime.test.tsx` 捕获 `mermaid.render` 第 3 参数 `container` 并在成功、拒绝、卸载后迟到完成三路径断言 `isConnected === false`。
  6. **红线与规范**：`packages/editor/src/vendor/open-knowledge/` 零变更；无越界、无兼容别名、无新增 `any` / TODO。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，逐项确认 B1/M1/M2/m1/m2 状态及是否发现新问题。
- 原子发布 `t1gm/report08.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
