# SSH 工作台能力与测量基线

源码基线为 Huhu `9cfd322c374bad1cd01dea1a8f464e2f78145c22`。界面行为以用户确认的原型 `a7800215388f39a066267b9b4eb296635472b4635786f0e1c493bc1e4a3de5f1` 为准。后续票共用 [测试夹具](workbench-contract.ts) 和 [原型确认记录](../../../.agents/skills-hub/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype-review.md)。

## 当前能力与入口

[插件清单](../huhu-plugin.json) 接入 [能力描述符](../src/engine/capabilities.ts)。[Engine 注册](../src/engine/index.ts) 绑定下表的领域处理器。`desktopOnly` 拒绝获邀 Web 的工作台调用。外部调用由 Dispatcher 另行核对 `exposable` 和当前工具开放策略。表中标「可开放」的 SSH 工具默认关闭，主机相关能力再核对 `ssh.hosts` 和整条路由。下面的 Web 指已认证的 `web:<session>`。UI 是否显示某动作和 Engine 是否接受该动作需分别核对。 [Dispatcher](../../../packages/kernel/src/dispatcher.ts) · [Web 会话](../../../packages/kernel/src/server/web-share.ts) · [工具开放](../../../packages/kernel/src/exposure.ts)

| 实际 descriptor | handler 与对象 | Desktop / 获邀 Web | 外部 CLI / MCP |
| --- | --- | --- | --- |
| `ssh.hosts.{list,directory,organize}` | `HostConfigurations`、`HostDirectory` | 两端工作台目录和整理 | 可开放。只投影已选主机，整理要求相应路由绑定和意图，目录返回脱敏结果 |
| `ssh.hosts.{credentialStatus,unlock}` | `VaultHosts` | 桌面和有管理权限的 Web 工作台可查询状态或验证口令后向资料库写入解锁密钥 | 均不可开放，不回显口令 |
| `ssh.hosts.{configure,copy,remove,testDraft}` | `HostConfigurations`、`HostIntents`、`testSshDraft` | Desktop 可写，Web 受描述符限制 | 可开放。configure 需要已有 hostId、expectedRevision、routeRevision、intentKey，主机地址、端口、账号、认证类型与跳板不变。copy 不扩展授权。remove 检查引用。testDraft 绑定原主机与路由 |
| `ssh.routes.edit` | `HostConfigurations.editRoutes`、`HostIntents` | 两端可提交，当前 UI 入口另查 | 可开放。目标与新跳板逐个提交路由绑定，版本冲突整笔失败 |
| `ssh.quickConnections.{start,status,close}` | `registerQuickConnections` → `SshManager` | Desktop 专用。缺密码的当前输入会走 agent | 内部 |
| `ssh.connect`、`ssh.connections.status`、`ssh.disconnect` | `SshManager` / `PublicSshProbes` | 两端可操作，background 只限 Desktop | 可开放。连接和核验由主体持有，建连用 hostId、routeRevision、intentKey，取消用原 attemptId |
| `ssh.resources.host.get`、`ssh.resources.connection.{start,get,list}` | `authorizedResourceRoute` / `PublicSshProbes` | 读取可移植主机摘要，probe 使用外部 owner 契约 | 可开放。摘要返回逐跳与路由 revision，probe 属原主体，验证结束即收回 |
| `ssh.hostKey.decide`、`ssh.knownHosts.{list,forget}` | `SshManager` / `PublicSshProbes`、`HostIntents` | Desktop 可持久信任，普通 Web 可核对在线指纹；forget 限 Desktop | 可开放。决定只对原尝试有效，精确核对指纹且不持久信任。列表与移除按获准路由过滤 |
| `ssh.resources.trust.decide`、`ssh.auth.keyboardInteractive.respond`、`ssh.authentication.answer` | `PublicSshProbes` / `registerSshAuthentication` | 工作台使用 authentication.answer，Web 不接管 Desktop 快连 | 前两项可开放。每轮绑定有效 attempt、跳点、提示与修订。authentication.answer 为工作台内部 |
| `ssh.exec.{run,cancel}`、`ssh.jobs.{prepare,start,get,list,output.read,cancel}`、`ssh.audit.list` | `SshManager` / `PublicExecJobs` | 工作台使用 exec 并可列作业。外部 jobs 主流程绑定主体 | 可开放。外部只能提交或取消已准备的自有作业，不能直接提交命令；使用原 intent/job/session 查询。审计按外部所有权及授权投影 |
| `ssh.shells.{open,list,close,read,write,resize}` | `SshManager` / `PublicShells`、`registerSshTerminalBridge` | 工作台 open/list/close，终端走专用 WS；read/write/resize 使用外部 owner | 可开放。外部 shell 归主体及原连接，流序号和字节分页按 shell 区分 |
| `ssh.fileSessions.{open,list,close,search,cancelSearch,directory,prepareDirectory,commitDirectory,document.open,document.save,properties,changeProperties,createEntry,moveEntry,localList}` | `FileSessions` / `PublicFileSessions` | 两端可浏览。每次递归搜索传新的 UUID 作为 searchId，取消时同时匹配原 fileSessionId 和 searchId。本机列表和 shell 目录联动的三个 descriptor 限 Desktop | 除 localList 外可开放。必须使用自有 fileSessionId，写入校验所有权、意图与适用的远端版本 |
| `ssh.sftp.{list,read,write,upload,download,cancel,mkdir,rename,delete}` | `SshManager` / `PublicFileSessions` | 两端有远端浏览能力。基线 `localPath` 分支按 workbench 身份走 Engine 本机路径，选择器来自桌面宿主 | 可开放。外部拒绝 `localPath`；256 KiB 单次上传或分页下载，按文件会话与传输 ID 绑定 |
| `ssh.transfers.{start,startBatch,list,decide,cancel,pause,resume,retry,recheck,origin,clearHistory}` | `Transfers` / `PublicTransfers` | handler 只允许 Desktop 工作台 | 可开放。远端到远端的源和目标需分别授权，主体拥有队列 |
| `ssh.forwarding.rules.{list,save,delete}` | `ForwardRules`、`HostIntents` | 描述符限 Desktop | 可开放。当前只能改闲置原规则名称或删除，校验规则 revision、已绑定目标和意图 |
| `ssh.forwarding.runs.{list,start,resume,stop}` | `ForwardRuns` / `PublicForwarding` | handler 只允许 Desktop 工作台，描述符未设 desktopOnly | 可开放。绑定原主机/路由/尝试与规则 revision，非 Remote 模式外部强制动态分配端口 |
| `ssh.workspace.runs.{list,start,reconnect,close,saveTemplate,changeLayout,cancelPaneReconnect}`、`ssh.workspace.templates.{list,save,delete}` | `WorkspaceRuns` / `PublicWorkspaces`、`WorkspaceTemplates` | 工作台以 pane/run 对象为入口，具体布局见确认原型 | 除 cancelPaneReconnect 外可开放。关联各 pane 的原 route；布局按 generation，运行 ID 独立于 tab |
| `ssh.settings.{get,update}` | `SshPreferences` | 描述符限 Desktop | 可开放，无主机资源组。update 要求策略允许及持久意图，保存默认值不触发外部队列 |
| 高级入口 | 已知主机与 CA、密钥库、配置导入/同步、监控、录制、归档、设备代理及特权文件使用各自 descriptor/handler | 受各自桌面/宿主授权限制 | 按各自 descriptor 及 handler 授权，监控/归档有外部路由绑定；02 移除 SSH 私有本机 Shell |

