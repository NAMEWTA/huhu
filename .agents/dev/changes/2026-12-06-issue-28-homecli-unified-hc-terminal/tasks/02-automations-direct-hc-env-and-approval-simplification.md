# 02 Automations 直连 HC 环境变量交付与审批简化

规格：[spec.md](../spec.md)（[S01](../spec.md#s01-单一-hc-终端后端与禁止嵌套-ptyd01-d03)、[S03](../spec.md#s03-终端输出明文语义一致与-engine-重启可重读d02-d06)、[S04](../spec.md#s04-自动化无人值守-shell-执行幂等对账与变量轮换d01-d02-d05-d06-d08)、[S07](../spec.md#s07-mcp-网关与外部工具权限边界保持不变d04-d10)；承担 A1/A3/A4/A5 的自动化引擎、审批弹窗与 CLI/Engine 集成单测部分） · 决策：[D01, D02, D05, D06, D07, D08](../decisions.md)
父项：`【HomeCLI 架构重构】统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽`（[NAMEWTA/huhu#28](https://github.com/NAMEWTA/huhu/issues/28) · 本地快照 [source/github-com-NAMEWTA-huhu-28.md](../source/github-com-NAMEWTA-huhu-28.md)）
共享上下文：[plan.md](../plan.md) · [design.md §3.3](../design.md#33-核心模块职责与类型草图) · [research.md §3.2 & §7.1](../research.md)
交付：移除 `approved-linux-shell.ts` 与全部原生宿主取消/释放状态机，将定时、桌面手工与外部批准的自动化终端规则统一为“执行时从 `ModuleCredentials` 解密并经 `homecliTerminal.launch` 直传 HC `terminal.run`”，结算时直接保存明文终端输出，同时简化 `TerminalApproval.tsx` 并更新全部受影响的自动化、CLI 与 Engine 单元测试。
直接依赖：
- [01 合约、内核与 HomeCLI 统一 HC 引擎](01-contracts-kernel-and-homecli-unified-hc-engine.md)：必需产物为已移除 `AgentProtectedDirectory` / `terminalReleasePending` / `homecli.sessions.release` 的合约与内核、已注册的 `homecliTerminal` 内部直连服务（`plugins/homecli/src/engine/index.ts`），以及明文透传的 `homecli.sessions.output`。
边界：
- **唯一写入责任**：`plugins/automations/src/engine/{approved-linux-shell.ts, terminal-environment.ts, service.ts, index.ts}`、`plugins/automations/src/ui/TerminalApproval.tsx`、`plugins/automations/test/{service.test.ts, rule-operations.test.ts}`、`apps/cli/test/approved-terminal.test.ts`、`apps/engine/test/{module-credential-host.test.ts, web-share.test.ts, engine.test.ts}`。
- **不得修改**：`plugins/automations/src/engine/{schedule-gate.ts, periodic-occurrences.ts, external-intents.ts}`（已由形式化领域不变量覆盖，保持原样）、`plugins/homecli/**`（归 `01`/`03`）、`tests/e2e/**`（归 `07`）。
- **必须保留的边界**：`ModuleCredentials` 静态加密存储、桌面外部审批/撤销流程（`automations.terminal.approval.{review,approve,revoke}` 与 `linux + sh` / `win32 + powershell` 外部批准 shell 范围）、`autorun-${runId}` 写前预留与幂等对账、`OperationReceipts` 外部意图幂等、`reconcileTerminals()` 未终结运行重启恢复、以及 CLI `save` 响应 / 审计日志 / Vault ZIP 导出不含变量值的静态边界。
当前代码指针（观察于 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`，实施前复核最新代码）：
- **整文件删除**：
  - `plugins/automations/src/engine/approved-linux-shell.ts`（`inspectLinuxShell`、`ApprovedLinuxShell`）
- **修改文件**：
  - `plugins/automations/src/engine/terminal-environment.ts`（L3, L27-37, L84-93, L123, L175-191, L245-250, L267-285, L300, L421-453, L536-565）
  - `plugins/automations/src/engine/service.ts`（L90, L96, L98, L232-236, L728-771, L881-895, L941, L948, L952-964, L978-1028）
  - `plugins/automations/src/engine/index.ts`（L282-288 `launchTerminal` 改调 `api.service("homecliTerminal")`）
  - `plugins/automations/src/ui/TerminalApproval.tsx`（L5-15, L33, L93, L109-113, L121-128 去掉 `executable` 与 `unavailableReason`）
  - `plugins/automations/test/service.test.ts`（L10, L84/99/131, L353-824, L1102-1160）
  - `plugins/automations/test/rule-operations.test.ts`（L458-539 核对）
  - `apps/cli/test/approved-terminal.test.ts`（L27-320）
  - `apps/engine/test/module-credential-host.test.ts`（L407-532）、`apps/engine/test/web-share.test.ts`（L147, L159）、`apps/engine/test/engine.test.ts`（L686）

## 实施要点

1. **统一 `terminal-environment.ts` 批准指纹与执行回调**：
   - `identifyTarget` 去掉 `approvedShell` ELF 分叉，跨平台统一以 `[environmentTarget, originalRoot, root, spaceIdentity, String(spaceStat.birthtimeNs), rule.version, ruleIdentity, String(ruleStat.mtimeNs)]` 计算 `target`；本地目录身份结构保留在文件内，不再依赖或向 HomeCLI 传递 `AgentProtectedDirectory`；
   - `automations.terminal.approval.review` 去掉 `executable`、`unavailableReason` 及 `inspectTargetShell`/`canLaunchApprovedShell` 预检；同步精简 `TerminalApproval.tsx`（触及前端 TSX 时遵循 `zh-modern-web-guidance` 无障碍与语义标签）；
   - `automations.terminal.external.status` 的描述文案从“遮蔽配置状态”调整为“配置状态（不含变量值）”，避免与已移除的终端输出遮蔽混淆；
   - `externalRun` 的 `launch` 回调在 Linux 与 Windows 均统一为 `use(signal, (values) => homecliTerminal.launch({ ...input, env: Object.fromEntries(values) }, signal))`，无 `onPending`、无 `approvedShell`、无 `approvedDirectory`。
2. **精简 `service.ts` 结算与重启对账**：
   - 删除 `approvedShellCancellation`、`settleCancellation`、`releaseTerminal`、`terminalReleasePending` 与 `TerminalSession.hasEnv`；
   - `settleTerminalRun` 读取 `homecli.sessions.output` 后直接写入运行记录正文，不再附带 `terminalReleasePending` 也不再调用 `homecli.sessions.release`；
   - `reconcileTerminalRecords` 仅筛选 `state === "running" || state === "unknown"` 的未终结运行记录进行重启对账。
3. **测试更新精准保留静态边界**：
   - 在 `apps/cli/test/approved-terminal.test.ts` 与 `apps/engine/test/module-credential-host.test.ts` 中，改为断言 HC `terminal.run` 直接收到目标 shell `argv` 与解析后的 `env`、运行正文含明文合成值且无 `***`；**务必继续保留**对 CLI `save` 响应、审计日志与 Vault ZIP 导出不含该值的断言！

## 验收

- [ ] `plugins/automations/src/engine/approved-linux-shell.ts` 已删除，定时、桌面手工与外部批准的自动化规则在执行时均经 `homecliTerminal.launch` 把目标 shell `argv` 与本次解析变量直传 HC，无 `launchApprovedShell` / `protected-launch-helper.cjs` / `terminalReleasePending` / `homecli.sessions.release` → `plugins/automations/test/service.test.ts` 与 `rule-operations.test.ts` 通过。
- [ ] `automations.terminal.external.{status,save,run}` 验证规则授权、变量轮换、同 `intentId` 幂等单次启动与明文运行记录输出，同时 CLI `save` 响应、审计日志与 ZIP 导出不含变量值 → `apps/cli/test/approved-terminal.test.ts` 通过。
- [ ] Windows 规则场景断言 HC 直接收到 PowerShell `argv` 与 `env`（无 `-EncodedCommand` 与 `protected-launch-helper.cjs`）、运行记录含明文、ZIP 不含变量值、目标变化触发 `targetChanged` 与 `needs-reconfiguration` → `apps/engine/test/module-credential-host.test.ts` 通过。
- [ ] `apps/engine/test/web-share.test.ts` 与 `apps/engine/test/engine.test.ts` 无 `HUHU_AGENT_PTY_HOST` 或 `terminalReleasePending` 残留且通过。

## 验证入口

运行位置：本票 worktree 仓库根（启动前核对 `MemAvailable ≥ 12 GiB`，每次串行 1 个文件）：
- `pnpm exec vitest run plugins/automations/test/service.test.ts`
- `pnpm exec vitest run plugins/automations/test/rule-operations.test.ts`
- `pnpm exec vitest run apps/cli/test/approved-terminal.test.ts`
- `pnpm exec vitest run apps/engine/test/module-credential-host.test.ts`
- `pnpm exec vitest run apps/engine/test/web-share.test.ts`
- `pnpm exec vitest run apps/engine/test/engine.test.ts`
