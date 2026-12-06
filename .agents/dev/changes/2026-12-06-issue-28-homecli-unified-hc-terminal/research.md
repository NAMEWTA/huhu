# 调研与全仓影响清单（Issue #28）

- **观察基线**：`main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`
- **勘察日期**：`2026-12-06`
- **来源快照**：[source/github-com-NAMEWTA-huhu-28.md](source/github-com-NAMEWTA-huhu-28.md)

---

## 1. 上游参考实现核对（Herdr App & Herdr Core）

| 上游仓库 | 核对版本 | 关键位置 | 核实行为 |
| --- | --- | --- | --- |
| `herdrdev/herdr-app` | Issue 引用 `a5b0c75000d0c23e2afbc55d096daf085b7a4982`（GitHub API 核验）；本地 `temp/sources/herdr-app-latest@f1669660` | `src/hc.rs`（`Core::connect`、`Core::run`、`Core::attach`） | 通过 `hc connect` + `hello { framed: true }` 建立复用帧通道（9 字节帧头 `[channel u32 LE][kind u8][len u32 LE]`）；`Core::run` 直接发起 `terminal.run({ argv, cwd, env, labels, on, keep, display, size })`；`Core::attach` 直接附着并透传 `DATA`/`RESIZE`/`CREDIT`/`CLOSE`，**无任何内层 PTY、无包装 helper、无输出遮蔽**。 |
| `herdrdev/herdr-core` | Issue 引用 `f3add5ce398b95eaf4fc84f7413bf8faa14a26dd`（GitHub API 核验）；本地 `temp/sources/herdr-core-latest@779b8639` | `crates/herdr-core/src/api/run.rs:185-201`（及本地 `run.rs:113-176, 209-269`、`terminals.rs:422-441`、`platform/{unix,windows}.rs`） | `child_env(program_env(), p.env.clone())` 按平台语义合并 `p.env`（Unix 区分大小写、Windows 不区分大小写替换），随后注入 `HC_TERMINAL_ID`/`PWD` 等发送 `proto::Spawn { argv, env, cwd, cols, rows }` 给 holder。`terminal.restart_env = p.env` 会随 `core.save(&st)` 落入 HC 本地状态文件 `terminals.json`，但被列入 `PRIVATE` 字段列表，**不会经由 `terminal.get` / `terminal.list` / `events.subscribe` / `terminal.attach` RPC 响应暴露**。 |

---

## 2. `native/agent-pty/` 全量清单（整目录删除）

全仓 `native/` 目录下仅存在 `native/agent-pty/`，**没有任何其他 `.go`、`go.mod` 或 `go.sum` 文件**，且除 `plugins/homecli` 及打包/CI/测试脚本外**没有任何其他插件或应用消费该目录**。总计 34 个文件 + 1 个本地忽略二进制 `bin/huhu-agent-pty`（共 4,777 行代码与文本）：

| 类别 | 文件清单 | 用途 | 处置 |
| --- | --- | --- | --- |
| Go 模块与依赖 | `go.mod`, `go.sum`, `.gitignore` | Go 1.26 模块，唯一消费者：`github.com/creack/pty v1.1.24`、`golang.org/x/sys v0.50.0`、`golang.org/x/term v0.46.0` | **删除** |
| 构建与说明 | `build.sh`, `build.ps1`, `verify.ps1`, `README.md`, `PROTOCOL.md`, `bin/huhu-agent-pty` | 交叉/本机构建 `huhu-agent-pty[.exe]` 与 v1 私有协议说明 | **删除** |
| Linux/Windows 嵌套 PTY 核心 | `main_linux.go`, `main_windows.go`, `protocol.go`, `protocol_linux.go`, `protocol_windows.go`, `console_linux.go`（`pty.Open()`）, `console_windows.go`（`CreatePseudoConsole()`）, `installation_linux.go`, `pins_linux.go`, `pins_windows.go`, `mask.go` | 在 HC 终端内二次分配 PTY/ConPTY、抽象 Unix 套接字/命名管道握手、文件/ELF/memfd 固定、`[REDACTED]`/`***` 流式遮蔽 | **删除** |
| Go 单测与独立夹具 | `protocol_windows_test.go`, `installation_linux_test.go`, `pins_linux_test.go`, `mask_test.go`, `tests/{entry.cjs,verify.cjs,verify-linux.py,verify-real-provider.py,linux-fixture/main.go}` | 原生 helper 独立验证脚本与 Go 夹具 | **删除** |
| 随包许可文本 | `LICENSE-Go.txt`, `PATENTS-Go.txt`, `LICENSE-creack-pty.txt`, `LICENSE-x-sys.txt`, `PATENTS-x-sys.txt`, `LICENSE-x-term.txt`, `PATENTS-x-term.txt` | 仅随 `huhu-agent-pty` 打包的 Go/依赖许可 | **删除** |

