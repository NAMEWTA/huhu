# task11.md A08 复审精准修复（关闭 M1/M2 剩余 3 项 Major 与 1 项 Minor）

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task11.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task11.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report11.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（当前分支 `feat/a08-ledger-undo-derived-index`，父提交 `f97844203234abd1faf079a2a6313a718e478127`）
- 接续依据 — 承接独立复审报告 `t1gm/report10.md`（M3/m1/文档/E2E 静态检查均已关闭，仅余 3 项 Major + 1 项 Minor）。

## 目标与修复清单

请逐项阅读 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report10.md`，在 `feat/a08-ledger-undo-derived-index` 上追加干净提交完整关闭以下 4 项：

1. **M2（Major）— 稳定主体隔离未决项 + 临时断连恢复后自动重建原键复核、退出守卫与批量拦截**：
   - 将未决删除表按**稳定主体作用域**索引（桌面：`"desktop:" + vaultId`；Web：`"browser:" + JSON.stringify([vaultId, endpoint.host.draftScopeId])`，绝不存令牌或短期会话 ID）。同库切换 Web Key B 时，B 绝不接管或查询 A 的未决键，B 可独立操作，切回 A 后仍按原键复核。
   - 使当前主体的未决状态与退出保护完全独立于单次提示/临时连接生命周期：临时断连或重连期间释放旧连接资源，但不丢失该主体的未决退出拦截；同一客户端（或同主体新连接）恢复有效授权时——即使未重新挂载 `Records`、未先点单删、或 `Records` 已卸载——立即自动重建原键复核入口与退出保护；
   - `Records.tsx` 中的单删、**批量预览与批量确认**均直接校验当前主体未决状态（不再仅依赖 `pendingDelete`），确保未确认删除期间批量入口绝不生成第二次 `confirmBatch` 或新幂等键。
   - 补回归单测：① 临时 WebSocket 断开后不重新挂载、不先点单删，切库与关窗检查均拒绝，批量预览/确认被拦截零二次写；② 同库切换不同 `draftScopeId` Web Key A → B → A，验证 B 不接管不查询 A 键且可正常操作，返回 A 仍按原键复核。
2. **M1（Major）— `resync` 时复核连接/主体/账本权限，有效则按原单调截止继续倒计时**：
   - 修复 `plugins/ledger/src/ui/deletion-connection.ts` 与 `record-deletion.tsx`：`onResync`（如知识库 `knowledge.policyChanged` 或 `notes` 的 `plugin.stateChanged` 触发服务端 resync）不得无条件静默取消账本倒计时；收到 `resync` 时主动复核当前连接、主体、账本插件 active、库可写与删除能力，确认仍有效则保持原单调时钟截止时间继续倒计时；若确实失权/停用/只读或无法确认权限，则禁止写入并给出明确取消原因。
   - 补回归单测：第 2 秒分别注入 `knowledge.policyChanged` 与 `notes` 的 `plugin.stateChanged` 触发 `resync`，有效授权时到点正常提交一次，真正撤权时零写入并给明确原因。
3. **Minor（Lead 明确追加授权 `packages/workbench/src/engine-client/client.ts`）— `EventStream.onclose` 在 `onReconnecting` 后复检 `closed` 防空重连定时器**：
   - Lead 明确追加授权修改 `packages/workbench/src/engine-client/client.ts`（第 202–213 行附近）：在 `onReconnecting` 回调通知后再次检查 `if (closed) return;`，避免调用方在 `onReconnecting` 中同步调用 `close()` 后仍排入多余的 500 ms 空重连定时器；补对应断言验证额外定时器数为 0。

## 读写范围与产物

- 可写范围 — `wt-slot-2` 内的 `plugins/ledger/src/ui/**`、`plugins/ledger/test/**`，以及 Lead 本轮追加授权的 `packages/workbench/src/engine-client/client.ts`（仅 `onclose` 复检 `closed` 最小修复）及对应单测（如有）。严禁修改 `plugins/mcp/**`、`packages/workbench/src/contributions.ts`、`packages/workbench-app/**`、锁文件或 `.agents/skills-hub/dev/changes/**`。
- 预期产物 — 在 `feat/a08-ledger-undo-derived-index` 追加干净提交（以 `f97844203234abd1faf079a2a6313a718e478127` 为父提交，`git status --short` 为空），原子发布 `t1gp/report11.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。

## 验收与验证

- 经互斥锁逐文件串行运行 `plugins/ledger/test/record-deletion.test.tsx`、`plugins/ledger/test/motion-adoption.test.tsx`、以及受 `client.ts` 影响的 `packages/workbench/test/` 对应 `engine-client` 单测（逐文件），并对本次改动 TS/TSX 文件跑定向 Oxlint。
