# HUHU CLI 手册

## 发现与诊断

用 `huhu --help` 查看命令，`huhu --version` 确认版本，`huhu --skill` 离线阅读随包操作手册。请在目标 Vault 目录运行以下命令。跨目录时在子命令后指定 `--vault <路径>`。

```sh
huhu capabilities list --json
huhu vault info --json
huhu plugins list --json
```

第一条列出当前身份可调用的能力。后两条分别需要 `vault.info` 和 `plugins.list` 已开放。在桌面端 **MCP 管理 → 工具目录 → 工具** 核对开放范围。普通 CLI 不依赖 MCP 服务开关。浏览器里能看到条目也不代表 CLI 已获授权。

用 `huhu vault info --json` 核对资料库名称和只读状态。`counts.files` 和 `counts.notes` 分别是当前身份可见的索引文件数和笔记数。工作台「数据与存储」顶部统计的是已列出的受管文件，两个地方的数字可能不同。`indexing` 表示正在建立索引。

`indexScopeAllowed` 只表示知识访问范围是否允许管理整库索引。重建、取消或清除前，分别核对对应工具是否开放、当前身份是否获授权及资料库是否可写。外部调用还需用 `vault.info` 传入 `{"includeVersions":true}`，将返回的 `indexGeneration` 传给对应操作。版本冲突时重新核对当前状态。结果未知时用原意图键查回执。

下文的 JSON 示例采用 POSIX shell 引号。也可将同一输入保存为 UTF-8 JSON 文件，把 `--input-json` 和它的参数换成 `--input-file <文件>`。使用 `--input-file -` 可从标准输入读取。

## 常用操作

`huhu tasks list --category next --json` 列出当前可做项及其有效截止。其它范围为 `all`、`today`（自身截止是今天）和 `completed`。

`huhu tasks create --title <标题>` 创建未完成的人工待办。可重复指定 `--prerequisite <id>`。创建可派发任务须使用获授权的 `tasks.agent.create` 并提供可用执行目标。创建来源由网关记录。

关系通过 `tasks.dependencies.graph` 取图版本，再调用 `tasks.dependencies.add` 或 `tasks.dependencies.remove`，参数为 `beforeId`、`afterId`、`expectedGraphVersion`。用 `huhu tasks status <id> completed` 完成，用 `huhu tasks status <id> open` 重开。

提前完成时，先用 `tasks.read` 读取任务，向用户展示全部等待原因。用户明确同意后，用 `--confirm-early-completion <json>` 传入当时的 `waitingReasons` 非空 JSON 字符串数组，保留每项原文和 ID。直接调用 `tasks.setStatus` 时传相同数组到 `confirmEarlyCompletion`。固定当时的 `--expected-version` 和本次的 `--intent-key`。若收到 `early_completion_required`，重新读取并展示变化，获得新的确认后再提交。等待已解除时按普通完成处理。结果未知时用 `huhu operation --capability tasks.setStatus --intent-key <原键> --json` 查原回执，核实前不要再次写入。

有权限时用 `huhu call tasks.folders.list --input-json '{}' --json` 获取分类 ID。
创建或查询时用 `--folder <folderId|root>` 选择已有分类或根目录。查询可用 `--include-descendants` 纳入所选分类的子孙，或用 `--query` 搜索分类路径。通过 MCP 查询时用 `folderId: null` 表示根目录。

创建和状态写入可用 `--intent-key <key>` 保留同一意图，状态写入同时固定 `--expected-version` 为第一次读取的任务版本。MCP 中支持持久意图的工具会在目录标明 `huhu.dev/intent-key`，调用时把键放在 `_meta`，重试须沿用原参数及同一个键。HTTP MCP 的持久回执归原会话身份，断线后使用会话恢复入口查原回执。

## 笔记与档案

用 `huhu notes list --json` 读取笔记目录。要找标签为「周末」的文件，可按笔记属性筛选。

```sh
huhu call notes.list --input-json '{"filter":{"tag":"周末"}}' --json
```

将返回的相对路径作为 `notes.read` 的 `path`。下例使用「山海笔记」演示数据，在其他资料库先替换路径。

```sh
huhu call notes.read --input-json '{"path":"城市漫步/沿河慢行路线.md"}' --json
```