外部 owner 由服务端提供的 caller 与 subject 组成。Streamable HTTP MCP 经认证进入 HTTP caller，subject 含 Vault、凭据及 MCP 会话身份。普通 HTTP 自称的 subject、无会话的 MCP caller 及工作台身份不构成外部 owner。运行 ID 或旧回执本身不赋权。任务委派、当前工具开放、对象归属及整条路由需要分别满足。 [外部 owner 和路由](../src/engine/public-resources.ts) · [MCP 入口](../../../packages/kernel/src/server/mcp-http.ts) · [CLI](../../../apps/cli/src/main.ts)

## 后续票沿用的合同

- 04/08/09 用 `ssh.hosts.configure` 从空 Vault 创建 A、B、C、D。传 `expectedRevision: null`，省略 hostId，端口缺省 22；密码经 credentials 的 replace/keep/clear 处理。每次用服务端返回的 hostId 填下一台的单元素 `jumpHostIds`。持久保护不可用时报告失败，另由显式临时连接处理当次密码。编辑带 expectedRevision 和 routeRevision；外部写入带 intentKey。同意图与同输入可以查询原结果，当前授权仍要重查。
- 使用一个直接跳板字段 `jumpHostIds`，最大长度 1。整链最多四个 SSH 节点（A/B/C/D，Engine 不计），hop 从 0 起。保存和拨号共用缺失、自环、间接环、超深检查。禁用路由才直连。当前 `routeForHost` 检查缺失和循环，04 补整链深度与包含原路径的错误。端点、认证与路由绑定在尝试快照中，复用要区分 Vault、主体、认证与版本。
- 信任第一次待答以 `ssh.resources.trust.decide` 提交 hostId、attemptId、routeRevision、hop、serverHostId、promptId、promptRevision、keyType、fingerprint、accept。指纹变化阻断并显示原/新值。KBI 用 `ssh.auth.keyboardInteractive.respond` 逐轮提交回答，问题带 echo 属性。缺失密码用新增 `ssh.auth.password.respond`，按同一身份提交 `action: answer`、password；两种认证支持 `action: reject` 无答案分支。取消整次尝试沿用 `ssh.disconnect`。只消费尚未过期的本轮提示，旧回复以 NOT_FOUND/当前结构化状态结束，取消后迟到的 ready/stream 无法重新建立。密码与答案从普通回显、日志和意图明文排除。
- 08 资源组样例采用 `ssh.hosts` 与 `ssh.management`，后者的条目按认证来源、凭据 ID 和 UTC 到期时间明确授予。会话分离影响运行 owner，同一凭据的管理授权仍每次重查。仅已选主机的主体没有管理权，其中只选 D 的主体无法连接 D。管理主体可在空 Vault 创建并继续使用返回的 ID，其他凭据、未开放工具和 Task 委派不随创建扩张。只允许工作台所有者保存授权。
- 沿用 `gateway.policy.preview/update`。传 `resources` 中实际修改的组和 expectedRevision，update 另传 preview 返回的 catalogRevision。M3 对全策略做 CAS，省略组保留，`[]` 只清对应组，仅资源改变也递增 revision。夹具从 r7 分别按 SSH→知识及知识→SSH 保存，第二笔 r7 发生 `VERSION_CONFLICT`，重读 r8 重试后两组 r9 并存，清除管理组进入 r10。当前 schema 只接受 `ssh.hosts`，M3 持有公共存储接口，08 持有 SSH 组。
- 四类文件来源分别为 Engine 本机（显式许可）、Desktop 客户端（宿主选择）、获邀 Web（浏览器 `File`）及已绑定 SFTP 路径。CLI 路径属于 CLI 进程所在设备。06 新增 `ssh.transfers.upload.{start,chunk,complete,cancel}`，起步返回 transferId、maxBytes、chunkBytes、offset。后续块提交 transferId、offset、dataBase64、sha256，按主体绑定文件会话、目标版本及路由。仅字节和摘要一致的已接受块可以重放，跳号和越界拒绝。完成时核对 size/sha256 再发布，取消、超时或断开处理临时目标。下载复用 `ssh.sftp.download` 的有界页。09 用 `huhu ssh upload`、`huhu ssh download` 包装，CLI/MCP 能力名与 schema 仍走现有生成器。当前 `ssh.sftp.upload` 的 256 KiB 上限只能处理单次载荷。

