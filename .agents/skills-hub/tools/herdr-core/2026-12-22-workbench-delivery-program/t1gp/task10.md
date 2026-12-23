# task10.md A08 审查返修（关闭 M1/M2/M3 Major、m1 Minor 与 2 处文档旧链接）

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task10.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task10.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report10.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（当前分支 `feat/a08-ledger-undo-derived-index`，父提交 `5f67cc2cccdf5d062d653586c70d60904f616b96`）
- 接续依据 — 承接独立审查报告 `t1gm/report09.md`（0 Blocker，仅余 M1/M2/M3 Major 与 m1 Minor）。

## 目标与修复清单

请逐项阅读 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report09.md`，在 `feat/a08-ledger-undo-derived-index` 上追加干净提交完整关闭以下 5 项：

1. **M1（Major）— 连接替换、会话中止或撤权/停用插件时失效旧待删持有者**：
   - 修复 `plugins/ledger/src/ui/record-deletion.tsx`（及 `plugins/ledger/src/ui/index.tsx` 如有必要）：保持普通切页倒计时不中断，同时在工作台更换 `EngineClient`（含同库换新连接实例）、`engine` 会话中止/断开或账本插件不可用/撤权时，立即清理旧持有者的定时器、撤下旧 Toast、解除其退出参与者并结算挂起等待，确保任一时刻至多存在一个有效持有者且旧端点绝不再发起 `list`/`previewBatch`/`confirmBatch`（已在途写入按 M2 保留原键核实）。
   - 补回归单测：覆盖同库替换 `EngineClient`、会话中止/断连重连、撤权/停用后再启用、以及退出确认弹窗打开期间连接失效，断言仅有一个有效持有者且旧客户端零调用。
2. **M2（Major）— 首次查回执未确认时保留原意图与原键，阻止同笔流水换键重发**：
   - 修复 `plugins/ledger/src/ui/record-deletion.tsx`：当 `confirmBatch` 响应未知且原 `intentKey` 查询返回 `accepted`、`unknown` 或查回执失败时，**严禁在 `finally` 中清空未确认状态与原 `intentKey`**；保留原目标与原键并冻结该记录的重复新建键删除入口，提供基于同一 `intentKey` 的复核入口；明确 `failed` 时展示原失败原因，未知态绝不宣称已撤销或已完成，直至核实 `completed` 或明确 `failed` 才清理。
   - 补回归单测：覆盖 `accepted` 后复核变 `completed`、`unknown`、查回执异常及用户再次点击同一流水删除，断言绝不生成新 `intentKey` 或二次 `confirmBatch`。
3. **M3（Major）— 使用单调时钟 `performance.now()` 计算 5 秒宽限期与暂停恢复**：
   - 将 `record-deletion.tsx` 中控制到期、撤销与取消退出后剩余时间的 `Date.now()` 替换为单调时钟 `performance.now()`，防止系统时间前调缩短 5 秒撤销承诺或回拨拉长等待。
   - 补回归单测：模拟 `Date.now()` 前调/回拨 ±10 秒，验证 4 秒撤销、4999/5000 ms 边界及退出暂停恢复不受壁钟跳变影响。
4. **m1（Minor）— Toast 仅携带轻量 `noticeId`，消除 Sonner 历史强引用**：
   - 让传给 Sonner 的 `DeleteNotice` 仅接收轻量字符串 ID，从模块级活动表订阅状态，结束后立刻删除该表项，确保 Sonner 关闭后的历史不再强引用旧 `EngineClient` 或 `QueryClient`；补单测验证结束后活动表清空。
5. **文档旧路径链接更新（Lead 明确追加授权）与 E2E 断言补强**：
   - Lead 明确追加授权修改 `docs/upstream/ledger.md`（第 90 行附近）与 `THIRD_PARTY_NOTICES.md`（第 521 行附近），将 `plugins/ledger/src/domain/financial-health.ts` 更新为 `plugins/ledger/src/shared/financial-health.ts`。
   - 补强 `tests/e2e/workflows/ledger-ux10.spec.ts` 中“第 4 秒撤销”用例，追加跨越原 5 秒截止点后的写请求计数为 0 断言（E2E 仅编辑不运行）。

## 读写范围与产物

- 可写范围 — `wt-slot-2` 内的 `plugins/ledger/**`、`tests/e2e/workflows/ledger-ux10.spec.ts`，以及 Lead 本轮追加授权的 `docs/upstream/ledger.md`、`THIRD_PARTY_NOTICES.md`（仅更新 2 处路径链接）。严禁改动工作台壳层、共享 UI、锁文件或 `.agents/skills-hub/dev/changes/**`。
- 预期产物 — 在 `feat/a08-ledger-undo-derived-index` 追加干净提交（以 `5f67cc2cccdf5d062d653586c70d60904f616b96` 为父提交，`git status --short` 为空），原子发布 `t1gp/report10.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。

## 验收与验证

- 经互斥锁逐文件串行运行 `plugins/ledger/test/record-deletion.test.tsx`、`plugins/ledger/test/motion-adoption.test.tsx`、`plugins/ledger/test/entries-engine.test.ts` 及本次改动 TS/TSX 文件的定向 Oxlint。
