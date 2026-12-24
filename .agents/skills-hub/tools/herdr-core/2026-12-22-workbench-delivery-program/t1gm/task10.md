# task10.md A08 返修独立只读复审（`feat/a08-ledger-undo-derived-index`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task10.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task10.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report10.md`
- 工作目录 — `D:\Document\code\huhu`（只读复审，严禁改写任何工作树文件）

## 复审范围与核对重点

- 实施者：`t1gp`（`wt-slot-2`，分支 `feat/a08-ledger-undo-derived-index`）
- 返修差异范围：`5f67cc2cccdf5d062d653586c70d60904f616b96..f97844203234abd1faf079a2a6313a718e478127`（7 文件，+649 / -96）
- 承接首审报告 `t1gm/report09.md` 与实施返修回执 `t1gp/report10.md`（Lead 已明确追加授权更新 `docs/upstream/ledger.md:90` 与 `THIRD_PARTY_NOTICES.md:521`）。
- 请逐项复核首审全部问题是否彻底关闭且无新引入回归：
  1. **M1（Major）**：`deletion-connection.ts` 与 `record-deletion.tsx` 在普通切页保留倒计时，同时在更换 `EngineClient`、会话中止/断连、插件停用/撤权/只读、最后常驻观察者离场时立即撤下提示、释放计时器/退出参与者/临时 `EventStream` 订阅并结算等待，确保任一时刻至多一个有效持有者且旧端点不再发起调用。
  2. **M2（Major）**：`confirmBatch` 前保存原目标与 `intentKey`，首次回查返回 `accepted`/`unknown`/异常时保留未确认态与原键、冻结新建键与批量删除绕过、提供原键复核入口且切库/关窗未确认不放行，仅 `completed` 或明确 `failed`（展示原失败原因）后释放。
  3. **M3（Major）**：截止时间、撤销边界与取消退出后剩余时间全部改用单调时钟 `performance.now()`，壁钟 ±10 秒跳变不缩短或拉长 5 秒撤销承诺。
  4. **m1（Minor）**：Toast 仅携带字符串 `noticeId`，经活动表订阅并在结束时删除表项，消除 Sonner 历史对旧 `EngineClient`/`QueryClient` 强引用。
  5. **文档与 E2E**：2 处文档链接准确指向 `plugins/ledger/src/shared/financial-health.ts` 且全仓无旧路径残留；E2E 4 秒撤销用例跨原截止点写请求断言有效；无越界改动、无兼容别名、无新增 `any` / TODO。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，逐项确认 M1/M2/M3/m1 与文档/E2E 状态及是否发现新问题。
- 原子发布 `t1gm/report10.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