| 尺度 | 当前实现及实施决策 |
| --- | --- |
| SSH 路由 | 1 个直接跳板已入 schema；4 个节点由 04 落实。工作台路由编辑当前每次最多 100 个目标 |
| 等待与 KBI | 当前 trust/KBI 默认每轮 120 秒，外部拨号总窗口 180 秒。外部每轮 1–8 个问题、每答 512 字符；工作台当前最多 32 个、每答 4096 字符，工作台有独立协议 |
| Exec / PTY | 已有外部 Exec 每流 64 KiB UTF-8 留存、16 KiB 页、单次最多等 5 秒；工作台 Exec 迁往同模型。外部 Shell 单输 16 KiB。工作台回放 64 KiB、WS 积压硬限 4 MiB。05 补消费 ACK、代次与逐 channel 独立背压 |
| 文件 | 单个二进制块解码后 256 KiB，路径 4096 字符，分块上传会话最大 4 GiB（06 实施上限，给 1 GiB 基线留余量）。文本编辑当前 1 MiB |
| 工作区 / 隧道 | 当前工作区最多 12 panes，原型演示 6 panes；范围按工作区合同。当前转发每监听器 64 个连接，握手窗口 10 秒，规则 schema 接受端口 1024–65535。07 支持系统分配及服务端返回实际端口 |

