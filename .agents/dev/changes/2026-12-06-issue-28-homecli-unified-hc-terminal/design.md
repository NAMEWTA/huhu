# 架构与防回归护栏设计：HomeCLI 单一 Herdr Core 终端后端（Issue #28）

> 本设计遵循 `dev-architecture`（调用者优先、深模块、显式比较结构替代方案）与 `dev-guardrails`（将架构不变量落实到类型、lint、交付链检查与打包门禁），基线为 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`。

---

## 1. 问题与约束

HomeCLI 在 Huhu 中承担上游 Herdr App 的角色，实际终端理应完全由宿主官方 Herdr Core（HC）创建、持有与管理。但在早期需求演进中，为了防止启动环境变量进入 HC 状态与屏幕历史，仓库在 HC 终端内部叠加了**两套额外的进程套壳**：

1. **嵌套 PTY / ConPTY 栈**：`native/agent-pty/`（Go 1.26 + `creack/pty` + `CreatePseudoConsole`）配合 `NativePtyBroker`、`linux-interactive-program.ts`、`interactive-environment.ts`、`approved-linux-shell.ts`，让 HC 先启动 `huhu-agent-pty host`，再在其内创建第二层 PTY、通过抽象 Unix 套接字/命名管道握手交付环境变量，并流式把回显替换为 `[REDACTED]` / `***`。
2. **管道保护代理栈**：`protected-launch.ts` + `protected-launch-helper.cjs` 在非 native 的 Shell + env 路径（Windows 自动化与非批准 `sh`）上开启环回 TCP 一次性票据，再用 `stdio: ["inherit", "pipe", "pipe"]` 管道包裹子进程并过滤 `***`（破坏子进程真实 PTY 语义，Windows 下还嵌套 PowerShell `-EncodedCommand`）。
3. **连带状态膨胀**：上述双栈向外泄漏为 `homecli.sessions.environments.preview`、`homecli.sessions.launchProtected`、`homecli.sessions.release`、`ProtectedLaunchDialog.tsx`、`LaunchAttempt.nativeStatus/nativeConsumed/nativeCleanup`、`Session.hasEnv`、`this.secrets`、`AutomationRunFrontmatter.terminalReleasePending`、`AgentProtectedDirectory`、桌面/Server 打包 helper 与 3 条 CI 工作流的 Go 工具链。

**必须遵循的硬约束**（来源：[Issue #28](source/github-com-NAMEWTA-huhu-28.md)、[AGENTS.md](../../../../AGENTS.md)）：
- 所有由 HomeCLI 管理的终端会话，**唯一终端后端是 HC**；严禁在 HC 内分配/嵌套第二层 PTY/ConPTY 或引入任何输出过滤代理。
- 接受原生终端明文 I/O 语义及 HC 屏幕/历史/本地 `terminals.json`（`terminal.restart_env = p.env`）保存显式传入环境变量的行为。
- 未发布阶段不做兼容，直接替换并同批删旧。
- 必须原样保留 5 条独立边界：WebSocket 终端桥（`terminal-bridge.ts`）、外部 HC worker 发现（`workbench-agents.ts`）、Tasks 受控 Codex `app-server` stdio 协议（`codex-dispatch.ts` + `codex-dispatch-helper.cjs` + `ELECTRON_RUN_AS_NODE=1`）、MCP 网关工具开放与会话绑定边界（`ExposureStore` + `checkedSession`）、以及独立 `ssh2` 连接路径（`plugins/ssh/`）。

---

## 2. 用法（调用者视角）

先固定 4 类真实调用者的体验与接口，再由此反推内部模块形态：

### 调用者 A：桌面工作台用户带启动环境启动 Agent / Shell
```ts
// plugins/homecli/src/ui/LaunchMenu.tsx -> HomecliModule.tsx
// 用户在 LaunchMenu 既有「启动选项」下拉中选择已保存的启动环境，无需弹出二次审批窗
await call("homecli.sessions.launchInWorkspace", {
  spaceId: space.id,
  spaceRevision: space.revision,
  provider: "codex",
  requestId,
  environment: { id: profile.id, revision: profile.revision },
  target: destination.target,
  baseVersion: workspace.version,
});
// 结果：HC 直接收到 terminal.run({ argv: ["/path/to/codex", ...], cwd, env: { ...ordinary, ...localSecrets }, labels, name })
// 无 huhu-agent-pty，无预览/approval 哈希，无 *** 遮蔽。
```

### 调用者 B：Automations 定时或外部批准规则无人值守执行 Shell
```ts
// plugins/automations/src/engine/index.ts & terminal-environment.ts
// 定时触发、桌面手工运行与外部批准运行（automations.terminal.external.run）统一走同一路径：
const env = Object.fromEntries(decryptedValues); // 由 ModuleCredentials.use 在执行瞬间解密
const { id: sessionId } = await homecliTerminal.launch(
  {
    provider: "shell",
    shell: action.shell,         // "default" | "sh" | "powershell"
    command: action.command,
    spaceId: space.id,
    spaceRevision: space.revision,
    requestId: `autorun-${runId}`,
    env,                         // 无变量时省略
  },
  signal,
);
// 结果：HC 直接收到 terminal.run({ argv: shellCommand(shell, command), cwd, env, labels, name })
// 退出后直接调用 homecli.sessions.output 读回完整明文写入运行记录；无 sessions.release / terminalReleasePending。
```

### 调用者 C：已授权 CLI / MCP 调用者读取终端输出（含 Engine 重启后）
```ts
// 前提：Gateway 已显式开放 homecli.sessions.output；调用者持有该会话的 spaceId/spaceRevision/generation
const out = await call("homecli.sessions.output", {
  id: session.id,
  spaceId: session.spaceId,
  spaceRevision: session.spaceRevision,
  generation: session.generation,
  lines: 200,
});
// 结果：{ text: "...与 HC terminal.read 一致的原生明文...", complete: true }
// 即使原会话曾带启动环境且 Engine 已重启（HC 与原会话存活），只要重连核对绑定成功即返回原输出。
// 若 Gateway 未开放 homecli.sessions.output，则 Dispatcher 仍返回 CAPABILITY_NOT_EXPOSED。
// 若外部工具试图在 homecli.sessions.launch / launchInWorkspace 传入 environment，被 externalLaunch 拒绝（PERMISSION_DENIED），不扩大本机凭据使用面。
```

### 调用者 D：开发与 CI 执行架构回归护栏
```sh
pnpm lint   # 自动串行运行 oxlint（含 homecli 禁 PTY 导入与禁 legacy env 规则）+ check-lint-rules + check-homecli-terminal-boundary
pnpm test   # 先跑 node --test scripts/check-homecli-terminal-boundary.test.mjs，再跑 Vitest
```

---

## 3. 目标架构形态

### 3.1 前后架构对比

```mermaid
flowchart LR
  subgraph Before["改造前：三路分叉与双层套壳"]
    direction TB
    B_UI["LaunchMenu + ProtectedLaunchDialog<br/>(preview + approval)"] --> B_LP["launchProtected"]
    B_AUTO["Automations 规则"] --> B_SH["approved-linux-shell /<br/>ProtectedLaunch TCP 票据"]
    B_LP --> B_PTY["NativePtyBroker<br/>huhu-agent-pty (pty.Open / ConPTY)<br/>+ 流式 *** 遮蔽"]
    B_SH --> B_HELPER["protected-launch-helper.cjs<br/>(stdio pipe + *** 遮蔽)"]
    B_PTY --> B_HC["Herdr Core terminal.run"]
    B_HELPER --> B_HC
    B_HC --> B_OUT["sessions.output<br/>(二次 redactSecrets / nativeStatus 拒读 / 重启拒读)"]
  end

  subgraph After["改造后：单一 HC 终端后端"]
    direction TB
    A_UI["LaunchMenu 既有启动选项<br/>(inline environment select)"] --> A_UNI["homecli.sessions.launchInWorkspace / launch<br/>(桌面选择 environment)"]
    A_AUTO["Automations 定时 / 外部批准<br/>(ModuleCredentials.use 解密 env)"] --> A_INT["内部服务 homecliTerminal.launch"]
    A_UNI --> A_SESS["SessionsService.launch<br/>(写前 LaunchReceipt + launchLabels + 合并 env)"]
    A_INT --> A_SESS
    A_SESS --> A_HC["Herdr Core terminal.run<br/>(直接目标 argv + 合并 env)"]
    A_HC --> A_BR["terminal-bridge WS 附着 /<br/>sessions.output 原文透传"]
    A_CODEX["Tasks 受控 Codex<br/>(codex-dispatch-helper.cjs + ELECTRON_RUN_AS_NODE=1)"] -.独立 provider 协议.-> A_HC
  end