- 标签来自 YAML 文件头的 `tags`。正文中的 `#周末` 不参与属性筛选。界面在 **知识库 → 文件** 底部筛选时保留目录与展开状态。**标签列表** 显示平铺结果。
- 读取返回的 `version` 用于编辑前的版本核对。使用 `notes.save` 时传入原 `expectedVersion`。发生冲突先重读。
- 用户要求创建笔记时，可执行 `huhu call notes.create --input-json '{"name":"想法","template":"quick-note","body":"整理周末路线"}' --json`。按返回的 `id` 和 `path` 核对结果。内置模板有 `blank`、`quick-note`、`meeting`、`project`、`daily`。自定义模板从 `notes.templates.list` 取 `templatePath`，正文追加在模板后。
- 文件树顶部可用 **全部收起** 和 **定位当前文件**，新建和导入在底部。**全部展开** 只在 **档案** 中提供。
- 找不到文件时先核对标签筛选。点 **显示已隐藏项目** 可临时查看，标签筛选仍生效。点 **显示规则** 中的 **移除此行** 会立即修改当前资料库的规则。隐藏不改变文件内容或访问权限。
- 经授权调用 `notes.hidden.get` 只能读到当前可操作的具体隐藏路径和 `version`。`paths` 为空时仍可能有通配规则。调用 `notes.hidden.set` 时用 `kind: "literalPaths"`，将该版本填入 `expectedVersion`，在 `add` 和 `remove` 中列出获准的 `{ path, kind }`。沿用同一意图键核对结果。要查看或编辑整份规则，请在工作台打开 **设置 → 知识库 → 文件显示忽略规则（.notesshowignore）**。
- 批注需要正文选区或具体属性。删除按钮会直接删除该线程，正文保留。
- 档案从 **知识库 → 档案** 管理。用 `archives.types.list` 查询类型，再按能力目录使用 `archives.list` 与 `archives.read`。受管根是 `.huhu/notes/archives/`。类型目录中的 `index.md` 定义字段，记录目录中的 `index.md` 存字段值与正文。创建普通的 `Archives/` 目录不会注册档案。

## 知识读取

先用能力目录确认工具已开放，再确认知识范围与用途授权。调用 `knowledge.describe` 核实 `contractVersion=2`、视图和覆盖。缺工具、版本不符或无权访问时报告缺口，停止读取。普通 CLI 与 MCP 逐次核验当前权限，关闭 MCP 后 CLI 仍可调用。

- “找项目 A 的原笔记”属于明确的文件请求，可用已授权的 `vault.search` 或 `knowledge.search` 的 `view=raw`，按返回的引用读取。
- “项目 A 采用什么方案”先用 `knowledge.context.get` 取短导航，再用 `knowledge.search` 的 `view=auto, limit=5` 联查 Wiki 和有效记忆。按命中 `ref` 用 `knowledge.read` 补读所需小节。每个问题自动补读 0–5 页，跳过已注入的相同修订，按剩余预算缩减，不能翻页凑数。显式浏览可继续翻页。
- 回答注明修订引用、日期、冲突和过期或覆盖缺口。仅当用户明确要求核对原句，才对获准的证据引用另调 `knowledge.read`。只读流程不调用 `knowledge.cite`。登记使用须单独获写权且实际使用命中。

增强客户端在每次模型请求前，发送 `snapshotId`、`policyEpoch`、`deletionEpoch` 给 `knowledge.context.check`。校验失败、过期、断线、重连或切换主体时，清空旧快照、派生工具历史与摘要。重取并检查新快照后再组装模型请求。

只通过 CLI 或授权的 MCP 接入。受控任务使用该任务被委派的工具。在途请求和已到达外部的副本由客户端负责管理。

## Git 推送与同步

在 **版本历史 → Git** 的图谱中选中提交，核对完整 OID。合并提交默认与第一父提交比较，可切换 **比较父提交** 查看另一侧。HomeCLI 的工作区图谱只读，先核对机器、Space 和目录。

先确认用户要发送的内容。只发已有提交时，在工作台的 **版本历史 → 同步** 选择 **只推送已提交内容**。核对目标仓库、分支和提交后再确认。这个入口不会提交工作文件，CLI 和 MCP 不能直接调用 `sync.pushHead`。

工作台的 **按范围提交并推送** 和 **同步** 都可能先生成本地提交。分开核对已有提交涉及的路径和工作区更改。历史里含已排除的文件时会停止推送。仅合入对端改动时，选 **拉取**。分叉后可能在本地生成合并提交。若发生冲突，先核对本地提交和远端状态。冲突解决期间新增的其他改动要另行预览并确认。

普通 Git 同步可能带上邮件、模型、DeepSeek 工具和 SSH 凭据，包括 SSH 解锁密钥。发送前核对远端和可读取历史的人员范围。Git 远端认证和 MCP 外部来源凭据不随普通 Git 同步传送，但会随桌面 **本机备份** 迁移。

外部工具只有在已获授权并实际开放时才能使用 `sync.preview` 和 `sync.run`。按当前能力描述提供 `expected`，绑定仓库、HEAD、目标和认证修订。结果未知时用原意图键查回执。用户只要求推送现有提交时，不要用 `sync.run` 代替。

## HomeCLI 工作台