---

## 3. 引擎、合约与内核影响面

### 3.1 `plugins/homecli/`

| 文件 | 关键符号 / 位置 | 处置 | 说明 |
| --- | --- | --- | --- |
| `src/engine/native-pty.ts` | `NativePtyBroker`, `nativeHostPlatform`, `pinNativeImage`, `ApprovedLinuxShell`, `NativeLaunchPlan` | **删除** | 仅用于驱动 `huhu-agent-pty` 进程与握手协议 |
| `src/engine/linux-interactive-program.ts` | `linuxInteractiveProgram`, `linuxInstallationEnvironment` | **删除** | 仅用于固定 Volta/npm 的 Codex/Pi/Claude 文件树以配合 `native-pty` |
| `src/engine/protected-launch.ts` | `ProtectedLaunch`, `matchesProtectedDirectory`, `ProtectedDirectory` | **删除** | 本地环回 TCP 一次性票据服务 + Windows PowerShell `-EncodedCommand` 包装 |
| `src/engine/protected-launch-helper.cjs` | `redact()`（L36-71, L103-109）, `stdio: ["inherit","pipe","pipe"]` | **删除** | 第二条 Shell 保护代理，破坏 PTY 语义并过滤回显为 `***` |
| `src/engine/interactive-environment.ts` | `InteractiveEnvironment`, `AgentEnvironmentApproval`, `AgentEnvironmentSelection` | **删除** | 仅用于生成 `approval` 摘要并分流 `native` vs `ordinary`（4 行 `AgentEnvironmentSelection` 迁入 `launch-environment.ts`） |
| `src/shared/shell.ts` | `redactSecrets`（L11-14）；`ShellName`, `shellCommand`（L1-9） | **简化** | 删除 `redactSecrets`；保留 `ShellName` 与 `shellCommand` |
| `src/engine/launch-binding.ts` | `LaunchAttempt.{nativeStatus,nativeConsumed,nativeCleanup}`（L38-41）, `LaunchReceipt.nativeCancelledBeforeStart`（L52） | **简化** | 删除上述 4 个原生宿主状态字段；完整保留 `CoreIdentity`、`ProcessBinding`、`launchLabels`、`processBinding`、`sameCore`、`sameProcess` |
| `src/engine/launch-environment.ts` | `nativeAvailable`（L52, L132, L143）, `AgentEnvironmentSelection`（L6） | **简化** | 保留 `ModuleCredentials` CRUD（`environments.{list,save,remove}`）与 `AgentEnvironmentAccess`；移除 `nativeAvailable` 参数与输出字段；本地定义 `AgentEnvironmentSelection` |
| `src/engine/sessions.ts` | `launchNative`（L966-1182）, `prepareApprovedShell`/`launchApprovedShell`（L458-478, L516-519, L656-708）, `prepareEnvironment`（L501-515, L710-723）, `protectedLaunch`（L835-840, L913-914）, `hasEnv`/`this.secrets`/`redactSecrets`（L50, L789, L819, L935, L1743, L1747）, `release()`（L1759-1799）, `cleanupNativeHost`（L1801-1831） | **重构简化** | 1) 删除全部原生 PTY、环回票据、遮蔽表与 `release()`；2) 交互 `environment: { id, revision }` 与自动化 `env` 统一合并为 `terminal.run` 的 `env` 直传 HC；3) `output()` 直接返回 `terminal.read` 原文（保留行数截断与 `terminalClient` 校验）；4) **保留** `requestId` 索引、`LaunchReceipt`、`launchLabels`、`findLaunch`/`reconcile`、`codex` 受控派遣与 `codexHistoryStage` 的 `ELECTRON_RUN_AS_NODE: "1"` |
| `src/engine/capabilities.ts` | `ApprovedEnvironment`（L52）, `Session.hasEnv`（L80）, `launchEnvironmentsPreview`（L254-264）, `workspaceLaunchProtected`（L325-337）, `LaunchTarget`（L38-50）, `WorkspaceLaunch`（L58-62） | **简化** | 删除 `ApprovedEnvironment`、`hasEnv`、`launchEnvironmentsPreview`、`workspaceLaunchProtected`；为 `LaunchTarget` 与 `WorkspaceLaunch` 增加可选 `environment: EnvironmentSelection.optional()`（`{ id, revision }`） |
| `src/engine/index.ts` | `HUHU_AGENT_PTY_HOST`（L114）, `HUHU_PROTECTED_LAUNCH_HELPER`（L150）, `spacesDelete` L385 `nativeCleanup`, `environmentPreview`（L444-461）, `workspaceLaunchProtected`（L505-523）, `sessionsOutput` L528 `nativeStatus` 拒读, `homecli.sessions.release`（L534-550）, `homecliProtectedTerminal`（L1120-1135） | **简化** | 删除上述全部环境变量读取、预览缓存、旧能力及拒读分支；`externalLaunch`（L335-344）增加 `launch.environment && c.caller !== "desktop"` 守卫防止外部工具越权使用桌面本地环境配置；将 `api.provide("homecliProtectedTerminal", ...)` 收敛为纯粹的 `homecliTerminal` 内部直连服务（仅提供 `launch`） |
| `huhu-plugin.json` | L29 `homecli.sessions.environments.preview`、L77 `homecli.sessions.launchProtected` | **简化** | 删除这 2 个能力声明（同步满足 `dev-formal-verify-huhu-domains` 能力清单核对） |

