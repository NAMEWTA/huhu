# M5 历史与异步准入验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M05-evidence-ingestion.md)

## 实施记录

- 状态 — 实施完成，待 Lead 验收。
- 代码 — `67626a1ff4d3f5461de375297ad0de05a61a6def`（`wave/knowledge`）。`native-history.ts`、`native-history-fixture.ts` 及包入口的两行导出采用 #19 05 提交 `7c549d92`。两个新文件的 Git blob 分别为 `2b6d31af9bb286aaf0686d1e5166410a8667e06a` 与 `dc9eccb6ed9a8201f94b6fc243b71de0ccf0e05d`，与供方一致。
- A19、A20、K22 — 原生来源按 Vault、Core、machine、provider、profile 和原生 session 隔离。无模型的发现、跨来源与会话内分页搜索、事件锚点读取和浏览复用共享端口。断点持久化来源代次、文件身份、字节位置、事件、解析器修订与稳定排序键。授权或来源修订变化使既有游标失效。
- A11、A13–A15、A27、A63 — 授权读取、留存、提取和发送模型各自受限。默认 `explicit_only`，模型与提取获准的自动会话还需读到分页末尾并空闲满 30 分钟。脱敏后的片段有原句 hash 和根证据。隔离注入，排除自报系统事件、隐藏推理和召回回声。逐字核对原句后才将提案原子写入现有审核队列，出处标为第三方。模型在途撤权使发布 CAS 失效，桌面仍可查看该作业状态。
- 来源适配 — Task 回执按 task、run 与 dispatch 匹配，带冻结的输入修订、尝试序号与实际结果回执。已登记的 Vault 文件按稳定 Notes ID 重新观察当前内容后授权。MD/TXT 可按原文摄入，单片超过 32 KB 返回覆盖缺口。二进制附件保留原件身份和解析覆盖状态。统一 `knowledge.read` 提供已授权留存的原句，在线原生原句以专用历史读入口按授权读取。
- 复用 — Notes 登记和原子发布、现有 Automations 模型发生、Tasks 运行摘要，以及 Hermes 的分页形态与有界检测方法。[来源台账](../../../../../../../../docs/upstream/ledger.md#18-历史证据与异步准入m5)

### 已运行

- 以 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>` 逐文件执行。`knowledge-ingestion.test.ts` 8 项、`knowledge-authorization.engine.test.ts` 2 项、`knowledge-jobs.engine.test.ts` 2 项通过。M4 原有两项统一读取与 MCP 预算用例通过。共享检出复跑时，新增 Markdown 区段预算用例报预算不足，另三项通过。t242 已调整该夹具并安排复跑。
- 以同一验证锁执行 `volta run --node 24.22.1 pnpm --filter <包名> run typecheck`。Contracts、Kernel、Notes 与 Tasks 包均为 0 错误。
- 测试日志 — `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M05-evidence-ingestion/`。共享合同验证同 session ID 双机身份、交叉游标、撤权及重开。三种 provider 均使用大于 4 MiB 和 200 条的合成分页，并覆盖半行、追加、截断与重新登记轮转来源。

### 未运行

- Lead 运行 `tests/e2e/knowledge/evidence-ingestion.spec.ts`「M05 桌面按原句读取已脱敏证据并在撤回用途后拒绝旧引用」。完整 Wiki 回流在 M9 整合时验证。跨入口最终签收归 M11。
- #19 05 原生供方合入后完成两台真实 HC machine 联调，并随 #19 10 核对 `homecli` 能力切换。当前原生共享合同提供 user/assistant 消息，工具回执采用 Tasks 收据及获准的外部规范化事件。
- Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine、release 打包未验证（用户自测）。

## 第二轮审查修复

- P2 — `25fed76e0a0869cb1c5eeb81a3ad9b5f929f403f`。自动摄取先筛出使用原生历史窗口或 Task 回执的来源，再按稳定来源 ID 每次处理最多八项。记录每个作用域的扫描位置，已启用的提取计划在同一轮剩有来源时续跑，重启后恢复该位置。一轮结束后从头轮询，已完成来源仍可摄取后续追加历史。
- 回归在三个自动 Vault 文档、八个已摄入的原生来源和两个待摄入来源下重开同一 Vault，验证续扫第九和第十项，再核对新一轮轮询已完成来源的追加内容。持锁执行 `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-ingestion.test.ts`，9 项通过。持锁执行 `volta run --node 24.22.1 pnpm --filter @huhu/plugin-notes run typecheck`，0 错误。
- 原始日志 — `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M05-evidence-ingestion/auto-sweep-verified.log`、`auto-sweep-verified-typecheck.log`。

### 原生工具回执

- `5052f1194ae18368c5f32e730d3019b7920d7cd9` 逐字同步 #19 供方提交 `839c37295439d98757c0d70f3507a8295cdb39de` 的 `packages/contracts/src/native-history.ts`。双方 Git blob 均为 `16890f0d24e18993f877d7f7f2b4bbfc9f58a13e`，共享夹具无需修改。
- Notes 将原生 `tool` 消息按工具回执处理，保留获准的有界原句及父事件定位。在线查询与留存均应用同一脱敏和注入隔离。过长或不可投影的回执保留供方的遗漏原因，读取与摄取显示 `partial`。
- 持同一验证锁执行 `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-ingestion.test.ts`，10 项通过。Contracts、Notes 包的 `run typecheck` 均为 0 错误。原始日志为 `native-tool-consumer-verified.log`、`native-tool-contracts-typecheck.log` 与 `native-tool-plugin-notes-typecheck.log`，目录同上。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`plugins/notes/test/knowledge-ingestion.test.ts` 与 `plugins/homecli/test/history-evidence-window.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/knowledge/evidence-ingestion.spec.ts`（`c2-e2e-knowledge-2.log`）与 `tests/e2e/knowledge/knowledge-combined.spec.ts`（`c12-e2e-combined.log`）通过，并随 #19 10 统一切换至 `homecli` 与 `NATIVE_HISTORY_SERVICE`。真实远程 HC machine 与真实 provider 历史为未验证（用户自测）。