桌面中先在 **插件中心** 启用 HomeCLI，检查宿主 `hc` 和目标机器的连接。在 **机器与 Space** 选择工作目录，打开 **新建会话**。启动列表按目标机器过滤未安装的程序。工作区历史默认查全部程序，可从筛选菜单缩小范围。可在可用程序间检索模型。搜索框按回车选中首项，最终点击 **启动会话**。切换程序后重新检查启动环境、参数和打开位置。

本机会话异常结束时，可按需查看原终端留下的输出。退出码 126 需要结合实际输出核对程序、依赖和启动权限。无法核实原终端时不要根据相同名称读取另一个会话。

用能力目录确认当前 Vault 开放的 `homecli.*` 能力。读取选定机器、工作区或会话的 ID 和修订后，沿用同一目标发起调用。宿主安装、机器登录与终端输入控制使用桌面工作台。

通过工具调用 `homecli.sessions.output` 时，未开放该能力会返回 `CAPABILITY_NOT_EXPOSED`。开放后仍须使用当前主体获准的会话绑定。Engine 重启后请按原会话身份重新连接并回读，不要重复启动。只有本机桌面可以选择启动环境。外部调用 `homecli.sessions.launch` 或 `homecli.sessions.launchInWorkspace` 时传入 `environment` 会被拒绝，返回 `PERMISSION_DENIED`。无人值守的固定命令须由桌面核对目标与修订后批准。

Herdr Core 托管终端会话。键入和粘贴的内容直接交给前台程序，回显由该程序决定。重启 Engine 后可打开原会话，继续查看 Core 保留的屏幕与历史。

在桌面「智能体设置 → 启动环境」保存普通变量，例如 `CODEX_HOME`。在原工作区的「新建会话 → 启动选项 → 启动环境」选择配置。普通变量随资料库保存，程序输出的内容会进入终端记录。

无人值守的固定命令通过自动化计划执行。在桌面 **自动化 → 计划** 打开详情，核对命令和工作区后，选择 **批准此命令** 或 **拒绝此命令**。拒绝后保持受阻。已批准时可选 **撤销本机批准**。计划修订、命令或工作区变化后重新核对。CLI 无法代办审批。执行结果可从计划的发生记录定位到原会话。

## SSH 与客户端文件

**远程连接** 独立管理 SSH，不能用 HomeCLI 的机器绑定替代 SSH 授权。先核对当前主体已获授的工具和 SSH 范围。用 `ssh.resources.host.get` 取得已有主机的修订及路由修订，拨号后按原 attempt 和跳点核对指纹，再打开文件会话。

配置主机时用 `huhu call ssh.hosts.configure --input-file -`，由受保护输入通道传入 JSON。输入中必须有本次的 `intentKey`。新建时需要 Vault SSH 配置管理权，填 `expectedRevision: null`。编辑时用原 `hostId`、`expectedRevision` 和 `routeRevision`。新启用跳板还需该跳板的 `jumpRouteRevision`。改动地址、端口、用户名、认证方式或跳板时先核对管理授权。

首次保存主机凭据或副本需要解锁时，请用户在工作台 **远程连接** 中设置或输入独立加密口令。CLI、MCP 无权提交 `vaultPassphrase`。已保存的 SSH 密码随当前资料库的完整副本迁移。桌面 **对外分享** 和网页导出会排除 SSH 解锁密钥，但仍可能包含主机配置、凭据密文和受口令保护的密钥封装。新设备仍须逐跳核对主机指纹。本机保存的信任决定不会随密码复制。

有 SSH 配置管理权时，未保存的目标可用 `ssh.quickConnections.start` 创建临时密码终端。查询原 ID 的 `status`，按原跳点和提示分别调用 `trust` 与 `answer`。读取、输入及关闭沿用同一 ID。临时连接最长保留五分钟。

- `huhu ssh upload <客户端文件> <远端路径> --session <ID> --intent-key <键> --json` 从 CLI 所在机器按块读取。沿用原键和同一文件可续传，摘要变化会拒绝。覆盖需要 `--expected-revision`。
- `huhu ssh download <远端路径> <客户端文件> --session <ID> --json` 校验块偏移、摘要和远端修订，再发布客户端文件。替换已有客户端文件需要 `--overwrite`。
- `huhu ssh cancel-upload <传输 ID>` 回收尚未发布的暂存数据。改用其他主体或 FileSession 时，原上传位置不能复用。

跨机器使用 `capabilities list`、`call`、`operation` 或 `ssh` 时，选用一种连接方式。`--engine` 和 `--vault` 互斥。凭据由受保护的环境提供。

