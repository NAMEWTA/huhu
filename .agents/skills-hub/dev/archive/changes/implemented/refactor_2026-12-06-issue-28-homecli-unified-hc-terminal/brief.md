# 需求简报：HomeCLI 统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽

> 本 Change 遵循未发布阶段“不做任何兼容”原则（[AGENTS.md](../../../../../../../AGENTS.md)）与 Huhu 工程方式（`dev-huhu-mode`）。当前处于方案与实施规划收敛阶段，尚未开展生产代码实施。

## 用户目标

将 HomeCLI 彻底收敛为 **Herdr Core（HC）的单一终端工作台前端（对齐上游 Herdr App 角色）**：

- **单一终端后端**：HomeCLI 管理的全部本机、远端、普通交互、带启动环境与无人值守自动化终端会话，一律直接由 HC 创建、持有和管理；彻底删除 Huhu 自建的第二层嵌套 PTY / ConPTY（`native/agent-pty`、`NativePtyBroker`）及另一条管道过滤代理（`ProtectedLaunch` / `protected-launch-helper.cjs`）。
- **原生明文终端语义**：交互时手工键入或粘贴内容直接交付原生 CLI；启动环境与无人值守规则在执行时将配置变量按原值作为目标进程 `env` 传给 HC；终端显示、HC 屏幕/历史、已授权 CLI/MCP `homecli.sessions.output`（含 Engine 重启后对存活会话的重读）均返回一致的原生文本，移除 `***` / `[REDACTED]` 遮蔽与遮蔽相关的拒读逻辑。
- **完整交付链收拢与防回归**：同步移除 UI 专用保护启动弹窗与预检、冗余能力（`environments.preview` / `launchProtected` / `sessions.release`）、桌面与 Linux Server 打包中的 helper 复制及环境变量注入、CI 中的 Go 构建链与随包许可条目，并补齐限定于 HomeCLI 实现与交付链的架构回归检查。
- **交付终点**：完成全仓重构、实机/打包验收、Windows/Linux 发行包内容核对与三平台 CI 构建（交付范围不放宽）。当前请求止于形成完整 Change 文档（`source/`、`brief.md`、`research.md`、`reuse.md`、`design.md`、`decisions.md`、`spec.md`、`plan.md` 与逐张 `tasks/*.md`），D01–D14 已定，生产实施按父编排另行启动。

## 来源与已有决定

