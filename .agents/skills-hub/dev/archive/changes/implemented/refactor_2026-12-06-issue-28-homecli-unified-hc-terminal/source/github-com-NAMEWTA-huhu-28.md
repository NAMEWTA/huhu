# 【HomeCLI 架构重构】统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽

## 来源与抓取范围

- 平台类型与实例：GitHub Issues（`https://github.com`）
- 账号、工作区及项目或仓库：`NAMEWTA/huhu`（主分支 `main`）
- 原生报告 ID 与编号：`I_kwDOVmq61M8AAAABlptjAw`（Issue `#28`）
- 原生引用：`https://github.com/NAMEWTA/huhu/issues/28`
- 作者与来源更新时间：`NAMEWTA`（Anner，ID `MDQ6VXNlcjY3NDAwNjg3`）；创建时间 `2026-12-06T03:44:17Z`，来源更新时间 `2026-12-06T03:44:17Z`
- 来源状态与关联对象：`OPEN`，标签：`enhancement`；正文引用关联单：`#4`（单一终端后端原则）、`#19`（HomeCLI 工作台设计）、`#5`（自动化联测）、`#17`（受控任务联测）；正文代码基线固定在 `main · b2b1352bc76212720dec2f827bd1ed6a25b6e602`
- 抓取时间：`2026-12-06T13:31:08+08:00`（经 `gh issue view 28 --repo NAMEWTA/huhu --json number,id,title,state,labels,url,author,createdAt,updatedAt,body,comments` 抓取）
- 完整度：已完整取得 Issue 正文、元数据与评论数组（共 0 条评论）；未包含图片或二进制附件
- 所属 Change 与当前契约：`.agents/dev/changes/2026-12-06-issue-28-homecli-unified-hc-terminal/`；本文件为只读源快照，现行行为契约见 [spec.md](../spec.md)，实施计划见 [plan.md](../plan.md)

## 原始正文

## 产品决定

HomeCLI 在 Huhu 中承担 Herdr App 的角色。用户在工作台选择机器、Space、标签或分栏，运行本机或远程的 Shell、Codex、Claude、Pi 等程序；实际终端由 Herdr Core（HC）创建、持有和管理。**所有由 HomeCLI 管理的终端会话，唯一的终端后端都是 HC。严禁 HomeCLI 在 HC 会话内再分配、嵌套或托管第二层 PTY / ConPTY。** 普通启动、带启动环境、自动化、打包版本和异常回退均适用。

