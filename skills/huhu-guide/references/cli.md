# HUHU CLI 手册

## 发现与诊断

`huhu --help` 列出命令；`huhu --version` 显示版本；`huhu --skill` 输出随包手册。

`huhu vault info --json` 确认当前 Vault；`huhu capabilities list --json` 读取当前可用能力。MCP 客户端用 `tools/list` 查看该会话获准的工具。要查可配置的完整目录，打开「能力网关 → MCP → Tools」。CLI 可用性独立于 MCP 开关。

## 常用操作

`huhu notes list --json`

`huhu tasks list --category next --json` 列出当前可做项及其有效截止。其它范围为 `all`、`today`（自身截止是今天）和 `completed`。

`huhu tasks create --title <标题>` 创建未完成的人工待办。可重复指定 `--prerequisite <id>`，用 `--start-at <iso>` 指定含时区偏移或 Z 的最早可做时间。创建可派发任务须使用获授权的 `tasks.agent.create` 并提供可用执行目标。创建来源由网关记录。

关系通过 `tasks.dependencies.graph` 取图版本，再调用 `tasks.dependencies.add` 或 `tasks.dependencies.remove`，参数为 `beforeId`、`afterId`、`expectedGraphVersion`。用 `huhu tasks status <id> completed` 完成，用 `huhu tasks status <id> open` 重开。等待中的任务需用户明确同意后才加 `--confirm-early-completion`。

有权限时用 `huhu call tasks.folders.list --input-json '{}' --json` 获取分类 ID。
创建或查询时用 `--folder <folderId|root>` 选择已有分类或根目录。查询可用 `--include-descendants` 纳入所选分类的子孙，或用 `--query` 搜索分类路径。通过 MCP 查询时用 `folderId: null` 表示根目录，通过 Inbox 转任务时用 `fields.folderId` 归类。

创建和状态写入可用 `--intent-key <key>` 保留同一意图，状态写入同时固定 `--expected-version` 为第一次读取的任务版本。MCP 中支持持久意图的工具会在目录标明 `huhu.dev/intent-key`，调用时把键放在 `_meta`，重试须沿用原参数及同一个键。HTTP MCP 的持久回执归原会话身份，断线后使用会话恢复入口查原回执。

`huhu inbox capture --title "想法" --json`

任意公开能力使用统一命令：

`huhu call notes.read --input-json '{"path":"由 notes.list 返回的路径"}' --json`

示例中的路径与 ID 必须先通过查询得到，不能当作真实对象。

## 知识读取

先用能力目录确认工具已开放，再确认知识范围与用途授权。调用 `knowledge.describe` 核实 `contractVersion=2`、视图和覆盖。缺工具、版本不符或无权访问时报告缺口，停止读取。普通 CLI 与 MCP 逐次核验当前权限，关闭 MCP 后 CLI 仍可调用。

- “找项目 A 的原笔记”属于明确的文件请求，可用已授权的 `vault.search` 或 `knowledge.search` 的 `view=raw`，按返回的引用读取。
- “项目 A 采用什么方案”先用 `knowledge.context.get` 取短导航，再用 `knowledge.search` 的 `view=auto, limit=5` 联查 Wiki 和有效记忆。按命中 `ref` 用 `knowledge.read` 补读所需小节。每个问题自动补读 0–5 页，跳过已注入的相同修订，按剩余预算缩减，不能翻页凑数。显式浏览可继续翻页。
- 回答注明修订引用、日期、冲突和过期或覆盖缺口。仅当用户明确要求核对原句，才对获准的证据引用另调 `knowledge.read`。只读流程不调用 `knowledge.cite`。登记使用须单独获写权且实际使用命中。

增强客户端在每次模型请求前，发送 `snapshotId`、`policyEpoch`、`deletionEpoch` 给 `knowledge.context.check`。校验失败、过期、断线、重连或切换主体时，清空旧快照、派生工具历史与摘要。重取并检查新快照后再组装模型请求。

只通过 CLI 或授权的 MCP 接入。受控任务使用该任务被委派的工具。在途请求和已到达外部的副本由客户端负责管理。

## HomeCLI 工作台

用能力目录确认当前 Vault 开放的 `homecli.*` 能力。读取选定机器、工作区或会话的 ID 和修订后，沿用同一目标发起调用。宿主安装、机器登录与终端输入控制使用桌面工作台。

