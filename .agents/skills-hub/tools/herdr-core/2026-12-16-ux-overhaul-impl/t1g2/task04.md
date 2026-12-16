# task04.md 实施票 12：AGY 受控派发驱动与结构化受理助手（`agy-dispatch.ts` + `agy-dispatch-helper.cjs`）

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g2`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g2`（`codex-impl-b`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task04.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\report04.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/12-agy.md`
- Lead 回告方式 — 外部 Lead，发布 `report04.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 09 已交付 `plugins/homecli/src/engine/controlled-provider.ts`（`ControlledProviderDriver`）、`dispatch-store.ts` 已纳入 `"agy"` 枚举、`codex-dispatch.ts` / `codex-dispatch-helper.cjs` 为完整参考实现！本机已实测 `agy --help` 支持 `--print --input-format stream-json --output-format stream-json`（每行一个 NDJSON 消息触发一轮）以及 `agy acp`。

## 目标与输入

实现 AGY 的真实受控派发驱动与协议助手（严格遵守 Q6：绝不伪造受理；若某平台安装仅支持 TUI 或缺少可核验的结构化受理/取消/终态关联，则明确拒绝并呈现「只能手动启动」而不占用幽灵会话；独立新增文件，与并行中的 `t1g4` Claude / `t1g5` Pi 100% 互斥；Lead 在验收后统一于 `index.ts` 与打包配置中注册全部三个驱动）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/12-agy.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§D1–D4）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/decisions.md`（D05、Q6）
   - `plugins/homecli/src/engine/controlled-provider.ts`（严格实现 `ControlledProviderDriver` 接口！）
   - `plugins/homecli/src/engine/codex-dispatch.ts` & `plugins/homecli/src/engine/codex-dispatch-helper.cjs`（完整参照 HMAC 签名控制文件、IPC 通道、NativeAnswerIntents、NativeStop、ExecutionReceipt 产出与安全边界！）
2. 核心交付内容：
   - **新增 `plugins/homecli/src/engine/agy-dispatch.ts`**（导出 `AgyDispatch`、`AgyDispatchOptions`、`resolveAgyOptions` 等，完整实现 `ControlledProviderDriver`）：
     - `provider = "agy"`，`adapterId = "agy-stream-json-v1"`，`modes = ["new", "existing"]`（不继承 Codex 专属的 `workspace-write`、历史恢复或任务 MCP 特权，不擅自扩展 `native-history.ts`）。
     - 私有运行目录隔离（在 `options.root` 下隔离状态与控制目录，绝不污染用户全局 AGY 数据；校验绝对路径与权限；支持 `HUHU_AGY_DISPATCH_HELPER` / `HUHU_AGY_DISPATCH_BIN` / `HUHU_AGY_DISPATCH_HOME` 与夹具 `fixtureArgs`）。
     - **严格能力探测与 Q6 诚实阻塞**：`prepare` 通过 `--help` 实际核验安装是否同时支持 `--print`、`--input-format` `stream-json` 与 `--output-format` `stream-json`；若该安装仅提供 TUI（缺少结构化流参数），抛出带明确原因码（如 `manual_launch_only` / `provider_acceptance_unavailable`）的 `HuhuError("HEADLESS_UNSUPPORTED", "当前 AGY 安装仅支持手动启动，无法核验受控派发")`，绝不伪造受控能力也不产生幽灵会话！
     - 严格实现 `ControlledProviderDriver` 全部方法：`checkCapabilities`、`prepare`、`start`、`startupFailure`、`thread`、`submit`、`answer`、`answerAccepted`、`stop`、`stopWritten`、`reconcile`、`readPendingReports`、`assertConfiguration`。
   - **新增 `plugins/homecli/src/engine/agy-dispatch-helper.cjs`**（纯 CommonJS Node 脚本，零外部运行时依赖，通过 `node --check`）：
     - 通过 HMAC 签名控制文件 + 命名管道/Unix socket 与引擎通信，按 `vaultId`/`machineId`/`attempt`/`execution` 严格绑定进程与代际。
     - 启动 `agy --print --input-format stream-json --output-format stream-json`（携带 model/effort 等有效参数），解析双向 NDJSON 流：
       - 严格验证结构化受理事件（必须包含真实会话标识 `conversation_id` / `session_id`、轮次关联标识与非纯回显状态）。
       - **四大拒绝防线**：(1) 仅有 TUI 无结构化协议直接失败；(2) 纯输入回显伪装受理绝不签发 `ProviderAcceptance`；(3) 协议缺少终态事件或进程提前退出时进入 `unconfirmed`/未完成，绝不伪造成功结果；(4) 丢失关联标识或属于其他会话的事件一律拒收！
       - 支持问答单次生效、取消/停止回执与最终结果回执（`ExecutionReceipt`）。
   - **新增 `plugins/homecli/test/agy-dispatch.test.ts`**（不运行，由 Lead 串行跑）：
     - 使用轻量 Node 协议夹具（`fixtureArgs`）实测完整驱动流程：真实结构化新建与继续（`existing`）、问答单次生效、结果回执与停止、以及四类负面防线（仅 TUI 明确阻塞为「只能手动启动」且无幽灵会话、回显伪装受理拒收、缺少终态事件不伪造完成、丢失关联标识拒收、写后未知不自动重发）。

## 读写范围与产物

- 可写业务范围（严格限定，与并行中的 `t1g4` Claude / `t1g5` Pi 100% 互斥）：
  - `plugins/homecli/src/engine/agy-dispatch.ts`（新建）
  - `plugins/homecli/src/engine/agy-dispatch-helper.cjs`（新建）
  - `plugins/homecli/test/agy-dispatch.test.ts`（新建）
- 禁止改动：
  - **严禁触碰** `plugins/homecli/src/engine/index.ts`、`dispatch.ts`、`sessions.ts`、`controlled-provider.ts`、`codex-dispatch*`、`claude-dispatch*`、`pi-dispatch*`、`apps/**`、`packages/**`、`tests/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行；允许用 `node --check` 检查 `.cjs` 与 TypeScript AST 语法解析）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g2`，完成后发布 `report04.md`（写明 `AgyDispatch` 构造与注册签名供 Lead 接入 `index.ts`）并在终端回告绝对路径与摘要后等待。