### 3.2 `plugins/automations/`

| 文件 | 关键符号 / 位置 | 处置 | 说明 |
| --- | --- | --- | --- |
| `src/engine/approved-linux-shell.ts` | `inspectLinuxShell`, `ApprovedLinuxShell` | **删除** | 仅用于 Linux `/bin/sh` ELF 哈希/inode 固定与 `NativePtyBroker` 联动 |
| `src/engine/terminal-environment.ts` | `AgentProtectedDirectory`（L3）, `unavailableLinuxImage`/`unavailableLinuxLaunch`（L189-191）, `readApprovedShellCancellation`（L246）, `canLaunchApprovedShell`/`requireApprovedShell`（L247-250）, `approvedShell` 摘要分支（L278-285）, `review` 的 `executable`/`unavailableReason`（L32-33, L425-443）, `externalRun` 的 `launchApprovedShell` 分支（L536-565） | **简化** | 统一 `use` 与 `externalRun`：解析 `ModuleCredentials` 变量后，全平台一律调用 HomeCLI 内部直连服务把 `{ ...input, env }` 传给 HC `terminal.run`；保留 `ModuleCredentials` 存储、桌面外部批准/撤销（`approval.{review,approve,revoke}`）、版本/指纹核验、`OperationReceipts` 幂等与变量轮换；保留目录身份哈希作为本地批准指纹但不再跨插件传递 `AgentProtectedDirectory` |
| `src/engine/service.ts` | `approvedShellCancellation`（L90, L232-236）, `onPending`/`settleCancellation`/`approved_directory_changed`（L96, L728-771, L888-895, L1008-1028）, `TerminalSession.hasEnv`（L98）, `terminalReleasePending` & `releaseTerminal`（L881, L941, L948, L952-964, L980, L989-992） | **简化** | 删除原生取消对账与 `homecli.sessions.release` 清理状态机；完整保留 `autorun-${runId}` 写前预留、`settleTerminalRun` 轮询与 `homecli.sessions.output` 读取、`reconcileTerminals()` 重启恢复及 `withRuleConfiguration` 串行锁 |
| `src/engine/index.ts` | `launchTerminal`（L282-288） | **简化** | 改调收敛后的 HomeCLI 内部终端启动服务 `homecliTerminal.launch` |
| `src/ui/TerminalApproval.tsx` | `Review.{executable,unavailableReason}`（L10-11）, `canApprove`（L33）, L93/L109-113/L121-128 | **简化** | 移除原生宿主/ELF 预检横幅与“解释器”行；保留外部批准与撤销对话框完整交互 |

