# 01 合约、内核与 HomeCLI 统一 HC 引擎

规格：[spec.md](../spec.md)（[S01](../spec.md#s01-单一-hc-终端后端与禁止嵌套-ptyd01-d03)、[S02](../spec.md#s02-普通交互与带启动环境的统一启动d01-d02-d04-d09)、[S03](../spec.md#s03-终端输出明文语义一致与-engine-重启可重读d02-d06)、[S05](../spec.md#s05-外部-hc-worker-发现与既有会话重附着d01-d10)、[S06](../spec.md#s06-受控-codex-任务派遣与回执保留d10)、[S07](../spec.md#s07-mcp-网关与外部工具权限边界保持不变d04-d10)；承担 A1/A2/A3/A5 的引擎契约与单测部分） · 决策：[D01–D07, D10](../decisions.md)
父项：`【HomeCLI 架构重构】统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽`（[NAMEWTA/huhu#28](https://github.com/NAMEWTA/huhu/issues/28) · 本地快照 [source/github-com-NAMEWTA-huhu-28.md](../source/github-com-NAMEWTA-huhu-28.md)）
共享上下文：[plan.md](../plan.md) · [design.md §3](../design.md#3-目标架构形态) · [research.md §2–§3](../research.md)
交付：彻底删除 `native/agent-pty/` 与 HomeCLI 内部所有嵌套 PTY、环回管道代理及输出遮蔽代码与专用能力，将本机交互、带启动环境会话及跨插件终端启动统一为直连 Herdr Core 的单一 `terminal.run` / `terminal.read` 路径，稳定对外能力与内部 `homecliTerminal` 服务接口，并通过 HomeCLI 定向单测验证无嵌套 `argv`、明文透传、Engine 重启可重读与网关权限防扩张。
直接依赖：无（本项为 Wave 1 唯一先导共享契约与核心引擎切片）。
边界：
- **唯一写入责任**：`native/`、`packages/contracts/src/{execution-receipt.ts, kinds/automation.ts}`、`packages/kernel/src/permissions.ts`、`plugins/homecli/huhu-plugin.json`、`plugins/homecli/src/shared/shell.ts`、`plugins/homecli/src/engine/**`、`plugins/homecli/test/{sessions.test.ts, tool-exposure.test.ts, protected-launch.test.ts, linux-interactive-program.test.ts}`。
- **不得修改**：`plugins/automations/**`（归 `02`）、`plugins/homecli/src/ui/**` 与 `workbench-motion.test.tsx`（归 `03`）、`apps/desktop/**` / `apps/server/**` / `.github/**`（归 `04`）、`docs/**` / `skills/**`（归 `05`）、`scripts/**` / `oxlint.json`（归 `06`）、`tests/e2e/**`（归 `07`）。
- **必须原样保留的边界**：`plugins/homecli/src/engine/{terminal-bridge.ts, workbench-agents.ts, hc-machines.ts, target-workspaces.ts, codex-dispatch.ts, codex-dispatch-helper.cjs, dispatch.ts, remote-task-dispatch.ts, waiting.ts, history/*}`；`sessions.ts` 中 `controlled` 与 `codexHistoryStage` 所需的 `ELECTRON_RUN_AS_NODE: "1"`；核心 `LaunchReceipt`、`launch-requests/*.json`、`launchLabels`、`processBinding`、`sessionGeneration` 与 `findLaunch`/`reconcile` 重启对账机制。
- **诚实整合边界提示**：本项按“未发布不做兼容”（D03）直接移除 `AgentProtectedDirectory`、`terminalReleasePending`、`homecli.sessions.release` 与旧 `homecliProtectedTerminal` 服务名，在 `02`、`03` 合入同一集成分支前，不承诺全仓 typecheck 通过；本项以 HomeCLI 自身定向单测作为独立完成门槛。
当前代码指针（观察于 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`，实施前复核最新代码）：
- **整目录/整文件删除**：
  - `native/agent-pty/`（34 文件 + 忽略二进制，含 `go.mod`、`console_linux.go`、`console_windows.go`、`build.sh`、`build.ps1`、`LICENSE-*`/`PATENTS-*`、`tests/*`）
  - `plugins/homecli/src/engine/native-pty.ts`（`NativePtyBroker`）
  - `plugins/homecli/src/engine/linux-interactive-program.ts`（`linuxInteractiveProgram`）
  - `plugins/homecli/src/engine/protected-launch.ts`（`ProtectedLaunch`）
  - `plugins/homecli/src/engine/protected-launch-helper.cjs`（管道遮蔽 helper）
  - `plugins/homecli/src/engine/interactive-environment.ts`（`InteractiveEnvironment`）
  - `plugins/homecli/test/protected-launch.test.ts`
  - `plugins/homecli/test/linux-interactive-program.test.ts`
- **修改文件**：
  - `packages/contracts/src/execution-receipt.ts:37`（删 `AgentProtectedDirectory`）
  - `packages/contracts/src/kinds/automation.ts:80`（删 `terminalReleasePending`）
  - `packages/kernel/src/permissions.ts:24`（从 `homecli.sessions.terminal` 移除 `homecli.sessions.release`）
  - `plugins/homecli/src/shared/shell.ts:11-14`（删 `redactSecrets`，留 `ShellName`/`shellCommand`）
  - `plugins/homecli/huhu-plugin.json:29,77`（删 `homecli.sessions.environments.preview`、`homecli.sessions.launchProtected`）
  - `plugins/homecli/src/engine/launch-binding.ts:38-41,52`（删 `nativeStatus`/`nativeConsumed`/`nativeCleanup`/`nativeCancelledBeforeStart`）
  - `plugins/homecli/src/engine/launch-environment.ts:6,52,132,143,167-189`（本地导出 `AgentEnvironmentSelection`，删 `nativeAvailable`，提供 `resolveEnv`）
  - `plugins/homecli/src/engine/capabilities.ts:38-62,80,254-264,325-337`（删 `ApprovedEnvironment`/`Session.hasEnv`/`launchEnvironmentsPreview`/`workspaceLaunchProtected`；为 `LaunchTarget` 与 `WorkspaceLaunch` 增加可选 `environment: EnvironmentSelection`）
  - `plugins/homecli/src/engine/sessions.ts`（L458-554, L656-723, L789-964, L966-1182, L1736-1831：删原生与管道分支、`this.secrets`、`release()`；直传合并 `env` 给 HC；`output()` 原文透传）
  - `plugins/homecli/src/engine/index.ts`（L48,53,112-114,150,188,204-205,335-344,385,444-461,505-550,1120-1135：删旧环境变量与旧能力；`externalLaunch` 拒非 desktop 传入 `environment`；`sessionsOutput` 删 `nativeStatus` 拒读；`spacesDelete` 删 `nativeCleanup`；提供 `homecliTerminal` 内部服务）
  - `plugins/homecli/test/sessions.test.ts`、`plugins/homecli/test/tool-exposure.test.ts`

## 实施要点

1. **环境变量合并与静态安全顺序**：
   - 在 `launch-environment.ts` 实现 `resolveEnv(selection, provider)`（先校 `id`/`revision`/`provider` 与配置状态，有 `protectedNames` 时经 `store.use` 一次性解密合并 `ordinary` + 解密值）；
   - `SessionsService.launch` 按 `prepared.env` → 启动环境（或 `input.env`）的优先级做平台大小写合并（Windows 按 ASCII 忽略大小写覆盖旧键，POSIX 区分大小写），在写前 `LaunchReceipt` 之后提交 `terminal.run({ argv, cwd, env, labels, name })`；
   - 严禁将变量值写入 `LaunchReceipt`、`executionHash`、`launch-requests/*.json`、`sessions/<id>.json` 或错误消息（`executionHash` 仅纳入 `environment: { id, revision }` 与变量**名称列表**）。
2. **保留受控 Codex 与历史恢复特例**：
   - `controlled === "codex"` 继续拒绝 `input.env` 与 `input.environment`，并在 `terminal.run` 保留 `env: { ELECTRON_RUN_AS_NODE: "1" }`；
   - `codexHistoryStage` 继续合并 `ELECTRON_RUN_AS_NODE: "1"`, `NODE_OPTIONS: ""`, `NODE_PATH: ""`。
3. **跨插件内部契约稳定输出**：
   - 导出并注册 `api.provide("homecliTerminal", { launch })`，参数形态对齐 [design.md §3.3](../design.md#33-核心模块职责与类型草图)（供 `02` 消费，不再暴露 `launchApprovedShell` 与 `readApprovedShellCancellation`）。
4. **验证纪律**：
   - 按 [AGENTS.md](../../../../../AGENTS.md) 实施者职责，本票仅串行运行定向单测（每次 1 个文件），不跑全仓 typecheck、全量单测、lint 或 E2E。

## 验收

- [ ] `native/agent-pty/` 与 `plugins/homecli/src/engine/{native-pty.ts, linux-interactive-program.ts, protected-launch.ts, protected-launch-helper.cjs, interactive-environment.ts}` 已完全删除，且 `plugins/homecli/huhu-plugin.json` 不再包含 `homecli.sessions.environments.preview` 与 `homecli.sessions.launchProtected` → 目录与文件核对确认。
- [ ] 带启动环境（含普通与本机加密变量）或带 `env` 的 Shell 启动调用 `SessionsService.launch` 后，传给 HC `terminal.run` 的 `argv` 为所选目标程序或 `shellCommand`（绝非 helper），且 `env` 包含合并后的明文键值，`LaunchReceipt` 持久化 JSON 不含明文值 → `plugins/homecli/test/sessions.test.ts` 定向单测通过。
- [ ] 对带环境会话调用 `sessions.output` 直接返回与 HC `terminal.read` 一致的明文（无 `***` 或 `[REDACTED]`）；模拟 Engine 重启（`reopen()`，保持同一 Core 与会话存活）后再次调用 `sessions.output` 仍返回原明文（无失表拒读与 `nativeStatus` 拒读） → `plugins/homecli/test/sessions.test.ts` 定向单测通过。
- [ ] 外部 CLI/MCP 调用方：在工具未开放时调用 `homecli.sessions.output` 返回 `CAPABILITY_NOT_EXPOSED`；在工具已开放且绑定匹配时返回明文；向 `homecli.sessions.launch` 或 `homecli.sessions.launchInWorkspace` 传入 `environment` 时返回 `PERMISSION_DENIED`；已删除的 3 项旧能力不可调用 → `plugins/homecli/test/tool-exposure.test.ts` 定向单测通过。
- [ ] `homecli.sessions.environments.list` 输出仅含 `{ localAvailable, profiles }`（无 `nativeAvailable`）；受控 Codex `controlled` 启动仍携带 `ELECTRON_RUN_AS_NODE: "1"` 且拒绝 `env`/`environment` → `plugins/homecli/test/sessions.test.ts` 定向单测通过。

## 验证入口

运行位置：本票独立 worktree 仓库根（启动前核对 `MemAvailable ≥ 12 GiB`）：
- `pnpm exec vitest run plugins/homecli/test/sessions.test.ts`
- `pnpm exec vitest run plugins/homecli/test/tool-exposure.test.ts`
- （可选回归）`pnpm exec vitest run plugins/homecli/test/launch-environment.test.ts`（若存在或新增于 `sessions.test.ts`）
- 领域不变量检查 `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs` 与全仓 `typecheck` 留待 `02`/`03` 汇入集成分支后由 `08` 串行执行。
