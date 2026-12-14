# 05 按主机读取可追溯的原生历史验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/05-native-history.md)

## 实施记录

**实施完成，待 Lead 验收。** 代码提交 `7c549d92d1fbb7f8472e6637b047ad8bbc8f88c5`。

- 复用 Huhu 的原生会话头部解析、消息文本投影和本机文件身份核验。目标机用 HC `machine.exec` 定位 provider 的资料目录，只在已绑定的目标工作区内确认会话。每个证据窗口最多读取 256 KiB、返回 40 条原句。记录带机器、Core、provider/profile、原生 session、文件来源/修订、字节位置、事件 ID 与父事件 ID。 [Huhu 固定历史扫描器](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/agent-cli/src/engine/history/scanner.ts) · [固定 HC RPC](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json)
- 每次在读前与披露前核对调用方给出的当前授权。游标绑定选定来源与修订并核对事件边界。半行、过长及不可解析行有明确遗漏类型。追加改变修订，旧游标返回变化状态，新修订中的已有事件维持同一事件 ID。轮换、缺源后不能续读原来源。
- 工作区历史入口可查询目标 provider、分页、固定以及在原机恢复或分支。启动使用目标 CLI 原生 help 核对支持，分支参数由当前请求确定。用户授权的完整引用从 `NATIVE_HISTORY_SERVICE`（`agentNativeHistory`）取得 `NativeHistoryReader`。#18 M5 可从 `@huhu/contracts` 直接导入 `NativeHistorySource`、`NativeHistoryWindowInput`、`NativeHistoryWindow`、`NativeHistoryReader` 与 `createNativeHistoryConsumerFixture()`。M5 负责当前来源与用途授权、证据保存和断点。

### 验证

- `pnpm exec vitest run plugins/agent-cli/test/history-evidence-window.test.ts` 5 项通过，验证双机同路径、同原生 ID 返回不同原句，错误主机及撤权游标不能续读；也以大于 4 MiB 的 Codex、Claude、Pi 文件验证早期证据、半行、追加、轮转及缺源。
- `pnpm exec vitest run plugins/agent-cli/test/history.test.ts` 原有扫描/预览回归 17 项通过。每次一个文件，用共享锁 `/home/wta/projects/huhu/temp/dev/verify.lock` 与 `volta run --node 24.22.1`。
- 持锁包级类型检查 `@huhu/contracts`、`@huhu/plugin-agent-cli`、`@huhu/engine` 依次退出 0。
- Lead 运行「homecli 同名远端历史分别预览和固定，恢复时在所选主机启动」。 [homecli-machines.spec.ts](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts)
- Windows/macOS、真实 SSH/密钥、物理远程 HC machine 与发布打包 **未验证（用户自测）**。原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/05-native-history/`。

### 第二轮独立审查补充

合同提交 `839c37295439d98757c0d70f3507a8295cdb39de`，提供方提交 `c17ced56cdada9c59a85acd107d229e0a94bd732`。Codex、Claude 和 Pi 的工具结果以 `role: tool` 返回原始可读文本。每条工具回执保留至多 2,000 字符，附带不可投影的块或超长内容时返回 `partial` 和相应遗漏标识。带已知注入包装和知识召回标记的内容不纳入证据。Notes 继续执行授权、脱敏与收录规则。

Linux 持锁运行 `volta run --node 24.22.1 pnpm exec vitest run` 后分别传入 `plugins/agent-cli/test/history-evidence-window.test.ts` 与 `plugins/agent-cli/test/transcript.test.ts`，分别 8 和 4 项通过。`@huhu/contracts` 与 `@huhu/plugin-agent-cli` 包级类型检查退出 0。t240 回报 #18 M5 消费端提交 `5052f119` 使用同一合同内容，10 项摄取测试及 Contracts 和 Notes 类型检查通过。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/09-workbench-tools/review-history-evidence-window-final.log)

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`history-evidence-window.test.ts` 与 `history.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/agents/homecli-candidate.spec.ts` 与 `tests/e2e/knowledge/knowledge-combined.spec.ts`（`c12-e2e-combined.log`）双机同名会话隔离与撤权通过。真实远程 HC machine 为未验证（用户自测）。