### 3.3 `packages/contracts/`、`packages/kernel/`、`packages/herdr-client/`、`apps/engine/`

| 文件 | 处置 | 说明 |
| --- | --- | --- |
| `packages/contracts/src/execution-receipt.ts:37` | **简化** | 删除 `AgentProtectedDirectory` 类型 |
| `packages/contracts/src/kinds/automation.ts:80` | **简化** | 删除 `AutomationRunFrontmatterSchema.terminalReleasePending` |
| `packages/kernel/src/permissions.ts:24` | **简化** | 从 `PERMISSION_TABLE["homecli.sessions.terminal"]` 移除 `"homecli.sessions.release"` |
| `packages/herdr-client/*` | **原样保留** | `HerdrClient.call("terminal.run", { argv, cwd, env, labels, name, on, ... })` 与 `attachTerminal` 已完全匹配上游 HC 帧协议，零改动 |
| `apps/engine/src/{boot.ts, module-credential-host.ts}` | **原样保留** | 零嵌套 PTY 或输出遮蔽耦合 |

---

## 4. UI、CLI、MCP 与产品文档影响面

### 4.1 HomeCLI UI（零新布局）
- **删除**：`plugins/homecli/src/ui/ProtectedLaunchDialog.tsx`（L1-141，原生宿主预检 + 两步审批弹窗）。
- **简化**：
  - `plugins/homecli/src/ui/LaunchMenu.tsx`：移除 `"使用启动环境…"` 按钮与 `onOpenEnvironment` prop；在既有 `<details className="hu-form-advanced">`（“启动选项”）内，当本机工作台且 `provider !== "template"` 时，复用现有 `.homecli-launch-field` 下拉结构渲染 `"启动环境"` `<select>`（查询 `homecli.sessions.environments.list`，按当前 `provider` 过滤配置，对未配齐本机变量的配置项标灰提示），选中后以 `environment: { id, revision }` 随普通提交一起发送。
  - `plugins/homecli/src/ui/HomecliModule.tsx`：删除 `ProtectedLaunchDialog` 引用、`environmentIntent` 状态及 L564 的 `launchProtected` 分支，所有带/不带启动环境的本地工作区启动统一走 `homecli.sessions.launchInWorkspace`。
  - `plugins/homecli/src/ui/AgentEnvironmentSettings.tsx` & `HomecliSettingsPage.tsx`：保留为现有启动环境配置入口；在 `AgentEnvironmentSettings` 补一句简短提示（变量将在启动时直接作为目标进程环境变量交给 Herdr Core，终端回显与历史沿用程序自身行为），并修正 `HomecliSettingsPage.tsx:321` 的过时“密钥请放在保险箱”提示。
- **CSS 核实**：`homecli.css` 与 `workbench-tools.css` 均无 `ProtectedLaunchDialog` 专用样式，无需样式重构。