通过工具调用 `homecli.sessions.output` 时，未开放该能力会返回 `CAPABILITY_NOT_EXPOSED`。开放后仍须使用当前主体获准的会话绑定。Engine 重启后请按原会话身份重新连接并回读，不要重复启动。只有本机桌面可以选择启动环境。外部调用 `homecli.sessions.launch` 或 `homecli.sessions.launchInWorkspace` 时传入 `environment` 会被拒绝，返回 `PERMISSION_DENIED`。无人值守的固定命令须由桌面核对目标与修订后批准。

Herdr Core 托管终端会话。键入和粘贴的内容直接交给前台程序，回显由该程序决定。重启 Engine 后可打开原会话，继续查看 Core 保留的屏幕与历史。

在桌面「智能体设置 → 启动环境」保存普通变量，例如 `CODEX_HOME`。在原工作区的「新建会话 → 启动选项 → 启动环境」选择配置。普通变量随资料库保存，程序输出的内容会进入终端记录。

无人值守的固定命令通过自动化计划执行。在桌面核对命令和工作区后批准当前计划修订。命令或工作区发生变化时重新核对。执行结果可从计划的发生记录定位到原会话。

## SSH 与客户端文件

先通过能力网关授予当前主体相应工具和 SSH 范围。配置新主机需要 Vault SSH 配置管理权。用 `ssh.resources.host.get` 取得路由修订，拨号后按原 attempt 和跳点核对指纹，再打开文件会话。主机认证输入使用 `huhu call ssh.hosts.configure --input-file -`，由受保护输入通道传入 JSON。

未保存的目标可用 `ssh.quickConnections.start` 创建临时密码终端。查询原 ID 的 `status`，按原跳点和提示分别调用 `trust` 与 `answer`。读取、输入及关闭沿用同一 ID。临时连接最长保留五分钟。

- `huhu ssh upload <客户端文件> <远端路径> --session <ID> --intent-key <键> --json` 从 CLI 所在机器按块读取。沿用原键和同一文件可续传，摘要变化会拒绝。覆盖需要 `--expected-revision`。
- `huhu ssh download <远端路径> <客户端文件> --session <ID> --json` 校验块偏移、摘要和远端修订，再发布客户端文件。替换已有客户端文件需要 `--overwrite`。
- `huhu ssh cancel-upload <传输 ID>` 回收尚未发布的暂存数据。改用其他主体或 FileSession 时，原上传位置不能复用。

在另一台机器上，先以已授权隧道连接 Engine 回环监听，保持转发两端的端口编号相同。为 `call`、`operation` 和 `ssh` 提供 `--engine http://127.0.0.1:<端口>`，由受保护环境提供目标 Engine 当前的 `HUHU_CLI_TOKEN`。

## 任务、派遣与投递

通过 `tasks.read` 读取原任务的 `id`、`version` 和输入修订。收件项已转换时，`inbox.list` 中的 `result.id` 指向原任务。使用工作台的「打开原任务」直接定位转换结果。

| 目的 | 在已授权的能力目录中查找 |
|---|---|
| 查看执行目标或派遣回执 | `tasks.dispatch.targets`、`tasks.dispatch.list`、`tasks.dispatch.read` |
| 回答等待中的请求 | `tasks.questions.list`、`tasks.reply`、`tasks.reply.read` |
| 查看运行和已关联的外部投递 | `tasks.runs`、`tasks.github.deliveries.read`、`mail.outbox.status` |

回答时使用查询得到的原任务、运行、会话、请求和请求修订。保留本次回答的 `replyId`，确认丢失时用 `tasks.reply.read` 查询同一份回执。原运行结束后，外部渠道的投递仍以原结果回执和渠道身份为准。工作台的「待处理事项」来自任务和发件箱。清除已读通知或归档收件项后，可在原模块继续处理任务或核实投递。

使用 `huhu engine status --vault <路径> --json` 核对实际 Engine。需要退出桌面后继续执行计划时，使用 `huhu engine start --vault <路径> --mode resident`。桌面与已认证的独立 Web 连接同一 Vault 的 Engine。用 `huhu engine stop --vault <路径>` 有序停止，离线期间的到期处理遵循各计划的补偿规则。

## 结果与错误

成功返回结构化结果；错误包含 code 与 message。参数错误、能力停用、权限不足、版本冲突、结果未知分别处理。stdout 只输出结果，诊断写 stderr。只读查询可重试；写操作按幂等回执决定。