用户明确接受原生终端的输入输出语义。手工键入或粘贴的内容，包括密钥，按原生 CLI 的输入方式交付。需要在启动时提供的值，可以按原值作为目标进程的环境变量交给 HC。程序实际输出了什么，终端就显示什么；程序自己的密码提示关闭回显时，沿用它的行为。Huhu 无需在这条路径增加保护代理、内容遮蔽或专门的启动确认流程。程序回显的值可能出现在 HC 屏幕和历史里，显式传入 HC 的环境变量也可能随重启状态保存，本次产品决定接受这一行为。[上游 Herdr App 连接 HC 的实现](https://github.com/herdrdev/herdr-app/blob/a5b0c75000d0c23e2afbc55d096daf085b7a4982/src/hc.rs#L359-L377) · [HC 处理启动环境](https://github.com/herdrdev/herdr-core/blob/f3add5ce398b95eaf4fc84f7413bf8faa14a26dd/crates/herdr-core/src/api/run.rs#L185-L201)

本单承接 #4 的单一终端后端原则和 #19 的 HomeCLI 工作台设计，替代早期针对双层 PTY、启动保护值不得进入 HC 以及必须遮蔽终端回显的验收条款。自动化和受控任务分别与 #5、#17 联测。以下代码定位固定在 [main · b2b1352](https://github.com/NAMEWTA/huhu/commit/b2b1352bc76212720dec2f827bd1ed6a25b6e602)。

## 当前实现与改动位置

| 位置 | 当前行为 | 本次要求 |
| --- | --- | --- |
| 普通会话与远程机器 | 本机会话和目标机终端已有 HC `terminal.run` 路径；工作台以 `terminal.attach` 连接。[本机启动](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/sessions.ts#L927-L942) · [目标机启动](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/hc-machines.ts#L496-L510) · [附着](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/packages/herdr-client/src/client.ts#L300-L333) | 复用已有 HC 客户端、完整终端地址、会话绑定和连接恢复。工作台继续负责显示、输入、选择 Space 和布局。 |
| 自建内层终端 | Linux 调用 `pty.Open()`，Windows 调用 `CreatePseudoConsole()`。HomeCLI 让 HC 先运行 helper，再在里面启动目标程序。[Linux](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/native/agent-pty/console_linux.go#L59) · [Windows](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/native/agent-pty/console_windows.go#L49) · [外层启动 helper](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/sessions.ts#L978-L1015) | 删除 `native/agent-pty`、`NativePtyBroker` 以及仅供它使用的私有交付协议、进程监督、专用状态、构建脚本和产物。禁止改用其他库、子服务或改名 helper 恢复双层结构。 |
| 启动环境与自动化 | 带保护变量的交互环境和经批准的本机 Linux Shell 会选择原生宿主；自动化规则在执行时领取变量。[交互环境分支](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/interactive-environment.ts#L137-L151) · [会话分支](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/sessions.ts#L501-L519) · [自动化调用方](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/automations/src/engine/terminal-environment.ts#L515-L555) | 交互时直接键入，启动配置和无人值守规则在执行时解析已有变量，按值传给同一 HC 启动路径。保留现有规则和变量引用的可用性；无人值守作业不能等待人到场输入。 |
| 另一条 Shell 保护代理 | 非 native 的部分 Shell + env 启动还会走 `protected-launch-helper.cjs`，它使用管道过滤 stdout/stderr。[触发条件](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/sessions.ts#L833-L841) · [输出过滤](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/protected-launch-helper.cjs#L103-L109) | 一并清理这条仅用于保护交付与回显的代理及调用点。Shell 使用 HC 启动，保持原生命令、参数、工作目录、环境和退出码语义。 |
| 输出、重启与回执 | `sessions.output` 还会二次遮蔽；Engine 重启丢失遮蔽信息后可能拒读。外部能力另按 `nativeStatus` 阻断输出。[读取实现](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/sessions.ts#L1736-L1752) · [外部读取入口](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/index.ts#L524-L531) | 对有权读取的原会话，按 HC 的屏幕、历史和现有行数范围返回内容。清除仅与秘密遮蔽有关的拒读和占位文本。继续区分正常退出、断线、对象已变化与结果未知。 |

## 实施范围

1. **统一引擎路径。** 清点本机、远端、手工启动、启动环境、Shell 自动化和恢复路径。让同一次执行只创建其对应的 HC 终端；独立的父、子 worker 各有自己的 HC 地址。HC 不可用时，通过现有 HC 准备或重连流程处理，禁止回退到 Huhu 自建的 PTY。保留 `requestId`、进程代次和启动回执对账，以便请求结果未知时找回原进程。
2. **收拢界面、CLI 与 MCP。** 移除仅为原生保护宿主服务的按钮、预检、提示、专用能力和旧标志。需要选启动环境时继续使用现有配置入口；普通调用者用同一业务能力操作。更新工作台、`huhu-guide` 和 MCP 接入文档，说明交互输入、启动环境、无人值守三种方式。直接在同一 Core 用 `hc` 启动的 worker 继续可被工作台发现。[目前的 MCP 配置示例](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/docs/mcp.md#L19-L40) · [外部 worker 发现](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/workbench-agents.ts#L270-L352)
3. **保留与终端后端独立的职责。** WebSocket 负责把输入、尺寸和 HC 输出接入桌面或浏览器；终端渲染、Space 布局、Vault 会话归属继续工作。受控 Codex 的 `app-server` stdio 是 provider 协议，Tasks 依靠它核对提交和回执；区分它与为终端套壳的 helper。MCP 网关仍决定调用者能读哪个会话，本单的明文规则仅作用于该次启动和相应终端内容。SSH 插件的 SSH 终端属于另一条连接路径。[输入桥](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/terminal-bridge.ts#L157-L199) · [受控 Codex 协议](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/codex-dispatch-helper.cjs#L153-L175) · [任务提交分支](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/plugins/homecli/src/engine/sessions.ts#L1678-L1706) · [SSH 与 HomeCLI 分流](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/apps/engine/src/boot.ts#L790-L796)
4. **清理完整交付链。** 删除桌面与 Linux Server 的 helper 复制和路径注入、`HUHU_AGENT_PTY_HOST`、`HUHU_PROTECTED_LAUNCH_HELPER`、仅构建该模块的 Go 步骤、旧验收脚本及已移除组件的随包许可条目。逐项查桌面打包、独立 Server 启动器、CI、平台预览和 release。增加有针对性的架构回归检查，防止 HomeCLI 的生产依赖再次引入 PTY 分配库、构建 helper 或把它作为 HC 启动目标；检查范围限定到 HomeCLI 的实现及交付链。保留仍有实际消费者的依赖和许可。历史归档可作为设计变更记录，现行产品文档和测试以本 Issue 为准。[桌面打包](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/apps/desktop/electron-builder.yml#L22-L76) · [桌面启动器](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/apps/desktop/src/main/engine-supervisor.ts#L182-L199) · [Linux Server 打包](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/apps/server/scripts/package.mjs#L24-L55) · [Server 启动器](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/apps/server/bin/huhu#L6-L13) · [当前 CI](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/.github/workflows/ci.yml#L60-L91)

## 验收标准

- [ ] **能证明没有嵌套。** Windows、Linux 的实际发行构建均不含 `huhu-agent-pty`、`huhu-agent-pty.exe` 或旧保护启动器。对普通交互、带环境交互和无人值守 Shell，检查 HC 实际收到的 argv 及运行进程，目标是所选程序或正常的命令解释器。只统计一次 `terminal.run` 不足以通过，旧实现同样只调用一次，启动的却是 `huhu-agent-pty host`。
- [ ] **普通交互可用。** 从 HomeCLI 启动 Shell 和真实交互式 Agent，验证键入、粘贴、无换行提示、分栏 resize、中断、退出、后台继续运行及重新附着。对已支持的本地和远程路径分别验证。原生 CLI 自身启用或关闭的回显均按原行为呈现。
- [ ] **明文语义一致。** 用无敏感性的合成字符串分别验证手工输入与启动环境。测试程序主动回显该值时，直接 HC、HomeCLI 终端、已授权的 CLI/MCP `sessions.output` 均能读到相同文本。保持原 Core 及会话存活，重启 Engine 后重连，再读同一段已保留的输出。旧的 `***`、保护宿主专属拒读和因丢失遮蔽表而拒读的断言均予更新。[现有桌面验收](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/tests/e2e/shell.spec.ts#L2501-L2525)
- [ ] **自动化可无人值守。** 已配置变量的规则在应有的目录执行，目标进程读到本次配置，输出、退出状态和运行记录正确。用相同请求标识重试只产生一份运行；下次执行能取得更新后的变量。[现有 Linux 自动化验收](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/tests/e2e/workflows/automation-linux-environment.spec.ts#L129-L156)
- [ ] **业务会话和受控任务正常。** 外部 HC worker 可被工作台发现；既有会话按原绑定附着。受控 Codex 的 provider 接受、答复、停止与任务回执仍能核对。分别检查工具已开放、未开放两种情况，防止把终端内容直通误做成扩大外部工具范围。
- [ ] **没有残留依赖。** 测试、构建和安装包在移除原生 helper 及其环境变量的环境下通过。把原先验证“包里必须有 helper”的断言改为验证其不存在，并实际从桌面包和 Linux Server 包各启动一次。[旧发行包断言](https://github.com/NAMEWTA/huhu/blob/b2b1352bc76212720dec2f827bd1ed6a25b6e602/tests/e2e/workflows/linux-server-package.spec.ts#L90)

交付时请附 Windows/Linux 包内容核对、HC 实际启动目标、一次交互会话和一次无人值守运行的结果。用上述证据验收，避免仅凭源码中删除某个目录就关闭本单。

## 原始讨论

本次读取无评论。

## 源附件

| 原始名称 | 原生引用 | 保存位置或实际缺口 |
| --- | --- | --- |
| 无外部附件 | — | Issue 正文仅包含固定提交的代码链接（`main · b2b1352bc76212720dec2f827bd1ed6a25b6e602` 与上游 `herdr-app`/`herdr-core` 固定提交链接），无上传附件 |

## 抓取与版本说明

- 首次抓取快照（`2026-12-06T13:31:08+08:00`），与仓库当前 `HEAD`（`b2b1352bc76212720dec2f827bd1ed6a25b6e602`）完全一致。
- 本快照仅保存原始 Issue 文本及抓取元数据；需求分析、架构方案、防回归护栏、行为规格与实施计划分别保存在同一 Change 目录下的 `brief.md`、`research.md`、`reuse.md`、`design.md`、`decisions.md`、`spec.md`、`plan.md` 与 `tasks/*.md`。