```

### 3.2 启动、重启对账与输出读取时序

```mermaid
sequenceDiagram
  participant Caller as Desktop / Automations / Authorized Tool
  participant EnvStore as ModuleCredentials (本地加密)
  participant Sess as SessionsService
  participant HC as Herdr Core (唯一终端后端)

  Caller->>Sess: launch(input { requestId, spaceId, provider/command, environment? / env? })
  Sess->>Sess: 校验空间与意图幂等 (launch-requests/<hash>.json)
  opt 带有 environment: { id, revision }
    Sess->>EnvStore: profile(selection, provider) 校验版本与配置完整
  end
  Sess->>HC: core.ensure() + identifyCore(client)
  Sess->>Sess: 写前落盘 LaunchReceipt { attempt: { id, core }, argvHash } (不含密钥值)
  opt 带有 environment 且含 protectedNames
    Sess->>EnvStore: use(selection, provider, protectedNames) 瞬时解密并合并 env
  end
  Sess->>HC: terminal.run({ argv: 目标程序或 Shell, cwd, env: mergedEnv, labels, name })
  HC-->>Sess: Terminal { address, pid, created_ms }
  Sess->>Sess: bind(session, terminal, processBinding)
  Note over Sess,HC: 若 Engine 重启而 HC 与会话存活
  Caller->>Sess: sessions.output(id, lines) (经 Gateway 开放与 checkedSession 校验)
  Sess->>Sess: reconcile / terminalClient 核对 core + launchLabels + processBinding
  Sess->>HC: terminal.read({ terminal, lines })
  HC-->>Caller: 原生明文输出 (complete: true)