- 已部署公开服务时，指定 `--engine https://<主机名>`，用 `HUHU_ACCESS_KEY` 提供外部工具访问密钥。地址只含协议、主机和可选端口，省略 `/mcp`。
- 通过已授权的隧道转发 Engine 回环监听时，保持两端端口号相同，以通过服务端的 Host 校验。指定 `--engine http://127.0.0.1:<端口>`，用 `HUHU_CLI_TOKEN` 提供目标 Engine 当前的本机 CLI 令牌。

## 任务、派遣与投递

1. 用 `tasks.read` 读取原任务的 `id`、`version`、`inputRevision` 和 `inputHash`。人工待办和 Agent 任务走不同的创建入口。
2. 用目标 Space 的 `spaceId` 查询 `tasks.dispatch.targets`。核对提供者、模式和不可用原因。HomeCLI 可手动启动某个程序，不保证它能接收受控派遣。
3. 仅在获得派遣授权后调用 `tasks.dispatch`。传入 `taskId`、`expectedVersion`、`inputRevision`、`inputHash` 和本次的 `dispatchId`。受理后按 `taskId` 与原 `dispatchId` 查询 `tasks.dispatch.read`。排队中或发送结果未知时保留原派遣。完成待办、重开待办和停止运行是不同操作。

| 目的 | 在已授权的能力目录中查找 |
|---|---|
| 查看执行目标或派遣回执 | `tasks.dispatch.targets`、`tasks.dispatch.list`、`tasks.dispatch.read` |
| 回答等待中的请求 | `tasks.questions.list`、`tasks.reply`、`tasks.reply.read` |
| 查看运行和已关联的外部投递 | `tasks.runs`、`tasks.github.deliveries.read`、`mail.outbox.status` |

回答时使用查询得到的原任务、运行、会话、请求和请求修订。保留本次回答的 `replyId`，确认丢失时用 `tasks.reply.read` 查询同一份回执。原运行结束后，外部渠道的投递仍以原结果回执和渠道身份为准。工作台的「待处理事项」来自任务和发件箱。清除已读通知或归档笔记后，可在原模块继续处理任务或核实投递。

使用 `huhu engine status --vault <路径> --json` 核对实际 Engine。需要退出桌面后继续执行计划时，可在支持本机启动的系统上使用 `huhu engine start --vault <路径> --mode resident`。Windows 不支持本机 `engine start`，请保持桌面应用运行或使用已部署的服务。桌面与已认证的独立 Web 连接同一 Vault 的 Engine。用 `huhu engine stop --vault <路径>` 有序停止，离线期间的到期处理遵循各计划的补偿规则。

## 计划与触发记录

核对时刻时先确认来源。在工作台拖动滑尺只是编辑字段，松手后还要回到原表单。在任务详情新增提醒用 **保存提醒**，编辑已有提醒用 **应用更改**。在自动化中新建计划用 **保存计划**。遇到夏令时跳过或重复的时刻，按原表单提示调整，再核对日期、时区和生效时间。保存结果不明时，按提示核对原提醒或原请求。若时区已变，尚未受理的重复提醒可能按新时区排期，请先确认用户意图。

计划列表和触发历史都必须提供 `limit`，取值为 1 到 100。查询下一页时将返回的 `nextCursor` 作为 `cursor`，沿用原筛选条件。要取得当前主体跨页可见的来源，在计划列表查询中加入 `includeSources` 并设为 `true`，按返回的 `sources` 筛选。

```sh
huhu call automations.plans.list --input-json '{"limit":10}' --json
```

按返回的 `planId` 调用 `automations.plans.read`。先检查状态、来源、受阻原因和下次检查时间。用 `planId` 和 `limit` 查看 `automations.plans.history` 后，按 `occurrenceId` 用 `automations.plans.readOccurrence` 核对某次触发及业务回执。

例如「知识整理」按小时检查。缺少可用的知识模型配置或凭据时，请回来源模块处理。受管计划的 **固定条件** 可查看原始数值和锁定原因。触发过不代表业务操作已完成。

## 结果与错误

`--json` 的结果写入标准输出，诊断写入标准错误。检查 `ok`、`data` 或错误的 `code` 与 `message`。

| 现象 | 下一步 |
| --- | --- |
| 参数无效 | 读取当前能力的输入结构，核对字段与类型。 |
| `CAPABILITY_NOT_EXPOSED` 或 `PERMISSION_DENIED` | 检查插件状态、工具开放和调用者授权。需要变更授权时交给有权操作的人。 |
| `VERSION_CONFLICT` | 重新读取对象和修订，确认差异后再决定是否提交。 |
| 超时、断线或写入结果未知 | 有操作 ID 时用 `huhu operation <操作ID> --json`。支持持久意图时也可用 `huhu operation --capability <能力名> --intent-key <原键> --json`。业务回执按原身份另查，未经核实不重复写入。