| 来源 | 版本 / 时间 | 相关事实或用户决定 |
| --- | --- | --- |
| [GitHub Issue #28 原文快照](source/github-com-NAMEWTA-huhu-28.md)（`https://github.com/NAMEWTA/huhu/issues/28`，ID `I_kwDOVmq61M8AAAABlptjAw`） | `2026-12-06T03:44:17Z`；抓取于 `2026-12-06T13:31:08+08:00`（0 条评论） | 确立核心产品决定：HC 为唯一终端后端、严禁双层 PTY/ConPTY、接受原生明文 I/O 及 HC 屏幕/历史/重启状态保存 `env`、保留受控 Codex `app-server` 协议与 MCP 网关/SSH 独立职责、清理全交付链并增设架构回归检查 |
| 关联前序 Issue `#4` / `#19` / `#5` / `#17` | `CLOSED`（2026-12-06 核对元数据） | `#4` 确立单一终端后端原则、`#19` 确立宿主官方 HC 与 HomeCLI 工作台设计、`#5` 与 `#17` 为自动化与受控任务联测基线；本单替代早期双层 PTY、启动保护值不入 HC 及终端回显遮蔽验收条款 |
| 仓库代码基线 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602` | `2026-12-06` 实地只读勘察 | 与 Issue #28 固定代码指针完全一致，详细证据见 [research.md](research.md) |
| 上游参考 `herdr-app@a5b0c750` & `herdr-core@f3add5ce`（及本地 `temp/sources/herdr-app-latest@f1669660`、`herdr-core-latest@779b8639`） | `2026-12-06` 核对 | `herdr-app` 通过 `hc connect` + 帧协议直接调用 `terminal.run`/`terminal.attach`；`herdr-core` 直接合并 `p.env` 启动目标进程并将 `terminal.restart_env = p.env` 写入本地状态（RPC 公开响应由 `PRIVATE` 过滤不回传） |
| 项目总指令与工程偏好（[AGENTS.md](../../../../../../../AGENTS.md)、`dev-huhu-mode`） | 现行规则 | 未发布阶段零兼容直接替换并同批删旧；不因放宽开发验证而放宽三平台发包交付；严守本机资源硬上限（最多 4 worktree / 7 会话 / 1 重负载） |

- 正式行为规格：[spec.md](spec.md)
- 调研与全仓影响清单：[research.md](research.md)
- 复用与上游对照台账：[reuse.md](reuse.md)
- 架构设计与防回归护栏：[design.md](design.md)
- 架构与边界决策台账：[decisions.md](decisions.md)
- 实施计划与任务图：[plan.md](plan.md)

## 当前事实

经对 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602` 全仓只读勘察（详见 [research.md](research.md)）：

1. **两套冗余终端套壳并存**：
   - `native/agent-pty/`（34 个文件 / 4,777 行 Go 代码与测试脚本，依赖 `creack/pty`、`x/sys`、`x/term`）在 Linux 调用 `pty.Open()`、Windows 调用 `CreatePseudoConsole()`，经 `plugins/homecli/src/engine/native-pty.ts`（`NativePtyBroker`）、`linux-interactive-program.ts`、`interactive-environment.ts` 与 `plugins/automations/src/engine/approved-linux-shell.ts` 在 HC 终端内再套一层 PTY 并遮蔽回显。
   - `plugins/homecli/src/engine/protected-launch.ts` + `protected-launch-helper.cjs` 在非 native 的 Shell + env 启动路径（Windows 自动化与非批准 `sh` 规则）上开本地环回 TCP 一次性票据，再用 `stdio: ["inherit", "pipe", "pipe"]` 管道包裹子进程并把输出替换为 `***`（破坏真实 PTY 语义，Windows 下还多套一层 `powershell.exe -EncodedCommand`）。
2. **输出读取与清理状态机耦合遮蔽**：
   - `plugins/homecli/src/engine/index.ts:528` 外部 `homecli.sessions.output` 因 `nativeStatus` 直接拒读并返回占位文案；`sessions.ts:1743` 在 `hasEnv` 且 Engine 重启丢失内存 `this.secrets` 后拒读；`sessions.ts:1747` 调用 `redactSecrets` 做二次 `***` 脱敏。
   - `homecli.sessions.release`、`AutomationRunFrontmatter.terminalReleasePending`、`Session.hasEnv`、`LaunchAttempt.nativeStatus/nativeConsumed/nativeCleanup` 与 `AgentProtectedDirectory` 全部仅服务于上述遮蔽/原生宿主清理流程。
3. **无须新增 UI 布局，仅需删减与复用既有表单项**：
   - `AgentEnvironmentSettings.tsx`（位于 `HomecliSettingsPage.tsx:134`）不依赖 `nativeAvailable`，仅依赖 `ModuleCredentials` 静态本机加密，保留作为既有启动环境配置入口。
   - `ProtectedLaunchDialog.tsx` 是唯一承载 `nativeAvailable` 预检、两步预览与 `approval` 确认仪式的 UI；移除它并在 `LaunchMenu.tsx` 既有 `<details className="hu-form-advanced">`（“启动选项”）内在现有 `.homecli-launch-field` 布局中使用 `@huhu/ui` 的 Select选择启动环境即可，零新增页面、抽屉或自定义 CSS 规则。
   - `plugins/automations/src/ui/TerminalApproval.tsx` 仅需移除来自 `/bin/sh` ELF 固定与原生宿主检查的 `executable` / `unavailableReason` 展示，保留桌面外部授权审批与撤销流程。
4. **必须保持原样且与本单独立的边界清晰**：
   - `packages/herdr-client/`、`plugins/homecli/src/engine/terminal-bridge.ts`（WS 桥与单写者租约）、`workbench-agents.ts`（外部 `hc` worker 发现）、`hc-machines.ts` / `target-workspaces.ts`（远端机器直连 HC）、`codex-dispatch.ts` + `codex-dispatch-helper.cjs`（Tasks 受控 Codex `app-server` stdio 协议，打包环境仍需 `ELECTRON_RUN_AS_NODE=1`）、`packages/kernel/src/credentials/`（`ModuleCredentials` 静态加密存储）、MCP 网关工具开放与 `checkedSession(binding)`、`plugins/ssh/` 与 `plugins/safe/`（零交叉依赖）、以及 `WorkspaceCloseDialog.tsx` 的任务/子终端关闭保护，均与嵌套 PTY 无关且须完整保留。
5. **Go 工具链零其余消费者**：
   - 全仓除 `native/agent-pty/` 外没有任何 `.go`、`go.mod`、`go.sum` 文件；`.github/workflows/{ci,release,preview-platforms}.yml` 中的 `actions/setup-go` 与 `go mod download`、`docs/upstream/ledger.md` L183-185 及 `THIRD_PARTY_NOTICES.md` 中的 Go / `creack/pty` / `x/sys` / `x/term` 均无其他消费者。

## 范围与非目标

### 本次范围
- 删除 `native/agent-pty/` 全部文件与构建/校验脚本，及 HomeCLI/Automations 中仅供双层 PTY、管道保护代理与输出遮蔽使用的源码、能力、字段、UI 弹窗和旧测试。
- 统一本机、远端、普通交互、带启动环境、无人值守自动化和重启恢复的 HC `terminal.run` / `terminal.attach` / `terminal.read` 路径，保留 `requestId`、进程代次、`launchLabels` 与重启对账。
- 统一 `homecli.sessions.output` 为明文透传（受 Gateway 开放与 `checkedSession(binding)` 约束），移除 `nativeStatus` 拒读与重启失表拒读。
- 更新工作台启动菜单与自动化审批弹窗、`README.md`、`docs/mcp.md`、`skills/huhu-guide/`、`docs/upstream/ledger.md` 与 `THIRD_PARTY_NOTICES.md`。
- 清理桌面打包（`electron-builder.yml`、`before-pack.cjs`、`after-pack.cjs`、`engine-supervisor.ts`、`resources/bin/huhu`）、Linux Server 打包（`package.mjs`、`bin/huhu`）、`knip.json`、CI/Release/Preview 工作流与 `scripts/accept-linux-candidate.sh`。
- 新增限定于 HomeCLI 实现与交付链的两层架构回归护栏（`oxlint` 规则 + `scripts/check-homecli-terminal-boundary.mjs` 及对应单测/反证测试）。
- 重写受影响单测与 Playwright E2E，并按 Issue #28 交付清单产出实机与发行包验收证据。

### 明确非目标
- **不做历史兼容**：不保留 `homecli.sessions.launchProtected`、`homecli.sessions.environments.preview`、`homecli.sessions.release`、`HUHU_AGENT_PTY_HOST`、`HUHU_PROTECTED_LAUNCH_HELPER` 或旧 `***` 兼容开关。
- **不改动独立边界**：不修改 `codex-dispatch-helper.cjs` 受控 Codex provider 协议、不放宽 MCP 网关工具开放与会话绑定边界、不改动 `plugins/ssh`（独立 `ssh2` 层）与 `plugins/safe`、不移除 `packages/vault` 的 `koffi` 依赖或 `ModuleCredentials` 本机静态凭据加密。
- **不做额外 UI 视觉重设计或独立交互原型**：本单不引入任何新页面、新面板或新交互布局（仅删除原生宿主专用弹窗/预检并复用 `LaunchMenu` 现有表单控件样式），按 `dev-workflow` 与 `dev-spec` 规则无须构建独立 HTML 确认原型。
- **不越权清理无关遗留**：`plugins/automations` 中历史 `envRefs` / `legacyEnvironment` 标记与 `optionalDeps: ["safe"]` 在本票内按边界移交；旧规则字段由 #24 06/07 核对并随旧规则删除，Safe 的可选依赖由实际调用点决定。

## 成功条件

完整行为契约与验收清单由 [spec.md](spec.md) 维护，核心交付判据对应 Issue #28 六大验收标准：

1. **证明无嵌套**：Windows / Linux 发行构建均不含 `huhu-agent-pty`、`huhu-agent-pty.exe`、`protected-launch-helper.cjs` 及对应环境变量注入；普通交互、带环境交互、无人值守 Shell 的 HC `terminal.run` 实际 `argv` 均为所选目标程序或正常命令解释器。
2. **普通交互完整可用**：本地与远端路径启动 Shell 及交互式 Agent，键入、粘贴、无换行提示、分栏 resize、中断、退出、后台运行与重连附着均正常，原生 CLI 的回显/关回显行为原样呈现。
3. **明文语义一致**：无敏感合成字符串经手工输入与启动环境验证，直接 HC、HomeCLI 终端与已授权 CLI/MCP `sessions.output` 读到完全一致明文；保持 Core 与会话存活重启 Engine 后仍可读回同一段输出。
4. **自动化无人值守成立**：已配置变量的规则在目标目录非交互执行，目标进程读到本次配置，输出/退出码/运行记录正确；同 `requestId`/`intentId` 重试只产生一份运行；更新变量后下次执行取得新值。
5. **业务会话、受控任务与网关边界无回归**：外部 `hc` worker 可被发现、既有会话按原绑定附着、受控 Codex 派遣/问答/停止/回执正常、MCP 工具开放与未开放行为边界严守（无权限扩大）。
6. **无残留依赖且护栏有效**：移除 helper 与 Go 工具链后全量单测、lint、架构护栏（含反证测试）、类型检查、领域不变量检查、桌面与 Linux Server 打包及实包启动均通过，并交付 Windows/Linux 包内容核对、HC 实际启动目标、交互会话与无人值守运行四项证据。

## 待决问题

无阻塞规划或实施的产品级待决问题。Issue #28 正文已锁定全部产品取舍；实现级关键边界（如外部工具调用 `launch`/`launchInWorkspace` 传入 `environment` 时的权限防扩张约束、彻底删除 `homecli.sessions.release`、`accept-linux-candidate.sh` 的 `native` 模式改造与 `preview-platforms.yml` `[5, 1, 0, 0]` 计数对齐）均已结合代码事实在 [design.md](design.md) 与 [decisions.md](decisions.md) 明确收敛。