```

### 3.3 核心模块职责与类型草图

1. **`plugins/homecli/src/engine/launch-environment.ts`（深模块：拥有启动环境配置与本机解密）**
   - 本地定义并导出：
     ```ts
     export interface AgentEnvironmentSelection {
       id: string;
       revision: string;
     }
     ```
   - 保留 `homecli.sessions.environments.{list,save,remove}`（仍为 `desktopOnly: true`，`risk: "high"`）。
   - `list` 输出收缩为 `{ localAvailable: boolean; profiles: ProfileSummary[] }`，**移除 `nativeAvailable`**。
   - `registerAgentEnvironments(api, host)` 不再接收 `nativeAvailable` 回调。
   - `AgentEnvironmentAccess` 提供最小深度接口：
     ```ts
     export interface AgentEnvironmentAccess {
       available: boolean;
       profile(selection: AgentEnvironmentSelection, provider: LaunchProvider): Promise<AgentEnvironmentProfile>;
       resolveEnv(selection: AgentEnvironmentSelection, provider: LaunchProvider): Promise<Record<string, string>>;
     }
     ```
     *设计要点*：将 `ordinary` 与 `protectedNames` 的读取、版本复核与平台大小写兼容合并封装在 `resolveEnv` 内（内部仍通过 `store.use(...)` 一次性读取、不缓存明文、不把明文写入 `LaunchReceipt` 或日志）。调用方 `SessionsService` 只需在 `terminal.run` 前一步拿到纯 `Record<string, string>` 即可，无需了解 `ModuleCredentials` 细节。

2. **`plugins/homecli/src/engine/launch-binding.ts`（收缩后的持久化对账结构）**
   - `LaunchAttempt` 仅保留：`{ id: string; core: CoreIdentity; addressHint?: string; binding?: ProcessBinding; issue?: string }`。
   - `LaunchReceipt` 移除 `nativeCancelledBeforeStart`，保留：`{ vaultId, machineId, intentHash, literalIntentHash, executionHash, argvHash, checkoutRoot?, attempt? }`。
   - 严禁把 `env` 值写入 `LaunchReceipt`、`launch-requests/*.json` 或 `sessions/<id>.json`；`executionHash` 仅哈希 `environment: { id, revision }` 与环境变量**名称列表**（不哈希值）。

3. **`plugins/homecli/src/engine/sessions.ts`（单一 HC 生命周期所有者）**
   - **删除**：`this.secrets`、`launchNative`、`deliverNative`、`prepareApprovedShell`、`launchApprovedShell`、`cancelApprovedShellPreflight`、`readApprovedShellCancellation`、`cleanupNativeHost`、`previewEnvironment`、`release()`、`ProtectedLaunch` 票据与 `hasEnv`。
   - **合并环境变量规则**：
     - 优先级（由低到高）：`prepared.env`（来自 `resolveAgentLaunch` / `agents.json`） → `profile.ordinary` → `profile.protectedNames`（或自动化传入的 `input.env`）。
     - 合并 helper 按平台遵循与 HC `platform::merge_env` 一致的语义（Unix 区分大小写；Windows 按 ASCII 忽略大小写覆盖旧键，避免大小写重复键）。
   - **受控 Codex 与历史恢复保留特例**：
     - `controlled === "codex"` 仍拒绝 `input.env` 与 `input.environment`，并在 `terminal.run` 仅传 `{ ELECTRON_RUN_AS_NODE: "1" }`（确保打包 Electron 环境下 `process.execPath` 以 Node 模式运行 `codex-dispatch-helper.cjs`）。
     - `codexHistoryStage` 仍传 `{ ...mergedEnv, ELECTRON_RUN_AS_NODE: "1", NODE_OPTIONS: "", NODE_PATH: "" }`。
     - 其余所有普通 Shell、Agent CLI、带 `environment` 交互会话与自动化 Shell 均直传 `mergedEnv` 且 `argv` 为目标程序或 `shellCommand(shell, command)`。
   - **`output(id, lines, observer)`**：
     ```ts
     async output(id: string, lines = 200, observer?: HerdrClient): Promise<{ text: string; complete: boolean }> {
       const s = this.get(id);
       if (!s.terminalId) throw errors.invalidInput("会话没有终端");
       const client = await this.terminalClient(s, observer);
       const r = await client.call<{ text?: string; screen?: string; history?: string }>("terminal.read", {
         terminal: s.terminalId,
         lines: Math.min(Math.max(lines, 1), 2000),
       });
       const text = r.text ?? [r.history, r.screen].filter(Boolean).join("\n");
       return {
         text: text.trim().split("\n").slice(-lines).join("\n"),
         complete: true,
       };
     }
     ```
     *行为不变量*：不遮蔽、不因重启丢内存表拒读；若原 Core 已断线或对象已变化，`this.terminalClient(s, observer)` 仍按现有机制抛错或返回未核实状态（区分正常退出、断线、对象变化与结果未知）。

4. **`plugins/homecli/src/engine/capabilities.ts`、`index.ts` 与 `huhu-plugin.json`**
   - **删除能力**：`homecli.sessions.environments.preview`、`homecli.sessions.launchProtected`、`homecli.sessions.release`。
   - **扩展统一能力**：`LaunchTarget`（`homecli.sessions.launch`）与 `WorkspaceLaunch`（`homecli.sessions.launchInWorkspace`）新增可选 `environment: EnvironmentSelection.optional()`。
   - **权限守卫（防外部工具扩张）**：`externalLaunch(c, launch)` 显式增加：
     ```ts
     if (launch.environment && c.caller !== "desktop") {
       throw errors.permissionDenied("请在本机桌面选择启动环境");
     }
     ```
     与已有 `checkoutRoot` / `args` 的 `c.caller !== "desktop"` 守卫完全同构。
   - **跨插件内部服务**：将 `api.provide("homecliProtectedTerminal", ...)` 直接替换为：
     ```ts
     export interface HomecliTerminalService {
       launch(
         input: Omit<LaunchInput, "provider" | "command"> & {
           provider: "shell";
           command: string;
           env?: Record<string, string>;
         },
         signal?: AbortSignal,
       ): Promise<{ id: string }>;
     }
     api.provide("homecliTerminal", { launch: ... });
     ```
     按“未发布不做兼容”原则，同步改名调用方 `plugins/automations/src/engine/{index.ts, terminal-environment.ts}`，不保留旧服务名。

5. **`plugins/automations/src/engine/{terminal-environment.ts, service.ts, index.ts}`**
   - 删除 `approved-linux-shell.ts` 及所有 `approvedShell` / `executable` / `unavailableReason` / `AgentProtectedDirectory` / `readApprovedShellCancellation` / `onPending` / `terminalReleasePending` / `releaseTerminal`。
   - `automations.terminal.approval.review` 输出收缩为：
     `{ ruleVersion, command, shell, space: { id, root, revision }, target: string, names: string[], approvalId: string | null }`。
   - `identifyTarget` 统一按 `[environmentTarget, originalRoot, root, spaceIdentity, String(spaceStat.birthtimeNs), rule.version, ruleIdentity, String(ruleStat.mtimeNs)]` 计算批准指纹（跨平台一致，不再分叉 `linux-sh` ELF 哈希）。
   - `externalRun` 与定时/桌面 `use()` 均在 `ModuleCredentials.use(...)` 回调内将 `Object.fromEntries(values)` 交给 `homecliTerminal.launch({ ...input, env }, signal)`。
   - 保留 `autorun-${runId}` 幂等、`terminalLaunch` 写前提交、`settleTerminalRun` 读 `homecli.sessions.output` 与 `reconcileTerminals()`（删除 `finishedAt && terminalReleasePending` 分支，只对未终结的 `running`/`unknown` 运行做重启对账）。

---

## 4. 考虑过的替代方案与综合决策

### 议题 1：统一启动能力的 `environment` 字段对外部 CLI/MCP 的访问策略
- **方案 1A（选定）**：将可选 `environment: { id, revision }` 合并进 `homecli.sessions.launchInWorkspace` / `homecli.sessions.launch`，并在 `externalLaunch` 中限定 `environment` 仅允许 `caller === "desktop"`（与已有 `args` / `checkoutRoot` 守卫一致）。外部 CLI/MCP 无人值守运行带变量任务继续走经桌面审批的 `automations.terminal.external.*`；外部读取已授权会话输出走 `homecli.sessions.output`。
- **方案 1B（拒绝）**：允许外部 CLI/MCP 只要开放了 `launch` + `environments.list` 就直接携带任意 `environment` 启动会话。
  - *拒绝理由*：`sessions.output` 现在返回原生明文，若外部客户端仅靠开放普通 `launch` 即可任意挂载桌面 `ModuleCredentials` 中的 `OPENAI_API_KEY`/`GH_TOKEN` 等启动环境并运行带回显命令或诱导 Agent 输出，会在未经单规则批准的情况下扩大本机凭据暴露面，违背 Issue #28 §3/§5“防止把终端内容直通误做成扩大外部工具范围”的硬要求。
- **方案 1C（拒绝）**：保留 `homecli.sessions.launchProtected` 能力名但内部改走直连 HC。
  - *拒绝理由*：违反 Issue #28 §2“移除仅为原生保护宿主服务的……专用能力”与未发布不做兼容原则，且迫使调用方维护两条重复启动入口。

### 议题 2：`homecli.sessions.release` 与 `AutomationRunFrontmatter.terminalReleasePending` 的去留
- **方案 2A（选定）**：彻底删除 `homecli.sessions.release`、`Session.hasEnv`、`terminalReleasePending`、`releaseTerminal` 与 `packages/kernel/src/permissions.ts` 中的对应条目。
- **方案 2B（拒绝）**：保留 `homecli.sessions.release` 仅用于在自动化结束时调用 `terminal.rm` 清理 HC 终端记录。
  - *拒绝理由*：代码事实显示非环境变量自动化运行从未调用过 `release()`（`service.ts:948` 明确写成 `if (sess.hasEnv) await this.releaseTerminal(...)`）；保留它只会让“带变量的自动化规则”和“不带变量的自动化规则”继续存在无意义的生命周期分叉，也与“保持原 Core 及会话存活，重启 Engine 后仍能读同一段输出”相冲突。

### 议题 3：架构回归护栏的落位方式
- **方案 3A（选定 — 三层低误报防线）**：
  1. **静态代码层（`oxlint.json` + `scripts/lint-homecli-terminal.mjs` + `scripts/check-lint-rules.mjs` 反证）**：限定 `plugins/homecli/src/**`，禁止导入 PTY 分配库（`node-pty` 系列、`pty.js`、`conpty`、`koffi`、`ffi-napi` 等）和遗留模块名（`native-pty`、`protected-launch`），并在 `plugins/homecli/src/engine/**` 禁止引用 `HUHU_AGENT_PTY_HOST`、`HUHU_PROTECTED_LAUNCH_HELPER` 以及在 `terminal.run` 中以字面量 helper 作为 `argv[0]`。
  2. **仓库与交付链层（`scripts/check-homecli-terminal-boundary.mjs` + `node --test` 单测）**：挂入根 `pnpm lint` 与 `pnpm test`，按精确白名单扫描 HomeCLI 与打包/CI/启动器文件（绝不扫 `.agents/`、`temp/`、`plugins/ssh/`、`vendor/`），禁止 `native/agent-pty` 复现、禁止 HomeCLI 及交付 `package.json` 引入 PTY 包（**保留 `packages/vault` 的 `koffi` 与 `plugins/ssh` 的 `ssh2`**）、禁止打包脚本与 CI 出现遗留 helper 与环境变量名。
  3. **真实产物层（`apps/desktop/scripts/after-pack.cjs` + `tests/e2e/packaged/packaged.spec.ts` + `tests/e2e/helpers/candidate-package.ts` + `tests/e2e/workflows/linux-server-package.spec.ts`）**：打包后直接断言产物目录不含 `agent-pty`、`huhu-agent-pty[.exe]`、`protected-launch`、`protected-launch-helper.cjs` 与 `bin/huhu` 旧环境变量。
- **方案 3B（拒绝）**：用一条全仓库正则 grep 禁用 `pty`、`redact`、`koffi` 等关键字。
  - *拒绝理由*：必然误伤 `plugins/ssh`、`packages/vault`（`koffi`）、`packages/editor/src/vendor/open-knowledge`（`secret-scrub`）、`@pinojs/redact`、`.agents/dev/archive/` 与正常 HC 终端代码，导致维护者被迫加大量忽略注释而形同虚设。

---

## 5. 接受的权衡

1. **我们接受**显式传入的启动环境变量进入 HC 进程环境并可能写入 HC 本地状态文件 `terminals.json`（`terminal.restart_env = p.env`），且程序主动回显的值会出现在 HC 屏幕、历史与已授权 `sessions.output` 中，**以换取**彻底消除嵌套 PTY/ConPTY 与管道代理造成的跨平台脆弱性、TTY 语义失真、Go 构建链负担与 Engine 重启失表拒读问题（已由 Issue #28 产品决定明确接受）。
2. **我们接受**保留 `ModuleCredentials` 的静态本机加密（`AgentEnvironmentSettings` 与 `automations.terminal.environment`），而不将其降级为明文 Vault 文件，**以换取**密钥仍不进入 Git 同步、Vault ZIP 导出、审计日志与前端状态快照（`sessions.output` 明文规则仅作用于运行期进程环境与终端输出）。
3. **我们接受**在 `01` 落地接口收缩后至 `02`/`03` 合入同一集成分支前的中间提交暂时不承诺全仓 typecheck 通过（宽范围重构的诚实整合边界），**以换取**零过渡兼容层、零双套接口包袱。
4. **我们接受** `automations.terminal.approval` 继续保留 `linux + sh` 与 `win32 + powershell` 的外部批准 shell 范围（不在本单扩大外部 CLI/MCP 可批准的任意 shell 类型），**以换取**不偏离既有安全审批面与 `#5` 自动化联测边界。

---

## 6. 防回归护栏详细规格（`dev-guardrails`）

### 6.1 保护对象与防复发证明
- **保护对象**：`plugins/homecli/**` 及其完整交付链（桌面打包、Server 打包、启动器、CI/Release/Preview、`knip.json`）。
- **防复发证明要求**（按 `dev-guardrails`“以真实错误证明防复发效果”）：
  - `scripts/check-lint-rules.mjs` 必须包含**正向用例**（如 `codex-dispatch.ts` 正常调用 `terminal.run` 不误报）、**负向用例**（在 `plugins/homecli/src/engine/` 导入 `node-pty`、读取 `HUHU_AGENT_PTY_HOST` 或以 `huhu-agent-pty` 作为 `terminal.run` `argv[0]` 均报错）以及**删除规则反证**（沙箱删掉该规则后负向用例不再报错）。
  - `scripts/check-homecli-terminal-boundary.test.mjs` 必须用临时目录夹具逐项验证：干净目录通过；注入 `native/agent-pty/go.mod` 失败；在 `plugins/homecli/package.json` 注入 `node-pty` 失败；在 `apps/desktop/electron-builder.yml` 或 `.github/workflows/ci.yml` 注入 `HUHU_AGENT_PTY_HOST` / `protected-launch-helper` 失败；而在 `apps/desktop/package.json` 存在 `koffi` 或 `plugins/ssh/` 存在 `ssh2` 时**不误报**。

### 6.2 精确扫描边界表

| 检查项 | 作用范围 | 禁止模式 | 明确豁免（绝不误报） |
| --- | --- | --- | --- |
| `oxlint` `no-restricted-imports` | `plugins/homecli/src/**` | `node-pty`、`@lydell/node-pty`、`@homebridge/node-pty-prebuilt-multiarch`、`node-pty-prebuilt-multiarch`、`pty.js`、`ptyw.js`、`conpty`、`node-conpty`、`rust-pty`、`koffi`、`ffi-napi`、`*native-pty*`、`*protected-launch*` | `packages/vault`（`koffi`）、`plugins/ssh`（`ssh2`）、`codex-dispatch-helper.cjs` |
| `scripts/lint-homecli-terminal.mjs` | `plugins/homecli/src/engine/**` | `process.env.HUHU_AGENT_PTY_HOST` / `process.env.HUHU_PROTECTED_LAUNCH_HELPER`（含下标访问）；`terminal.run` 字面量 `argv[0]` 含 `agent-pty` / `protected-launch-helper` | `codex-dispatch-helper.cjs`、`ELECTRON_RUN_AS_NODE` |
| `scripts/check-homecli-terminal-boundary.mjs` | 固定清单：`native/agent-pty` 存在性；`{root,plugins/homecli,packages/herdr-client,apps/engine,apps/desktop,apps/server,apps/cli}/package.json` 依赖表；桌面/Server 打包与启动器、`.github/workflows/*.yml`、`knip.json`、`plugins/homecli/src/**` | 目录/文件命中 `native/agent-pty`、`huhu-agent-pty`、`protected-launch-helper.cjs`、`native-pty.*`、`protected-launch.*`；依赖名匹配 `/^(?:@[^/]+\/)?(?:node-pty\|pty\.js\|ptyw\.js\|conpty\|node-conpty\|rust-pty)(?:-|$)/`；交付链文件命中 `HUHU_AGENT_PTY_HOST`、`HUHU_PROTECTED_LAUNCH_HELPER`、`huhu-agent-pty`、`native/agent-pty`、`agent-pty/`、`protected-launch-helper`、`protected-launch/helper`、`NativePtyBroker`、`CreatePseudoConsole`、`creack/pty`、`pty.Open(` | `.agents/**`、`temp/**`、`plugins/ssh/**`、`packages/vault/**`（`koffi`）、`packages/editor/src/vendor/**`、`codex-dispatch-helper.cjs` |
| `apps/desktop/scripts/after-pack.cjs` | 打包后 `resources/` | `resources/agent-pty`、`resources/protected-launch` 存在即抛错中止打包 | `resources/codex-dispatch/helper.cjs` |
| `dev-formal-verify-huhu-domains` | `plugins/*/huhu-plugin.json` & `CapabilityRegistry` & Automations 门控/发生日志 | `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs` 非零退出 | — |

---

## 7. 开放风险与实施前提示

1. **打包版 `codex-dispatch-helper.cjs` 回归风险**：删除 `ProtectedLaunch` 时务必保留 `sessions.ts:939` 中 `controlled` 与 `codexHistoryStage` 的 `ELECTRON_RUN_AS_NODE: "1"`（以及 `engine-supervisor.ts`、`resources/bin/huhu`、`apps/server/bin/huhu` 中的 `HUHU_NODE_BIN` 与 `HUHU_CODEX_DISPATCH_HELPER`），否则打包 Electron 环境下受控 Codex 派遣会直接失败。
2. **硬编码测试数量联动风险**：`.github/workflows/preview-platforms.yml:135` 写死 `[5, 1, 0, 0]`，`scripts/accept-linux-candidate.sh:25` 写死 `expected_tests=6`。负向包内容检查放入 `tests/e2e/packaged/packaged.spec.ts` 的 `start()` 辅助函数中，**不改变用例条数**；若后续改动用例条数，必须同步更新两处脚本。
3. **本机无 Windows / macOS 实机验证边界**：本机 `wta-ubuntu` 仅能运行 Linux 桌面包与 Linux Server 包实机启动验证；Windows 发行包不含 `huhu-agent-pty.exe` 及 `protected-launch/helper.cjs` 的证据须通过 GitHub Actions CI（`ci.yml` / `preview-platforms.yml` / `release.yml`）实际产出制品核对，本机不得将 Linux 绿灯冒充 Windows 包验证通过。
4. **`LaunchMenu.tsx` 窄窗口与无障碍基线**：虽仅复用 `.homecli-launch-field` `<select>`，但实施 `03` 触及前端 TSX 时仍须按 [AGENTS.md](../../../../AGENTS.md) 遵循 `zh-modern-web-guidance` 并确保无水平溢出与键盘可达。

---

## 8. 下一步实现

在整合分支上首先实施 [01 合约、内核与 HomeCLI 统一 HC 引擎](tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md)，完整移除 `native/agent-pty/` 与双层套壳并稳定单一 HC 启动与 `homecliTerminal` 内部接口，随后并行推进 `02`（Automations）、`03`（HomeCLI UI）与 `04`（交付链与 CI）。