### 4.2 CLI、MCP 与产品文档
- `apps/cli/src/*` 与 `packages/workbench/src/*`：源码零硬编码引用；`huhu --skill` 自动聚合 `skills/huhu-guide/`，`AboutPage` 自动读取 `THIRD_PARTY_NOTICES.md`。
- **需更新的产品文档**：
  - `README.md`（L53 删除 Go 1.26 前置要求，L60 删除 `native/agent-pty/build.sh`，L80 删除 `native/` 目录行）。
  - `docs/mcp.md`（L20-32 重写为统一的启动菜单“启动选项 → 启动环境”流程，并清晰说明**交互输入、启动环境、无人值守**三种方式及明文语义与 MCP 网关边界；保留 L33-40 受控 Task 授权章节）。
  - `skills/huhu-guide/references/cli.md`（L40-43 扩展 `## homecli 工作台`）与 `skills/huhu-guide/references/mcp.md`（补充 HomeCLI / 无人值守自动化接入与三种方式说明）、`skills/huhu-guide/SKILL.md`（增补指向）。
  - `docs/upstream/ledger.md`（L55 退役/删除 `R-86`，L183-185 删除 Go / `creack/pty` / `x/sys` / `x/term`）→ 重跑 `pnpm notices` 重新生成 `THIRD_PARTY_NOTICES.md`。
- **交付收尾时更新的长期知识**（纳入最终收尾票 `08`）：`.agents/dev/notes/index.md`（L14）、`.agents/dev/notes/context/agent-launch.md`（L9, L16, L31）、`.agents/dev/notes/context/tasks-and-automations.md`（L26）、`.agents/dev/notes/context/mcp-gateway.md`、`.agents/dev/context/environment.md`（L60 Go 行）。

---

## 5. 打包、启动器、CI 与验收脚本影响面

| 文件 | 具体改动位置 | 动作 |
| --- | --- | --- |
| `apps/desktop/electron-builder.yml` | L25-26 (`protected-launch-helper.cjs`), L46-51 (`win.extraResources` `agent-pty`), L69-74 (`linux.extraResources` `agent-pty`) | **删除**（保留 L6 `beforePack`、L23-24 `codex-dispatch-helper.cjs`） |
| `apps/desktop/scripts/before-pack.cjs` | L9-16 (`win32-x64` / `linux-x64` 构建 `native/agent-pty`) | **删除**（保留 skills 与 `vec0`） |
| `apps/desktop/scripts/after-pack.cjs` | L5-11 后追加打包门禁 | **增强**：若 `resources/agent-pty` 或 `resources/protected-launch` 存在则直接 fail-fast |
| `apps/desktop/src/main/engine-supervisor.ts` | L182-184, L196, L199 (`HUHU_AGENT_PTY_HOST` / `HUHU_PROTECTED_LAUNCH_HELPER`) | **删除**（保留 L197 `HUHU_NODE_BIN` 与 L198 `HUHU_CODEX_DISPATCH_HELPER`；确保不向下游传递这两个环境变量） |
| `apps/desktop/resources/bin/huhu` | L20-21 (`HUHU_PROTECTED_LAUNCH_HELPER` / `HUHU_AGENT_PTY_HOST`) | **删除**（保留 L19 `HUHU_CODEX_DISPATCH_HELPER`） |
| `apps/server/scripts/package.mjs` | L27 (`build.sh`), L52-53 (`huhu-agent-pty` & licenses), L54 (`protected-launch-helper.cjs`) | **删除**（仅保留 `codex-dispatch-helper.cjs`，并清理无用的 `readdirSync` import） |
| `apps/server/bin/huhu` | L10-11 (`HUHU_PROTECTED_LAUNCH_HELPER` / `HUHU_AGENT_PTY_HOST`) | **删除**（保留 L9 `HUHU_CODEX_DISPATCH_HELPER` 与 L13 `HUHU_NODE_BIN`） |
| `knip.json` | L10 (`native/agent-pty/tests/*.cjs`), L34 (`protected-launch-helper.cjs`) | **删除**（保留 `codex-dispatch-helper.cjs`） |
| `.github/workflows/ci.yml` | L61-65 (`setup-go`), L67 步骤名, L73 (`build.sh`), L90 (`HUHU_AGENT_PTY_HOST`) | **删除** |
| `.github/workflows/release.yml` | L35-42 (`package` 的 `setup-go` + `go mod download`), L114-117 (`linux-server` 的 `setup-go`) | **删除** |
| `.github/workflows/preview-platforms.yml` | L80-87 (`setup-go` + `go mod download`)；注意 L135 写死了包内测试数量 `[5, 1, 0, 0]` | **删除 Go 步骤**；保持 `packaged.spec.ts` 用例总数 6（负向断言放进 `start()`），不破坏 `[5, 1, 0, 0]` 与 `accept-linux-candidate.sh:25` (`expected_tests=6`) |
| `scripts/accept-linux-candidate.sh` | L4, L15, L17-21, L66, L85-86（`native` 模式强制要求第 6 个参数 `[LINUX_PROBE]` Go 二进制） | **改造**：移除 `native_probe` / `HUHU_AGENT_LINUX_PROBE` 参数，保留 `native`（或改名/保持模式名兼容验收命令，让 `tests/e2e/agents/linux-environment.spec.ts` 使用纯 Node/POSIX 夹具运行并校验精确用例数） |

