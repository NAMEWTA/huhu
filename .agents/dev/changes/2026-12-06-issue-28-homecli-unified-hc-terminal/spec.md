# 行为规格：HomeCLI 统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽

**12 月 10 日 #28 用户定案。** 共享终端只接收普通变量，移除专用凭据启动入口。交互终端和自动化固定命令都不能从凭据库提取变量。已有凭据不复制、不迁移、不删除。普通环境可直接启动、按原程序回显，并在 Engine 重启后按原会话回读。 [决定记录](../2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md)

## 问题

HomeCLI 当前虽由宿主 Herdr Core（HC）托管普通会话与远端机器终端，但在带启动环境的交互会话与带环境变量的自动化 Shell 路径中，仍并存两套额外套壳：Go 实现的内层嵌套 PTY/ConPTY（`native/agent-pty` + `NativePtyBroker`）以及管道输出过滤代理（`ProtectedLaunch` + `protected-launch-helper.cjs`）。这导致：
1. 同一终端路径被割裂为三套启动与状态机，破坏子进程真实 PTY 语义，并强绑 Go 交叉构建链、平台专用二进制和随包许可；
2. 终端输出被流式或二次替换为 `[REDACTED]`/`***`，Engine 重启丢失内存遮蔽表后直接拒读存活会话输出，外部已授权 CLI/MCP 调用亦被 `nativeStatus` 阻断；
3. 桌面工作台被迫维护独立的原生宿主预检与二次确认弹窗（`ProtectedLaunchDialog`）以及专用能力（`environments.preview`、`launchProtected`、`sessions.release`）。

## 目标体验

用户与外部自动化调用者使用 HomeCLI 时，体验与上游 Herdr App 一致：
- **所有 HomeCLI 终端只由 Herdr Core 直接创建和托管**：无论是普通 Shell/Agent、带启动环境的桌面会话、远端机器终端还是无人值守自动化 Shell，HC 直接运行所选程序或正常命令解释器，不存在任何嵌套 PTY/ConPTY 或管道过滤代理。
- **三种凭证与环境使用方式清晰直白**：
  1. **交互输入**：手工键入或粘贴内容直接交付原生 CLI，回显/关回显完全遵从程序本身行为；
  2. **启动环境**：在既有「智能体设置 → 启动环境」中配置普通与本机加密变量，在启动菜单既有「启动选项」中直接选中即启动，无需二次预览/审批弹窗；变量按原值作为目标进程环境变量直传 HC；
  3. **无人值守**：自动化终端规则在执行时解密本机变量并按原值直传 HC 非交互执行，无需人工到场输入。
- **输出读写始终一致可重连**：程序主动回显的文本在直接 HC、HomeCLI 工作台终端及已授权的 CLI/MCP `homecli.sessions.output` 中保持一致明文；保持原 Core 与会话存活时，重启 Engine 后重连仍可读回原输出。
- **独立职责零退化**：WebSocket 实时附着与单写者控制、Space 布局、外部 `hc` worker 发现、受控 Codex 任务派遣与回执、MCP 网关工具开放与会话绑定、以及 SSH 插件独立路径全部继续正常工作。

## 来源与约束