## 界面状态矩阵

| 确认原型步骤 | 输入、状态与操作 | 实施归属 |
| --- | --- | --- |
| 1–2 | 空主机目录无会话页签，搜索、最近、分组；新建密码主机、默认 22、保存/仅本次/暂不设；草稿测试和改动后过期；保护不可用时临时连接 | 03 / 04 |
| 3、10 | Engine → A → B → C → D，进度按节点。B 首次待确认，C OTP；编辑共享跳板预览受影响对象，版本冲突时整笔不写 | 03 / 04 |
| 4–6 | B 指纹变化阻断；C 不可达拒绝改走直连；D 认证拒绝可换密码重试。取消按原 attempt 清理并忽略迟到事件 | 04 |
| 7–8 | 同会话分栏，交换、焦点和最大化保留运行 ID。右栏文件可调宽/折叠，窄容器出抽屉；独立文件页锁定原连接，冲突覆盖/跳过/保留两者，断线显示中断 | 05 / 06 |
| 9 | Local 监听 Engine、从 D 拨目标；Remote 监听 D、从 Engine 拨目标；SOCKS5 和 CONNECT 监听 Engine、D 按请求拨目标。从未启动到实际已监听，单独显示端口占用、拒绝和可达结果 | 07 |
| 11 | 工具开放、主机使用权和 Vault 管理权分别展示。核对不同主体、授予到期、撤销、重读/CAS | 08 / 09 |
| 平台 | Desktop 用 preload，获邀 Web 走宿主能力。原型宽/窄、四主题、明暗由 03/05 对照。Linux 由 Lead 验收；Windows/macOS 未验证（用户自测） | 03 / 05 / 10 |

## 数据格式及保全

- 主机定义与加密凭据由 [VaultHosts](../src/engine/vault-hosts.ts) 一次发布到 `.huhu/ssh/hosts/index.json`。独立口令保护的密钥封装位于 `.huhu/ssh/credentials/key.json`。自动解锁使用同目录的 `unlock.json`，包含随机数据密钥，不保存用户的加密口令。解锁文件缺失时可输入原口令，校验封装和现有密文后重新生成。丢失密钥和口令后只能重新配置。
- **持有完整副本、完整备份或同步仓库的人可使用其中保存的 SSH 凭据**，包括密钥库私钥和出站代理凭据。只向可信位置同步和备份，并单独保管口令。分享包和外部导出不含可用密钥，仍含主机定义、主机密文和口令保护的密钥封装。旧备份和 Git 历史中的密钥不会随当前文件删除而失效。
- 外部身份文件本身、用户证书、伴随公钥、Agent 配置、设备代理和授权均需在目标设备另行准备或核准。信任单独保全 `stateDir/ssh/known_hosts`（OpenSSH 文本）、现有 CA 范围及指纹记录。系统 OpenSSH 配置和 Agent/Herdr 全局数据归原所有者。
- Vault `.huhu/ssh/` 保存主机目录、转发规则、工作区模板、快捷命令、连接偏好、监控面板，网关策略为 `.huhu/gateway/tool-access.json` 的 formatVersion 1。按需保全仍要重建的规则/布局和授权清单。插件运行目录另有 Audit、exec/host intents NDJSON、传输恢复和终端录制；仅按用户需要保全实际历史与未完成传输的来源/部分文件。对外证据只用脱敏副本，用户项目文件与外部全局数据由原所有者维护。

