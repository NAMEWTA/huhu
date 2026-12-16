# task03.md 实施票 11：Pi 受控派发驱动与 RPC 协议助手（`pi-dispatch.ts` + `pi-dispatch-helper.cjs`）

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g5`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g5`（`codex-impl-e`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g5\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g5\report03.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/11-pi.md`
- Lead 回告方式 — 外部 Lead，发布 `report03.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 09 已交付 `plugins/homecli/src/engine/controlled-provider.ts`（`ControlledProviderDriver`）与 `codex-dispatch.ts` / `codex-dispatch-helper.cjs` 完整参考实现！本机已确认 `pi --help` 支持 `--mode rpc`、`--session-dir <dir>`、`--agent-dir <dir>`。

## 目标与输入

实现 Pi 的真实受控派发驱动与 RPC 协议助手（独立新增文件，与并行中的 `t1g4` Claude / `t1g2` AGY 100% 互斥；Lead 在验收后统一于 `index.ts` 与打包配置中注册全部三个驱动）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/11-pi.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§D1–D4）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/decisions.md`（D05、Q6）
   - `plugins/homecli/src/engine/controlled-provider.ts`（严格实现 `ControlledProviderDriver` 接口！）
   - `plugins/homecli/src/engine/codex-dispatch.ts` & `plugins/homecli/src/engine/codex-dispatch-helper.cjs`（完整参照 HMAC 签名控制文件、IPC 通道、NativeAnswerIntents、NativeStop、ExecutionReceipt 产出与安全边界！）
2. 核心交付内容：
   - **新增 `plugins/homecli/src/engine/pi-dispatch.ts`**（导出 `PiDispatch`、`PiDispatchOptions`、`resolvePiOptions` 等，完整实现 `ControlledProviderDriver`）：
     - `provider = "pi"`，`adapterId = "pi-rpc-v1"`，`modes = ["new", "existing"]`（不继承 Codex 专属的 `workspace-write`、历史恢复或任务 MCP 特权，明确拒绝不支持的模式/审批）。
     - 私有运行目录隔离（使用 `--session-dir` 与 `--agent-dir` 指向 `options.root` 下的隔离目录，绝不污染用户 `~/.pi`；校验绝对路径、权限与非重叠；注意 Windows 下 `pi` 可为 `.cmd`/`.ps1`/`.exe` 或 node 启动脚本，安全校验并兼容平台实际可执行文件；支持 `HUHU_PI_DISPATCH_HELPER` / `HUHU_PI_DISPATCH_BIN` / `HUHU_PI_DISPATCH_HOME` 与夹具 `fixtureArgs`）。
     - 能力探测与 `prepare`：通过 `--help` 核验 `--mode` 支持 `rpc` 及 `--session-dir` / `--agent-dir`；不支持 RPC 时拒绝受理并返回明确原因，不占用幽灵会话！
     - 严格实现 `ControlledProviderDriver` 全部方法：`checkCapabilities`、`prepare`、`start`、`startupFailure`、`thread`、`submit`、`answer`、`answerAccepted`、`stop`、`stopWritten`、`reconcile`、`readPendingReports`、`assertConfiguration`。
   - **新增 `plugins/homecli/src/engine/pi-dispatch-helper.cjs`**（纯 CommonJS Node 脚本，零外部运行时依赖，通过 `node --check`）：
     - 通过 HMAC 签名控制文件 + 命名管道/Unix socket 与引擎通信，按 `vaultId`/`machineId`/`attempt`/`execution` 严格绑定进程与代际。
     - 启动 `pi --mode rpc --session-dir <sessionDir> --agent-dir <agentDir>`（携带 model 等有效参数），经 stdio JSON-RPC 建立进程与 RPC 请求稳定关联：
       - **严格区分「命令已排队」与「提示进入本轮执行」**：仅收到 RPC `queued`/ack 或连接就绪时不签发 `ProviderAcceptance`；仅当确认本轮执行已受理（如 `turn_start` / `agent_start` 关联到本轮请求 ID 与会话 ID）才签发签名受理凭据！
       - **问答按请求身份去重**：处理 `extension_ui_request` / `extension_ui_response`（或同类交互询问），同一请求 ID 仅生效一次，重复回答幂等去重；断线重连后拒绝复用过期请求号；等待期间关闭能安全收尾。
       - **停止与代际隔离**：支持 RPC `abort` 停止当前轮次并签发停止回执；旧进程退出后，其迟到事件绝不能改写新一轮状态或回执！
   - **新增 `plugins/homecli/test/pi-dispatch.test.ts`**（不运行，由 Lead 串行跑）：
     - 使用轻量 Node 协议夹具（`fixtureArgs`）实测完整驱动流程：首次受理、同一会话继续（`existing`）、RPC 可连但提示仅排队未受理（拒收）、问答单次生效与重复回答去重、断线后拒绝复用旧请求号、等待期间关闭、写后未知不自动重发、旧进程退出事件代际隔离与停止回执。

## 读写范围与产物

- 可写业务范围（严格限定，与并行中的 `t1g4` Claude / `t1g2` AGY 100% 互斥）：
  - `plugins/homecli/src/engine/pi-dispatch.ts`（新建）
  - `plugins/homecli/src/engine/pi-dispatch-helper.cjs`（新建）
  - `plugins/homecli/test/pi-dispatch.test.ts`（新建）
- 禁止改动：
  - **严禁触碰** `plugins/homecli/src/engine/index.ts`、`dispatch.ts`、`sessions.ts`、`controlled-provider.ts`、`codex-dispatch*`、`claude-dispatch*`、`agy-dispatch*`、`apps/**`、`packages/**`、`tests/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行；允许用 `node --check` 检查 `.cjs` 与 TypeScript AST 语法解析）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g5`，完成后发布 `report03.md`（写明 `PiDispatch` 构造与注册签名供 Lead 接入 `index.ts`）并在终端回告绝对路径与摘要后等待。
