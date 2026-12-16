# task03.md 实施票 10：Claude Code 受控派发驱动与协议助手（`claude-dispatch.ts` + `claude-dispatch-helper.cjs`）

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g4`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g4`（`codex-impl-d`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\report03.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/10-claude.md`
- Lead 回告方式 — 外部 Lead，发布 `report03.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 09 已交付 `plugins/homecli/src/engine/controlled-provider.ts`（`ControlledProviderDriver`）与 `codex-dispatch.ts` / `codex-dispatch-helper.cjs` 完整参考实现！

## 目标与输入

实现 Claude Code 的真实受控派发驱动与协议助手（独立新增文件，与并行中的 `t1g5` Pi / `t1g2` AGY 100% 互斥；Lead 在验收后统一于 `index.ts` 与打包配置中注册全部三个驱动）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/10-claude.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§D1–D4）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/decisions.md`（D05、Q6）
   - `plugins/homecli/src/engine/controlled-provider.ts`（严格实现 `ControlledProviderDriver` 接口！）
   - `plugins/homecli/src/engine/codex-dispatch.ts` & `plugins/homecli/src/engine/codex-dispatch-helper.cjs`（完整参照 HMAC 签名控制文件、IPC 通道、NativeAnswerIntents、NativeStop、ExecutionReceipt 产出与安全边界！）
2. 核心交付内容：
   - **新增 `plugins/homecli/src/engine/claude-dispatch.ts`**（导出 `ClaudeDispatch`、`ClaudeDispatchOptions`、`resolveClaudeOptions` 等，完整实现 `ControlledProviderDriver`）：
     - `provider = "claude"`，`adapterId = "claude-stream-json-v1"`，`modes = ["new", "existing"]`（不继承 Codex 专属的 `workspace-write`、历史恢复或任务 MCP 特权，明确拒绝不支持的模式/审批）。
     - 私有运行目录隔离（`options.root` 下隔离 home / config / run dir，绝不污染用户 `~/.claude`；校验绝对路径、权限与非重叠，支持显式 env `HUHU_CLAUDE_DISPATCH_HELPER` / `HUHU_CLAUDE_DISPATCH_BIN` / `HUHU_CLAUDE_DISPATCH_HOME` 覆盖及夹具 `fixtureArgs`）。
     - 能力探测与 `prepare`：通过 `--help` 核验双向结构化流支持（必须同时支持 `--print`、`--input-format` `stream-json`、`--output-format` `stream-json`、`--verbose`；单向安装版本或缺少双向流标记时必须拒绝受理并返回明确原因，不占用幽灵会话！）。
     - 严格实现 `ControlledProviderDriver` 全部方法：`checkCapabilities`、`prepare`、`start`、`startupFailure`、`thread`、`submit`、`answer`、`answerAccepted`、`stop`、`stopWritten`、`reconcile`、`readPendingReports`、`assertConfiguration`。
   - **新增 `plugins/homecli/src/engine/claude-dispatch-helper.cjs`**（纯 CommonJS Node 脚本，零外部运行时依赖，通过 `node --check`）：
     - 通过 HMAC 签名控制文件 + 命名管道/Unix socket 与引擎通信（与 `codex-dispatch-helper.cjs` 同级安全标准，按 `vaultId`/`machineId`/`attempt`/`execution` 严格绑定代际）。
     - 启动 `claude --print --input-format stream-json --output-format stream-json --verbose`（携带 model/effort 等有效参数，在私有隔离目录运行），解析 NDJSON 事件流：
       - 将提交、工具权限/AskUserQuestion 询问、授权响应及取消（interrupt）严格绑定 `session_id` 和父消息 ID。
       - **严格拒收伪受理**：仅收到 `system/init`、无交互输出或 `session_id` 不匹配的迟到其他会话消息，绝不签发 `ProviderAcceptance`！只有收到属于当前 `session_id` 与当前轮次的真实受理/回复事件时才落盘签名受理凭据。
       - 支持重复工具请求去重（同 `requestId`/`questionId` 问答单次生效）、撤权拒绝、取消/中断回执与最终结果回执（`ExecutionReceipt`）。
   - **新增 `plugins/homecli/test/claude-dispatch.test.ts`**（不运行，由 Lead 串行跑）：
     - 使用轻量 Node 协议夹具（`fixtureArgs`）实测完整端到端驱动流程：首次受理、同一会话继续（`existing`）、问答与工具授权单次生效、重复工具请求去重、撤回授权、单向安装版本拒绝（无幽灵会话）、迟到其他会话消息拒收、写后未知不自动重发、停止回执与代际隔离。

## 读写范围与产物

- 可写业务范围（严格限定，与并行中的 `t1g5` Pi / `t1g2` AGY 100% 互斥）：
  - `plugins/homecli/src/engine/claude-dispatch.ts`（新建）
  - `plugins/homecli/src/engine/claude-dispatch-helper.cjs`（新建）
  - `plugins/homecli/test/claude-dispatch.test.ts`（新建）
- 禁止改动：
  - **严禁触碰** `plugins/homecli/src/engine/index.ts`、`dispatch.ts`、`sessions.ts`、`controlled-provider.ts`、`codex-dispatch*`、`pi-dispatch*`、`agy-dispatch*`、`apps/**`、`packages/**`、`tests/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行；允许用 `node --check` 检查 `.cjs` 与 TypeScript AST 语法解析）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g4`，完成后发布 `report03.md`（写明 `ClaudeDispatch` 构造与注册签名供 Lead 接入 `index.ts`）并在终端回告绝对路径与摘要后等待。