---

## 6. 误报与严格保留边界清单（严禁误删）

| 对象 | 位置 | 为何保留 |
| --- | --- | --- |
| 受控 Codex `app-server` 协议 | `plugins/homecli/src/engine/{codex-dispatch.ts, codex-dispatch-helper.cjs}`、`HUHU_CODEX_DISPATCH_HELPER`、`HUHU_NODE_BIN`、`sessions.ts:939` 的 `ELECTRON_RUN_AS_NODE: "1"`、`plugins/homecli/test/*.live.test.ts` | Issue #28 §3 明确保留，Tasks 受控派遣与回执依赖此 provider 协议，非终端套壳 |
| 终端关闭保护文案 | `plugins/homecli/src/ui/WorkspaceCloseDialog.tsx:77,98,100`、`HomecliModule.tsx:854`、`TargetWorkspaceCanvas.tsx:392` | 指 task/observer/child 终端的关闭保护（`workspace-layout.ts` `protectedAddresses`），与嵌套 PTY 无关 |
| SSH 插件 | `plugins/ssh/**`、`apps/engine/src/boot.ts:790-796` | 独立 `ssh2` 连接路径，与 HomeCLI / HC 零耦合 |
| Safe 插件与 `ModuleCredentials` | `plugins/safe/**`、`packages/kernel/src/credentials/**`、`apps/engine/src/module-credential-host.ts` | 静态本机凭据加密仍为 HomeCLI 启动环境与 Automations 规则环境及另外 5 个插件共用 |
| `koffi` 与 `@pinojs/redact` | `packages/vault/src/rename.ts`、`THIRD_PARTY_NOTICES.md:1021` | `koffi` 用于原子文件改名，`@pinojs/redact` 为 `pino`/`imapflow` 传递依赖，非 PTY 依赖 |
| 知识库/外部证据脱敏与 CLI 令牌提示 | `packages/editor/src/vendor/open-knowledge/**`、`apps/cli/src/connect.ts:134` | 分别服务于知识库文本脱敏与 CLI 认证令牌读取，与终端输出遮蔽无关 |
| 历史归档与系统会话日志 | `.agents/dev/archive/**`、`.agents/system/**` | 按 Issue #28 §4 保留为历史设计变更记录，不纳入护栏扫描 |

---

## 7. 全量单测与 E2E 处置矩阵