- **权威来源**：[GitHub Issue #28 源快照](source/github-com-NAMEWTA-huhu-28.md)（`NAMEWTA/huhu#28`，ID `I_kwDOVmq61M8AAAABlptjAw`，抓取于 `2026-12-06T13:31:08+08:00`）。
- **关联前序**：承接 `#4`（单一终端后端原则）与 `#19`（HomeCLI 工作台与宿主官方 HC），替代早期关于双层 PTY、保护值不得进入 HC 及输出遮蔽的验收条款；与 `#5`（自动化）及 `#17`（受控任务）联测。
- **架构与决策依据**：[design.md](design.md)、[decisions.md](decisions.md)（D01–D14）、[research.md](research.md)、[reuse.md](reuse.md)。
- **工程约束**：
  - 未发布阶段不做兼容（[AGENTS.md](../../../../AGENTS.md)），直接替换并同批删除所有旧源码、能力、UI、打包脚本、Go 步骤、旧测试与过时许可；
  - 交付范围不放宽：即使开发期主要在 Linux 验证，发布仍须经 CI 产出 Windows x64、macOS Apple Silicon 与 Linux x64 三平台安装包及 Linux 独立 Server 包；
  - 本机执行严守资源硬上限（[AGENTS.md](../../../../AGENTS.md)、[environment.md](../../context/environment.md)）。

---

## 场景与行为契约

### S01 单一 HC 终端后端与禁止嵌套 PTY（D01, D03）
- **条件**：任意 HomeCLI 终端启动场景（本机普通交互、带启动环境交互、远端机器终端、定时/手工/外部批准无人值守自动化 Shell、打包桌面版或 Linux 独立 Server 版）。
- **行为**：发起启动并连接 Herdr Core 执行 `terminal.run`。
- **结果**：
  - 每次执行仅创建一个对应目标的 HC 终端（独立的父、子 worker 各自拥有独立 HC 地址）；
  - HC 实际收到的 `argv` 及运行进程为所选目标程序（如 `codex`、`claude`、`pi`、模板名、Node/用户脚本）或正常命令解释器（默认 Shell、`/bin/sh -c ...`、`powershell.exe ...`），**绝不是** `huhu-agent-pty`、`huhu-agent-pty.exe`、`protected-launch-helper.cjs` 或其他任何内层 PTY/管道代理；
  - 仓库、桌面安装包（Windows/Linux/macOS）与 Linux 独立 Server 包中均不存在 `huhu-agent-pty`、`huhu-agent-pty.exe`、`protected-launch-helper.cjs` 及对应 `HUHU_AGENT_PTY_HOST`、`HUHU_PROTECTED_LAUNCH_HELPER` 环境变量注入。
- **重要边界**：
  - HC 不可用或未就绪时，一律沿用现有 HC 准备/连接/重连流程或返回明确的 HC 不可用错误，**禁止**回退到任何 Huhu 自建 PTY；
  - 保留 `requestId` 索引（`launch-requests/*.json`）、`LaunchReceipt`、进程代次（`sessionGeneration`）与 HC `launchLabels` 对账，以便 RPC 超时或结果未知时找回原进程，不重复拉起第二份终端。

### S02 普通交互与带启动环境的统一启动（D01, D02, D04, D09）
- **条件**：用户已在桌面工作台选择本地或远端 Space，并可选在「智能体设置 → 启动环境」中配置普通变量与本机加密变量（`ModuleCredentials`）。
- **行为**：
  1. 在工作台启动 Shell 或真实交互式 Agent（本地或远端）；
  2. 或在本地启动菜单既有「启动选项」下拉中选中一个已保存的启动环境，直接点击启动（统一调用 `homecli.sessions.launchInWorkspace`，不再经过 `homecli.sessions.environments.preview`、`homecli.sessions.launchProtected` 或独立 `ProtectedLaunchDialog`）。
- **结果**：
  - 终端直接连接 HC `terminal.attach`，正常支持键入、粘贴、无换行提示（raw/unbuffered prompt）、分栏 `resize`、中断（`Ctrl+C` / `interrupt`）、退出、后台继续运行及重新附着；
  - 原生 CLI 自身开启回显时显示回显，密码提示关闭回显时遵从程序自身不回显行为；
  - 若选择了启动环境，Engine 在提交 `terminal.run` 前一次性解密本机变量并与 `ordinary` 及 Agent 默认环境按平台大小写规则合并，作为目标进程 `env` 直传 HC；
  - 启动环境配置页继续通过 `homecli.sessions.environments.{list,save,remove}` 工作，`list` 返回 `{ localAvailable, profiles }`（无 `nativeAvailable`）。
- **重要边界**：
  - 所选启动环境版本过期、provider 不匹配或存在未配置/损坏的本机变量时，提交前明确报错（`VERSION_CONFLICT` / `INVALID_INPUT`）且不创建 HC 终端；
  - `LaunchReceipt`、`launch-requests/*.json` 与前端会话视图中**不持久化或回传**明文变量值；
  - 在关闭 Safe 或未初始化 Safe 的环境下，本机 `ModuleCredentials` 启动环境与终端启动仍可独立运行（不依赖 Safe）；
  - 非桌面调用方（Web 或外部 CLI/MCP）在 `homecli.sessions.launch` / `homecli.sessions.launchInWorkspace` 中传入 `environment` 时，服务端拒绝并返回 `PERMISSION_DENIED`（D04）。

### S03 终端输出明文语义一致与 Engine 重启可重读（D02, D06）
- **条件**：通过手工键入/粘贴，或通过启动环境/自动化环境变量向目标进程传入无敏感性合成标记（例如 `HUHU_SYNTH_...`），目标程序主动将该标记回显到终端输出。
- **行为**：
  1. 分别通过直接 HC（`terminal.read`）、HomeCLI 工作台终端视图与已授权的 CLI/MCP `homecli.sessions.output` 读取该会话输出；
  2. 保持原 Herdr Core 及该终端会话存活，重启 Huhu Engine 后重连并再次读取 `homecli.sessions.output`。
- **结果**：
  - 上述三个入口读取到**完全一致的明文合成标记**，不再出现 `[REDACTED]`、`***` 替换、`"受保护启动的输出仅在原工作区终端可看"` 拒读或 `"引擎重启过：无法确认环境变量值已从输出里抹掉"` 拒读；
  - Engine 重启后，只要原 Core 与会话存活且进程绑定核对通过，`homecli.sessions.output` 按现有行数范围（`1..2000`）正常返回 HC 屏幕与历史文本（`complete: true`）。
- **重要边界**：
  - 继续明确区分**正常退出**（已退出但 HC 终端仍保留输出时仍可读）、**Core 断线**（返回不可核对或连接错误）、**会话对象/进程代次已变化**（`VERSION_CONFLICT`）与**启动结果未知**（`RUN_UNKNOWN`）；
  - 静态边界不受放宽：Vault 文件、CLI `save` 响应、审计日志与 Vault ZIP 导出仍不得包含静态加密变量值。

### S04 自动化无人值守 Shell 执行、幂等对账与变量轮换（D01, D02, D05, D06, D08）
- **条件**：已配置本机变量（`automations.terminal.environment.save`）的自动化终端规则，由定时触发、桌面手工触发，或经桌面批准（`automations.terminal.approval.approve`）后由外部 CLI/MCP 触发（`automations.terminal.external.run`）。
- **行为**：
  1. 执行规则（无人到场交互）；
  2. 以相同 `requestId` / `intentId` 发起重试；
  3. 通过桌面或已授权的 `automations.terminal.external.save` 轮换变量值后发起下一次新执行；
  4. 桌面点击撤销批准（`automations.terminal.approval.revoke`）后尝试再次外部执行。
- **结果**：
  - 规则在指定 Space 目录以 HC 直接启动对应命令解释器（如 `/bin/sh -c ...` 或 `powershell.exe ...`）并传入本次解析的变量，**不经 `native/agent-pty`、`approved-linux-shell.ts` 或 `protected-launch-helper.cjs`**；
  - 无人值守全程无需人工输入；目标进程读到本次变量，退出码正确；运行记录正文完整保存终端明文输出（无 `***` 遮蔽）；
  - 相同请求标识（`autorun-${runId}` / 同 `intentId`）重试只产生**一份** HC 终端运行与运行记录；
  - 轮换变量后下一次执行取得新值且不再包含旧值；
  - 撤销批准后外部 `status`/`save`/`run` 被拒（`PERMISSION_DENIED`）；
  - 不再调用 `homecli.sessions.release`，运行记录不再写入 `terminalReleasePending`，`reconcileTerminals()` 在 Engine 重启后仍能对未终结的 `running`/`unknown` 运行完成对账结算。
- **重要边界**：
  - `automations.terminal.approval.review` 不再返回或依赖 `/bin/sh` ELF 固定的 `executable` 与原生宿主 `unavailableReason`，但继续校验规则版本、Space 目录存在性与身份指纹、变量名集合及配置状态；
  - 若规则变量已清除或目标（命令/Space/目录）发生变化，执行前明确失败并提示需重新配置/重新批准。

### S05 外部 HC Worker 发现与既有会话重附着（D01, D10）
- **条件**：同一宿主 Herdr Core 中存在通过外部 `hc run` 直接启动的终端 worker，以及 HomeCLI 既有已创建的活跃会话。
- **行为**：在工作台刷新/列出活跃会话、发现外部 worker 并附着终端；或在工作台收起分栏后重新附着既有会话。
- **结果**：
  - 外部 `hc` worker 继续由 `workbench-agents.ts` 发现并按同机最深目录归属 Space 或「未归类」；
  - 既有会话继续按原 `ProcessBinding` 与 `sessionGeneration` 附着，单写者输入租约与 `WorkspaceCloseDialog` 任务/子终端关闭保护语义不变。

### S06 受控 Codex 任务派遣与回执保留（D10）
- **条件**：Tasks 派发受控 Codex 任务（`#17` 路径），包括开发态与打包态桌面/Server 环境。
- **行为**：派发任务、接收受控 provider 接受/提问/回答、停止运行与对账任务回执。
- **结果**：
  - `codex-dispatch.ts` + `codex-dispatch-helper.cjs`（及打包态注入的 `HUHU_CODEX_DISPATCH_HELPER`、`HUHU_NODE_BIN` 与 `sessions.ts` 中 `ELECTRON_RUN_AS_NODE: "1"`）完整保留并正常工作；
  - 受控派遣继续拒绝额外 `env` / `environment` 注入；受控 Codex `app-server` stdio 通信、HMAC 签名回执、rollout 校验与任务作用域短时 MCP bearer 均无回归。

### S07 MCP 网关与外部工具权限边界保持不变（D04, D10）
- **条件**：分别在 Gateway 工具开放配置中将目标能力设为**已开放**与**未开放**（`homecli.sessions.output`、`homecli.sessions.launch`、`homecli.sessions.launchInWorkspace`、`automations.terminal.external.*`）。
- **行为**：外部 CLI / MCP 客户端分别在已开放与未开放状态下调用上述能力，并尝试携带错误 `spaceId`/`generation` 或在 `launch` 中携带 `environment`。
- **结果**：
  - 工具**未开放**时，Dispatcher 返回 `CAPABILITY_NOT_EXPOSED`；
  - 工具**已开放**时：`homecli.sessions.output` 校验 `checkedSession(binding)` 后直接返回明文输出，跨 Space 或过期 `generation` 仍被拒；
  - 外部调用方传入 `environment` 给 `launch` / `launchInWorkspace` 始终返回 `PERMISSION_DENIED`；
  - 已删除的 `homecli.sessions.environments.preview`、`homecli.sessions.launchProtected`、`homecli.sessions.release` 不再出现在能力清单或 MCP 工具目录中。

### S08 界面、CLI、MCP 与产品文档收拢（D03, D09, D11）
- **条件**：用户打开工作台 HomeCLI 启动菜单、智能体设置、自动化外部授权弹窗，或阅读 `README.md`、`docs/mcp.md` 及通过 `huhu --skill` / Vault 同步获取 `huhu-guide`。
- **行为**：浏览与操作上述界面和文档。
- **结果**：
  - 工作台不再出现 `"使用启动环境…"` 按钮、`ProtectedLaunchDialog` 弹窗、原生受保护宿主缺失提示，也不再在自动化授权弹窗出现 Linux `sh` ELF 解释器校验提示；
  - `LaunchMenu` 的「启动选项」中可直接选择已配置的启动环境；
  - `README.md` 移除 Go 1.26 前置、`native/agent-pty/build.sh` 与 `native/` 目录条目；
  - `docs/mcp.md` 与 `skills/huhu-guide/`（`SKILL.md`、`references/cli.md`、`references/mcp.md`）清晰说明**交互输入、启动环境、无人值守**三种方式、明文终端语义与 MCP 网关边界；
  - `docs/upstream/ledger.md` 与重新生成的 `THIRD_PARTY_NOTICES.md` 移除 `R-86` 与 Go / `creack/pty` / `x/sys` / `x/term` 条目，同时保留所有仍在使用的依赖许可。

### S09 完整交付链清理与打包实启（D03, D10, D11, D13）
- **条件**：在完全移除 `native/agent-pty/`、未安装 Go 且未设置 `HUHU_AGENT_PTY_HOST` / `HUHU_PROTECTED_LAUNCH_HELPER` 的环境中执行 lint、构建、桌面打包、Linux Server 打包与 CI 工作流。
- **行为**：构建并启动打包桌面版与 Linux 独立 Server 包，检查包内目录及脚本。
- **结果**：
  - `apps/desktop/electron-builder.yml`、`before-pack.cjs`、`engine-supervisor.ts`、`resources/bin/huhu`、`apps/server/scripts/package.mjs`、`apps/server/bin/huhu`、`knip.json` 与 `.github/workflows/{ci,release,preview-platforms}.yml` 均无 `agent-pty` / `protected-launch-helper` / Go 构建步骤；
  - `apps/desktop/scripts/after-pack.cjs` 在打包产物中若发现 `resources/agent-pty` 或 `resources/protected-launch` 则立即报错中止；
  - 桌面包与 Linux Server 包均成功构建、通过负向包内容断言并各完成至少一次真实启动运行；
  - Windows / macOS / Linux 三平台 CI 均顺利产出安装包，且 Windows 与 Linux 发行包核对均不含 `huhu-agent-pty`、`huhu-agent-pty.exe` 或 `protected-launch-helper.cjs`。

### S10 限定范围的架构回归护栏（D12）
- **条件**：运行 `pnpm lint` 与 `pnpm test`。
- **行为**：对当前干净代码库执行检查，并在测试夹具中分别注入违规回归（新增 `native/agent-pty/`、在 `plugins/homecli` 导入 `node-pty`、在引擎使用 `HUHU_AGENT_PTY_HOST` 或以 `huhu-agent-pty` 作为 `terminal.run` `argv[0]`、在打包配置中重新引用 `protected-launch-helper`）以及合法无关用例（`packages/vault` 的 `koffi`、`plugins/ssh` 的 `ssh2`、`codex-dispatch-helper.cjs`、`.agents/dev/archive/` 归档文本）。
- **结果**：
  - 当前干净仓库全部通过；
  - 每一项违规回归均被对应护栏稳定拦截（并经规则删除反证证明有效）；
  - 所有合法无关目录与保留依赖均**零误报**。

---

## 验收

以下条目与 [Issue #28 验收标准](source/github-com-NAMEWTA-huhu-28.md) 一一对应，每项均须给出真实运行或制品证据：

- [ ] **A1（能证明没有嵌套）**：检查 Windows 与 Linux 实际发行构建包内容，确认均不含 `huhu-agent-pty`、`huhu-agent-pty.exe`、`protected-launch-helper.cjs`、`agent-pty/`、`protected-launch/` 及对应环境变量注入；对普通交互、带环境交互和无人值守 Shell 三条路径记录 HC 实际收到的 `argv` 及运行进程，确认均为所选目标程序或正常命令解释器（仅统计一次 `terminal.run` 不算通过）。
- [ ] **A2（普通交互可用）**：从 HomeCLI 启动 Shell 与真实交互式 Agent（覆盖已支持的本地与远端路径），验证键入、粘贴、无换行提示、分栏 `resize`、中断、退出、后台继续运行及重新附着，且原生 CLI 自身启用或关闭的回显按原行为呈现。
- [ ] **A3（明文语义一致与重启重读）**：使用无敏感合成字符串分别验证手工输入与启动环境；当测试程序主动回显该值时，直接 HC、HomeCLI 终端与已授权 CLI/MCP `homecli.sessions.output` 读到相同明文；保持原 Core 及会话存活、重启 Engine 后重连再次调用 `homecli.sessions.output` 仍读回同一段输出；所有旧 `***`、保护宿主拒读和失表拒读断言已更新。
- [ ] **A4（自动化无人值守）**：已配置变量的规则在目标目录非交互执行，目标进程读到本次配置，输出（明文）、退出码与运行记录正确；用相同请求标识（`requestId` / `intentId`）重试只产生一份运行；轮换变量后下次执行取得更新后的值。
- [ ] **A5（业务会话、受控任务与网关边界）**：外部 `hc` worker 可被工作台发现；既有会话按原绑定附着；受控 Codex 的 provider 接受、答复、停止与任务回执均可核对；分别验证工具**已开放**与**未开放**两种情况及外部调用方传入 `environment` 被拒，确认未扩大外部工具权限范围。
- [ ] **A6（没有残留依赖且实包启动通过）**：在无 `native/agent-pty`、无 `HUHU_AGENT_PTY_HOST` / `HUHU_PROTECTED_LAUNCH_HELPER` 的环境下，`pnpm lint`（含架构回归护栏与规则反证）、`pnpm knip`、逐包串行 `typecheck`、`node .agents/skills/dev-formal-verify-huhu-domains/check.mjs`、全量单测、全量 E2E 通过；原先“包里必须有 helper”的断言已改为验证其不存在，且实际从桌面包与 Linux Server 包各启动并验证一次。
- [ ] **A7（Issue #28 强制交付四项证据齐全）**：在根 `evidence.md` 随交付一并附上：① Windows/Linux 包内容核对结果；② HC 实际启动目标（`argv` 与进程）证据；③ 一次真实交互会话结果；④ 一次真实无人值守自动化运行结果。

---

## 实现决定

架构形态、调用者接口、替代方案比较、接受的权衡与护栏细节见权威设计文档 [design.md](design.md) 与 [decisions.md](decisions.md)，摘要如下：
- **模块所有权**：`launch-environment.ts` 拥有启动环境配置与 `resolveEnv`；`sessions.ts` 拥有单一 HC 终端生命周期与重启对账；`automations/src/engine/terminal-environment.ts` 拥有规则本机加密变量与桌面审批并通过 `homecliTerminal` 内部直连服务提交 HC；`codex-dispatch.ts` 独立拥有受控 Codex 协议。
- **能力契约变更**：删除 `homecli.sessions.environments.preview`、`homecli.sessions.launchProtected`、`homecli.sessions.release`；`homecli.sessions.environments.list` 移除 `nativeAvailable`；`homecli.sessions.launch` 与 `homecli.sessions.launchInWorkspace` 新增可选桌面专用 `environment: { id, revision }`；`automations.terminal.approval.review` 移除 `executable` 与 `unavailableReason`。
- **可推迟到实施时决定的局部细节**：`sessions.ts` 内平台环境变量大小写合并函数的内部实现组织、Node/POSIX 探针脚本的文件存放位置（`tests/e2e/helpers/` 或 `tests/e2e/agents/`）、`LaunchMenu.tsx` 下拉选项的禁用文案细节（符合既有简洁中文风格即可）。

---

## 验证决定

- **真实入口与静态检查分工**：
  - **静态与结构验证**（仅证明无违规引用、无类型/依赖死代码、能力清单完整，不替代运行行为）：
    - `pnpm lint`（覆盖 `oxlint`、`scripts/check-lint-rules.mjs`、`scripts/check-homecli-terminal-boundary.mjs` 等）；
    - `pnpm knip`；
    - 逐包串行 `typecheck`（禁止并行根 `pnpm typecheck`，遵循 [AGENTS.md](../../../../AGENTS.md)）；
    - `node --test scripts/check-homecli-terminal-boundary.test.mjs`；
    - `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs`（核对删去 2 项能力后的 `huhu-plugin.json` 注册清单与自动化不变量）。
  - **单元与集成行为验证**：
    - 开发阶段实施者按单文件串行执行定向 Vitest（`pnpm exec vitest run <测试文件>`）；
    - 最终验收由 Lead 串行执行全量 `pnpm test`（`maxWorkers <= 3`）及模拟 CI 无开发机 PATH 的干净环境复测（见 [发布陷阱](../../notes/errors/release-and-acceptance-pitfalls.md)）。
  - **真实应用、HC 与发行包 E2E 验证**（由 Lead 串行执行，Playwright `workers: 1`，同时设置 `HUHU_CODEX_DISPATCH_BIN` 与 `HUHU_HOMECLI_HC_BIN`）：
    - `tests/e2e/agents/linux-environment.spec.ts`（零 Go 依赖，覆盖 A1/A2/A3/A5）；
    - `tests/e2e/workflows/automation-linux-environment.spec.ts` 与 `automation-linux-approval-revoke.spec.ts`（覆盖 A1/A4/A5）；
    - `tests/e2e/agents/homecli-machines.spec.ts`、`homecli-candidate.spec.ts`、`workflows/task-journey.spec.ts`、`ssh/independent-runtime.spec.ts`（覆盖 A2/A5）；
    - 桌面打包 + `scripts/accept-linux-candidate.sh`（`package`、`rule`、`native`、`homecli`、`tasks` 等模式）与 Linux Server 打包 + `tests/e2e/workflows/linux-server-package.spec.ts`（覆盖 A1/A6/A7）。
- **证据留存**：实施与测试日志/原始输出写项目根 `temp/dev/2026-12-06-issue-28-homecli-unified-hc-terminal/`；单票验收报告写入本 Change 的 `evidences/<NN>-<slug>.md`；最终整体验收报告写本 Change 根 `evidence.md`。
- **环境限制（严禁将未运行项记为通过）**：
  - 本机 `wta-ubuntu`（Linux x86_64）无法直接运行 Windows / macOS 实机 Electron E2E（如 `tests/e2e/shell.spec.ts:2501` 与 `acceptance.spec.ts:1708` 的 Windows 分支）；Windows 与 macOS 的打包产出、包内不含 `huhu-agent-pty.exe`/`protected-launch/helper.cjs` 核对及 `packaged.spec.ts` 包内验收须由 GitHub Actions CI（`ci.yml` / `preview-platforms.yml` / `release.yml`）实际运行并回读制品清单与日志确认。

---

## UI（适用范围）

本单**不引入任何新页面、新面板、新抽屉或新样式规范**（D09）：
- 删除 `plugins/homecli/src/ui/ProtectedLaunchDialog.tsx` 与 `LaunchMenu.tsx` 的 `"使用启动环境…"` 按钮；
- 在 `LaunchMenu.tsx` 既有 `<details className="hu-form-advanced">`（“启动选项”）中按既有“目标工作树”“打开位置”“目标机模板”的字段排列，使用 `@huhu/ui` 的 `Select` 提供“启动环境”选择，保留字段名、标签、选中值与禁用语义；
- 保留 `AgentEnvironmentSettings.tsx` 作为现有启动环境配置入口并补充一句简短的行为说明提示；
- 简化 `plugins/automations/src/ui/TerminalApproval.tsx`，去除 `executable` 与 `unavailableReason`；
- 涉及 TSX 改动时遵循 `zh-modern-web-guidance` 与无障碍表单标签规范（标签关联到核心 Select 渲染的表单控件）。无需独立 HTML 确认原型。

---

## 上线与交付边界

- **发布制品**：通过 CI 完整产出 Windows x64、macOS Apple Silicon、Linux x64 三平台桌面安装包与 Linux 独立 Server 安装包；各平台 CI 均不安装 Go 工具链。
- **收尾同步**：合并推送至 `origin/main` 并核对三平台 CI 制品后，更新 `.agents/dev/notes/`（`index.md`、`context/agent-launch.md`、`context/tasks-and-automations.md`、`context/mcp-gateway.md`）与 `.agents/dev/context/environment.md`，并按 `dev-huhu-mode` 通过 `dev-archive` 归档本 Change 及清理临时分支与 worktree。

---

## 范围之外

- 不做任何旧协议、旧能力、旧环境变量或 `***` 遮蔽开关的向后兼容；
- 不重构 `codex-dispatch-helper.cjs` 受控 Codex provider 协议、不改动 `plugins/ssh` 或 `plugins/safe`；
- 不移除 `ModuleCredentials` 静态本机加密存储、不改变 Vault 文件/ZIP 导出不含密钥的边界；
- 不清理与嵌套 PTY 无关的 `plugins/automations` 历史 `envRefs` / `legacyEnvironment` 字段或 `optionalDeps: ["safe"]`（避免扩大改动面）；
- 不改变 `packages/herdr-client/` 传输层或 `plugins/homecli/src/engine/terminal-bridge.ts` 帧桥接逻辑。

---

## 现状证据

所有代码指针均观察于 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`（`2026-12-06`），完整清单见 [research.md](research.md)；实施前复核最新代码：

- **自建嵌套 PTY（待删）**：`native/agent-pty/`（34 文件，`console_linux.go:59`、`console_windows.go:49`）、`plugins/homecli/src/engine/{native-pty.ts, linux-interactive-program.ts, interactive-environment.ts}`、`plugins/automations/src/engine/approved-linux-shell.ts`。
- **管道保护代理与二次遮蔽（待删）**：`plugins/homecli/src/engine/{protected-launch.ts, protected-launch-helper.cjs}`、`plugins/homecli/src/shared/shell.ts:11-14`（`redactSecrets`）、`plugins/homecli/src/engine/sessions.ts:833-841, 913-914, 1736-1799`、`plugins/homecli/src/engine/index.ts:524-550`。
- **合约与内核（待简）**：`packages/contracts/src/execution-receipt.ts:37`（`AgentProtectedDirectory`）、`packages/contracts/src/kinds/automation.ts:80`（`terminalReleasePending`）、`packages/kernel/src/permissions.ts:24`（`homecli.sessions.release`）、`plugins/homecli/huhu-plugin.json:29,77`。
- **UI 与文档（待简/待更）**：`plugins/homecli/src/ui/{ProtectedLaunchDialog.tsx, LaunchMenu.tsx, HomecliModule.tsx, AgentEnvironmentSettings.tsx, HomecliSettingsPage.tsx}`、`plugins/automations/src/ui/TerminalApproval.tsx`、`README.md:53,60,80`、`docs/mcp.md:19-40`、`skills/huhu-guide/`、`docs/upstream/ledger.md:55,183-185`、`THIRD_PARTY_NOTICES.md:489,617-619`。
- **打包、启动器与 CI（待清）**：`apps/desktop/{electron-builder.yml, scripts/before-pack.cjs, scripts/after-pack.cjs, src/main/engine-supervisor.ts, resources/bin/huhu}`、`apps/server/{scripts/package.mjs, bin/huhu}`、`knip.json:10,34`、`.github/workflows/{ci.yml, release.yml, preview-platforms.yml}`、`scripts/accept-linux-candidate.sh`。
- **保留边界**：`packages/herdr-client/src/client.ts:300-395`、`plugins/homecli/src/engine/{terminal-bridge.ts, workbench-agents.ts, hc-machines.ts, codex-dispatch.ts, codex-dispatch-helper.cjs}`、`apps/engine/src/boot.ts:790-796`。
