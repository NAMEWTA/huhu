# task11.md A08 二轮精准修复独立终审（`feat/a08-ledger-undo-derived-index`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task11.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task11.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report11.md`
- 工作目录 — `D:\Document\code\huhu`（只读复审，严禁改写任何工作树文件）

## 复审范围与核对重点

- 实施者：`t1gp`（`wt-slot-2`，分支 `feat/a08-ledger-undo-derived-index`）
- 差异范围：`f97844203234abd1faf079a2a6313a718e478127..522de494575c4acb774849e209ed417c36e9b498`（8 文件，+535 / -91）
- 承接 `t1gm/report10.md`（M3/m1/文档/E2E 均已关闭，仅余 3 项 Major + 1 项 Minor）与 `t1gp/report11.md`（Lead 已明确追加授权 `packages/workbench/src/engine-client/client.ts` 1 行 `closed` 复检）。
- 请逐项复核：
  1. **M2（断连恢复与批量防绕过）**：未决状态按稳定主体作用域独立于单次提示存活；临时断连后切库与关窗仍拒绝、批量预览与确认均被拦截零二次写、同一客户端恢复授权后不重挂不点单删即可重建原键复核；
  2. **M2（Web Key 切换主体隔离）**：桌面 `"desktop:" + vaultId` vs Web `"browser:" + [vaultId, draftScopeId]`（无令牌/会话 ID），同库切换 A → B → A 时 B 不接管不查 A 键、B 可正常删除、切回 A 按原键复核；
  3. **M1（`resync` 权限复核）**：知识库事件触发 `resync` 时主动核对连接/主体/账本 active/可写与 3 项权限，有效则沿用原 `performance.now()` 截止时间提交一次，失权/超时则拦截未发写入并告知原因；
  4. **Minor（`EventStream.onclose`）**：`client.ts` 在 `onReconnecting` 后复检 `closed`，同步关闭时零多余重连定时器；
  5. **范围与规范**：严格限于授权 8 文件，无兼容别名、无新增 `any` / TODO。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，原子发布 `t1gm/report11.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