### 7.1 单元测试（12 个文件）
- **整文件删除（2）**：`plugins/homecli/test/protected-launch.test.ts`、`plugins/homecli/test/linux-interactive-program.test.ts`。
- **重写 / 更新（10）**：
  1. `plugins/homecli/test/sessions.test.ts`：删 L310-685（10 条 `NativePtyBroker` 用例），重写 L231-308 并新增直传 HC `env`/非 helper `argv`/明文 `output`/重启后 `reopen()` 仍可读/外部 `sessions.output` 不拒读用例；保留其余 500+ 行。
  2. `plugins/homecli/test/tool-exposure.test.ts`：删 L494-516 旧 `environments.preview` / `launchProtected` 断言，补充验证外部工具调用 `launch`/`launchInWorkspace` 传入 `environment` 被拒（`PERMISSION_DENIED`），以及 `sessions.output` 在开放时返回明文、关闭时返回 `CAPABILITY_NOT_EXPOSED`。
  3. `plugins/homecli/test/workbench-motion.test.tsx`：按需要同步 `AgentEnvironmentSettings` 提示与 `LaunchMenu` 内联启动环境选择。
  4. `plugins/automations/test/service.test.ts`：删 L659-824 原生取消用例；重写 L353-657 与 L1102-1160 为直连 HC `env` 交付、明文运行记录、移除 `hasEnv`/`terminalReleasePending`/`release`。
  5. `plugins/automations/test/rule-operations.test.ts`：核对 L458-539 与简化后的 `terminal-environment.ts` 一致。
  6. `apps/cli/test/approved-terminal.test.ts`：重写 L27-294 移除 `launchApprovedShell`/`nativeStatus`/`***` 断言，改为验证 HC `argv` 为目标 shell 且收到 `env`、运行正文含明文 marker（同时保留 CLI `save` 响应、审计日志与 ZIP 导出不含 marker 的断言）。
  7. `apps/engine/test/module-credential-host.test.ts`：重写 L407-532 验证 Windows PowerShell 规则直传 HC `argv` + `env`、明文运行正文、无 `protected-launch-helper.cjs`、保留单次启动幂等与 ZIP 排除。
  8. `apps/engine/test/web-share.test.ts`：清理 L147 标题与 L159 `HUHU_AGENT_PTY_HOST` 桩。
  9. `apps/engine/test/engine.test.ts`：清理 L686 `terminalReleasePending` 引用。
  10. `apps/desktop/test/engine-supervisor.test.ts`：重写 L95-113 验证打包与开发模式永不向 Engine 注入 `HUHU_AGENT_PTY_HOST` 或 `HUHU_PROTECTED_LAUNCH_HELPER`（即使宿主环境已存在），同时保留 `HUHU_CODEX_DISPATCH_HELPER` 与 `HUHU_NODE_BIN`。

### 7.2 E2E 规格与辅助（12 个文件）
- **辅助模块**：`tests/e2e/helpers/launch.ts`（删除 `linuxProtectedPtyEnvironment`）；`tests/e2e/helpers/candidate-package.ts`（将 `agent-pty`/`protected-launch` 存在断言改为**不存在**断言，保留 `codex-dispatch/helper.cjs`）。
- **发行包验证**：`tests/e2e/packaged/packaged.spec.ts`（`start()` 中增加负向断言，保持 6 用例总数）；`tests/e2e/workflows/linux-server-package.spec.ts`（将 `lib/huhu-agent-pty` 从 ELF 列表移除，新增对 `lib/huhu-agent-pty`、`lib/protected-launch-helper.cjs`、`licenses/agent-pty` 及 `bin/huhu` 环境变量的负向断言）。
- **交互与明文验收**：`tests/e2e/agents/linux-environment.spec.ts`（用纯 Node/POSIX 夹具替代 Go 探针，验证无嵌套 `argv`、TTY/键盘/粘贴/无换行/resize/关回显/退出重连、HC + 工作台 + CLI/MCP `sessions.output` 一致明文、Engine 重启重读及工具开/关边界）；`tests/e2e/shell.spec.ts`（L2501-2617 Windows 同步改写）；`tests/e2e/agents/homecli-machines.spec.ts`（L1166-1211 适配内联启动环境选择）。
- **自动化与独立性验收**：`tests/e2e/workflows/automation-linux-environment.spec.ts`（去 `linuxProtectedPtyEnvironment()`，验证明文正文与 `/bin/sh -c` `argv`、幂等与变量轮换）；`tests/e2e/workflows/automation-linux-approval-revoke.spec.ts`（移除 Go/PTY 环境依赖并适配简化后的桌面授权撤销流程）；`tests/e2e/workflows/acceptance.spec.ts`（L1762-1764 明文断言）；`tests/e2e/ssh/independent-runtime.spec.ts`（L29 去 `HUHU_AGENT_PTY_HOST`）。
- **保持原样联测**：`tests/e2e/agents/homecli-candidate.spec.ts`、`tests/e2e/workflows/task-journey.spec.ts`（受控 Codex 联测）。
