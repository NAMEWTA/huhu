# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g4（codex-impl-d，Windows 本机全局 hc 0.1.23）
- task — task03.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\task03.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\report03.md
- 业务票 — [10 Claude Code 新建、问答与结果回链](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/10-claude.md)
- 业务验收报告 — 由 Lead 在对应 Change 的 evidences/10-claude.md 登记。
- 执行结果 — done（本轮指定文件已交付，待 Lead 验收）

## 成果与运行指针

工作目录为 D:\Document\code\huhu，基线为 `93ad02760b728577cff26bc57c62679968165d89`。仅新增下列三份业务文件，保留在共享工作区，未暂存、未提交。

- [claude-dispatch.ts](../../../../../../plugins/homecli/src/engine/claude-dispatch.ts) 实现 `ControlledProviderDriver`，提供 `claude-stream-json-v1` 的 new 与 existing 模式，拒绝历史恢复、工作区写入审批与任务 MCP。探测双向流参数，校验独立目录、程序与设置，按 Core 进程代际和执行绑定读取签名凭据、问题及终态。
- [claude-dispatch-helper.cjs](../../../../../../plugins/homecli/src/engine/claude-dispatch-helper.cjs) 仅依赖 Node 内置模块。用签名启动文件、一次性 nonce 和管道或 Unix socket 绑定原生流。初始化只发布线程。收到与本轮输入 UUID 关联的根助手内容才签发受理。输入、回答及停止先保存意图。工具结果确认回答，中断结果结合停止指纹确认归属。未知状态不重发，未结束的线程暂不开放继续。
- [claude-dispatch.test.ts](../../../../../../plugins/homecli/test/claude-dispatch.test.ts) 内嵌 Node 夹具，覆盖单向版本、初始化失败、同实例续轮、签名与代际、异会话及错误父消息、重复请求、撤回与文件变更、结果 ACK、写后未知和中断归属。

复用本仓 Codex 的 IPC、原生意图、执行制品命名、终态代码与回执校验。轮次和中断语义参考 [Orca 固定提交](https://github.com/stablyai/orca/tree/f4cacbba06cf64c1c922c9570756f008156562b0/src/main/claude/structured)，协议对照 [Claude Code CLI](https://code.claude.com/docs/en/cli-reference) 和 [Anthropic SDK 控制流](https://github.com/anthropics/claude-agent-sdk-python/blob/main/src/claude_agent_sdk/_internal/query.py)。

### Lead 接入

导出 `ClaudeDispatchOptions`、`resolveClaudeOptions(options, locate)` 和 `new ClaudeDispatch(options, settings)`。在引擎入口与其他驱动合并注册，避免在外部注入列表中重复注册同一 provider。

```ts
import { ClaudeDispatch, resolveClaudeOptions } from "./claude-dispatch.js";

const claude = new ClaudeDispatch(
  resolveClaudeOptions(
    { root: path.join(api.vault.stateDir, "homecli", "claude-dispatch") },
    () => detector.locate("claude", settingsStore.get())?.path,
  ),
  () => settingsStore.get(),
);
const drivers = registerControlledProviders([codex, claude, ...(opts.controlledProviders ?? [])]);
```

将 `claude-dispatch-helper.cjs` 随包放在引擎模块旁，或指定外部绝对路径。支持 `HUHU_CLAUDE_DISPATCH_BIN`、`HUHU_CLAUDE_DISPATCH_HELPER`、`HUHU_CLAUDE_DISPATCH_HOME` 及 `HUHU_NODE_BIN`。HOME 默认隔离在 root/home，私有 CLAUDE_CONFIG_DIR 默认为 root/config，可用 home 选项覆盖。进程沿用 Core 指定的工作区 cwd。真实验证需要独立配置目录已具备可用认证，助手不转发宿主密钥。fixtureArgs 仅供测试。

### 已执行

- Node 24.21.0 执行 `node --check plugins/homecli/src/engine/claude-dispatch-helper.cjs` 和内嵌夹具源码的 `node --check -`，语法检查通过。
- TypeScript `createSourceFile` 解析驱动与测试，两个文件均无语法诊断。仅对新增文件使用 oxfmt 排版。定向 `git status --short` 显示上述三个新增文件。检查结果在终端交回，无另存附件。

### 未运行

按 task03 约定，未启动夹具或真实 Claude，未运行 Vitest、类型检查、lint、构建、打包、E2E 或视觉取证。请 Lead 串行执行 `pnpm exec vitest run plugins/homecli/test/claude-dispatch.test.ts`，再分别验证 `plugins/homecli/test/execution-receipts.test.ts` 和 `plugins/tasks/test/agent-dispatch-executor.test.ts`。

## 阻碍与接续

本轮写入无阻碍。当前 PATH 未发现 Claude CLI。上述语法结果不能证明真实受理。工具范围限单题单选 AskUserQuestion 与当前工作区普通文件 Read 单次授权，其他请求不放行。Windows 需要原生 exe。真实 CLI 版本的回显及父消息关联、工具结果和 interrupt 终态仍需实测。

入口注册、启动包、领域说明、业务验收及 `tests/e2e/workflows/p7-sessions.spec.ts` 的「Claude Code 任务受理与停止归属同一代际」由 Lead 接续。Windows、macOS、Linux 实机矩阵与视觉核对均未验收。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- 定向单测验证：`plugins/homecli/test/claude-dispatch.test.ts`（13/13）全部通过。
- 接续登记：由 Lead 在 `plugins/homecli/src/engine/index.ts`、桌面/服务端打包配置与 `p7-sessions.spec.ts` 统一注册与收口；三平台实机矩阵与未运行项记入 `evidence.md`。