## 四节点夹具与性能复测

[startWorkbenchTopology](workbench-topology.ts) 复用现有 ssh2 fake server。A 只在 127.0.0.1 上监听一个临时 TCP 端口，B/C/D 各使用临时 Unix socket、虚构 .invalid 主机标识和逻辑端口 22。只有上一节点的映射能完成对应 forwardOut，A→D 被拒绝。各节点独立用户、合成密码和临时指纹，结束后回收。它验证 Engine 的 TCP 入口与逐段转发约束。真实网络需要分离网络命名空间和四个 OpenSSH 服务，D 的服务出口另行配置。真实 SSH、密钥、网络可达性实测均为未验证（用户自测）。

真实基线与候选复测使用同一 Linux 主机、CPU/内存/cgroup、Node 24.22.1、同版 OpenSSH 和信任/认证配置。记录接口、磁盘和文件系统、Electron/Chromium 版本、候选 SHA 与 PID。每个节点独立网络命名空间；Engine 只直达 A，A→B、B→C、C→D 逐段验证允许，所有跳跃路径逐项验证拒绝。基线用上文源码提交，候选用 10 冻结的 SHA。固定各链路 100 Mbit/s、单向 10 ms、0% 人工丢包，记录实测相邻 RTT 和吞吐。同一方向统一用相同带宽/时延调节，记录实际调节参数。

| 负载或指标 | 可重复口径 |
| --- | --- |
| 连接 | 已信任的四节点密码连接，预热 5 次后 30 次串行建连+断开；另做一组首次信任/KBI，记录每跳 dialing/trust/authenticating/connected 时间，将人工等待单列。留全样本并报中位、P95 |
| Exec 与终端 | 4 个 pane 保持活动；一个产生持续 64 MiB UTF-8 混合输出，另一个慢观察者延迟 250 ms 消费，活动 pane 发同一序列的 100 次带号短输入。记录已消费回显的中位、P95，校验截断边界、Ctrl-C、通道恢复及 SFTP/转发仍进展 |
| 文件 | 同一 1 GiB 稀疏性关闭的确定性文件（入场记录 SHA-256）双向各 3 次，单并发，按有效字节/墙钟秒记录 MiB/s 与首块耗时；再枚举 10,000 项目录（大小名固定），检查数据与最终摘要 |
| RSS 与事件循环 | 各阶段先空闲 30 秒，压力窗口覆盖完整传输且至少 60 秒，再留空闲 30 秒。每秒分别记录 Engine、renderer RSS；Engine 事件循环用 20 ms 采样的延迟直方图。报告各阶段峰值、结束 RSS、P95 和日志时间戳 |
| 回收 | 30 次连接/关闭、单独复测取消、插件停用、Vault 关闭。在开始、动作完成和完成后 1/5/30 秒按 PID 记录 socket/channel/listener/子进程，确认临时文件、转发和会话租约归零；保存拓扑和 `ss` 观察 |

两版应满足缓冲上限、可交互取消、完整数据和资源回收。延迟/吞吐值及预算等真实基线后确定。fake 夹具的 vitest 耗时只用于检查回归运行，真实性能结果为未验证（用户自测）。
