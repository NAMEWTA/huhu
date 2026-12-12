# 虎虎 BOT · Orca 对照与验收目录

**上游基准**采用 `stablyai/orca@b26ef56709c76065ede3aa27da2d14c14906baaa`。以该提交的 Bot 产品文档、运行时注册、RPC 方法和实现为依据。方法索引保留该提交的行号，其他链接定位到文件。与 12 月 9 日旧样本的差异见[研究台账](research.md)。本表描述 #29 的目标行为，交付文档不代表功能已实现。[固定提交][rev] · [Bots 使用流程][quick] · [Bot RPC 注册表][rpc]

**如何签收。** “直复”指保留所列对象、时序和可观察行为。“等价”指 Huhu 采用自己的宿主、存储或 Web/H5，需用相同的成功、拒绝和恢复场景证明等价。“协同”指列出的已有领域负责写入和运行，虎虎 BOT 必须完成实际接线并提交联验记录。“门控”指目标保留，当前发行依赖实际能力或服务；接受缺失能力的正确反馈只验收该分支，功能本身另保留缺口。没有通过记录的行保持待验。

## 从上到下的运行结构

| 编号与职责 | Orca 的实际机制 | Huhu 复刻落点与验收 |
| --- | --- | --- |
| A1 宿主与装配 · 等价 | Runtime 组合 BotController、BotWork、BotItems、共享服务和变更通知；Bot 的结构化会话宿主首次使用时才安装，关机中的后台任务可拒绝启动。[组合根][runtime] · [宿主取得][lazy] | Engine 面向指定 Vault 和执行机器装配同一 Bot 服务，Web/H5、桌面壳和外部 CLI 接同一命令。建 Bot 不启动模型。开两个页面只产生一次工作；关页仍运行；停用与宿主重启分别留下可解释的记录。 |
| A2 定义、注册、能力 · 直复 | 注册项将 agent 定义与 adapter 绑定。重复 ID、声明能力但缺少对应实现会在注册时拒绝。实时能力只可收窄声明。运行时目录把具体注册装入宿主。[定义][def] · [注册与校验][reg] · [装配目录][registrations] | 产品只注册 Pi。用测试替身证明新增一个非 Pi 实现只需提供定义、实现、装配和契约测试；虚报能力、重复键、未知 ID 分别拒绝。业务层不导入 Pi 类型，测试替身不能通过生产配置启用。 |
| A3 会话归属与协议翻译 · 直复 | Host 处理采集、任务队列、可见事件与收束；Router 通过 session 的 owner 将 open/dispatch/cancel/answer 等路由回原适配器；协议携带启动代次和 fence 防止过期写入。[路由][route] · [适配协议][adapter] · [运行时装配][pireg] | 分离稳定的 Bot、会话、轮次、操作与具体宿主绑定。保留原挂靠信息和不透明恢复标识。重复提交、迟到事件、错宿主、错代次、凭据切换、取消与进程退出逐项测试，不能静默走另一个 harness。 |
| A4 Pi 真实接入 · 直复 | Pi 注册通过工厂构造 PiRpcSessionAdapter、解析启动参数、接收生命周期与子任务证据，持久化恢复点。其定义分别声明 compact、image、steering、portable fork/rewind 等能力，threadGoal 为 false。[Pi 定义][pidef] · [Pi 工厂][pireg] · [具体适配器][piadapter] · [启动][pilaunch] | 首发使用已有 Pi 原生 RPC；实际安装版本、账户、工作目录、会话文件、对话输入、工具与退出均由 Pi 适配。每项功能按实际版本和已实现的宿主协作分别验证。portable fork/rewind 包含宿主职责，不能根据一个布尔值承诺已完成。 |
| A5 原生记录、业务事实、视图 · 等价 | Bot Home 生成的宿主入口与只在缺失时创建的 SOUL、MEMORY 分开；Orca 的 Bot 工作项用事务、版本、事件和待投递标记维护。[Home][home] · [工作项存储][itemstore] · [读模型][itemsruntime] | Vault 内以 MD、JSON/JSONL 保存对应权威事实，Pi 保留自己的原生历史；SQLite 只作可重建索引。重建索引后能找到原工作项、待处理投递和会话；改名与重装不覆盖用户人格；进程 COMMIT/ACK 间中断后不双发。 |
| A6 权限与读写边界 · 直复＋等价 | 外部请求者、运行账户、消息签名者与设备各有归属；能力由宿主校验，模型被告知的行为约定另行描述。[权限与规则][security] · [准入和撤销][access] | 分开记录 requester、acting Bot、host、accountRef、target、grant 与 origin。只读用户可查看获准内容，不能通过发送、回答、分享或 CLI 绕过。权限不足、撤销、并发重复批准分别返回真实结果。 |

## 虎虎 BOT 的业务与工作台

| 编号与业务 | Orca 可核对的行为与源码 | Huhu 交付和验收 |
| --- | --- | --- |
| B1 名册、Home 与生命周期 · 直复 | 新建/模板、命名与头像、主机和执行器、人格、主会话、暂停/恢复、全局开关、删除和用户资产归属。上游全局开关默认开启。[用户路径][quick] · [控制器][controller] · [Home 文件][home] · [RPC][botmethods] | Huhu 的 Bot 插件按 Vault 显式启用，默认关闭。启用后从空 Vault 发出两个重名请求，验证稳定身份、显示名策略和隔离；编辑人格、项目、能力后关闭再打开；暂停阻止新工作，已有工作可查；删除列明会话、授权、自动化、工作区和个人资料的处置，清理失败可重试。 |
| B2 创建提议、首次任务与导入 · 直复＋协同 | Bot 可提议创建，由所有者批准；首次对话收敛目的。模板可带技能和默认暂停的自动化。导入提供差异计划，选择性接收人格、记忆、技能、定时和工具线索；可更新已有导入结果。[首次工作][quick] · [模板应用][template] · [提议结果][offer] · [导入细则][imp] | 对照[24 个模板及技能](tasks/01-bot-home-and-identity.md)，实例资料只初始化一次，技能从全局引用，事件规则在首次对话选择目标后才生效。用空白、模板、导入和会话内提议四个入口验证落到同一创建命令。取消不得创建 Bot；双击创建只有一个 Home。导入预览标明转换、跳过和待重连，保留人工编辑，定时默认暂停，由自动化领域接管。 |
| B3 对话、能力与外部材料 · 直复＋等价 | 每个 Bot 可保有多次聊天、附件、命令、模型选项和原生工具回合。结构化 Chat 呈现队列、工具/子任务、问题、重开、复制会话与可能的终端接续。[结构化 Chat][chat] · [Bot 聊天读写][chats] · [Pi 定义][pidef] | Web 建立对话并发送文字/图片，H5 查看同一回合、回答 Pi 问题。分别验证附件归属、队列、取消、可用命令/模型与真实工具结果；不可用的交互或终端能力按目标设备说明。每 Bot 的 Pi 扩展集在初始化前确定。 |
| B4 工作项与人工处理 · 直复＋协同 | 状态为 planned / working / waiting / needs_you / done / canceled。可建、更新、评论、链接、转派、完成、取消；可关联 dispatch、PR、文件、URL、automation。外部依赖等待与等待人作答不同。结案前能查有无运行中的 worker、等待或 PR。[工作项契约][items] · [写入和恢复][itemsruntime] · [转派][quick] | 虎虎 BOT 持有独立 Bot 工作项和 Bot 决策。关联正式任务后，Tasks 持有任务根、派发、状态迁移和回执；虎虎 BOT 通过 rootTaskId、requestId、deliveryId 及其权威回执读取投影并关联 Bot 对话；父子投递用 parentDeliveryId 关联。所有正式转派和签收通过 Tasks 命令完成。同一宿主可改派给自己或另一 Bot，转派保留评论/链接/状态。待答题可从首页直达；标记已读不作答；外部等待不能计作需我决定；旧版本修改或错误受理人有明确冲突。 |
| B5 群组、成员与主题 · 直复＋门控 | 群组有成员、排序、独立 thread、消息、turn rows、停止、删组。@ 成员触发相应工作，在原帖下关联答复。跨宿主群至少有一个本地成员且名称可区分；上游对远端组的发帖、附件和停止有能力限制。[群组 RPC][groups] · [提及、转交和去重][mentions] · [群组规则][quick] | 创建 A/B 群和独立主题，仅点名的成员处理相应投递，回复进入所在主题；移除成员后旧消息不能再发起工作；重复提及不重复派单。含远端成员的组由托管主机发帖，手机 H5 和配对客户端承接上游的只读视图。图片不转给远端成员；停止本地群不标记远端工作已停止。 |
| B6 跨 Bot 请求、邮件与回复 · 直复 | Bot 邮件区分 question（求答）、handoff（交办）与 status（通报，无回件）。阻止不合适的自发自收、暂停目标及 worker 越权交接。结束钩子按 session/turn 结算该回合回应的请求。[请求策略][request] · [回合结算][settle] · [邮件与 worker][orch] | A 同时请求 B/C，B 再请求另一 Bot 或 HC 时，关联 Tasks 的正式任务根，记录 Bot 请求的父边、发送方、接收方、原问题、结果和证据。每个分支独立处理完成、拒绝、超时、取消、重复或迟到报告，status 不建立等待；页面能从原任务看到每个答复返回哪一条边。 |
| B7 协调者、工作尝试与报告 · 等价＋协同 | 上游 Run 是持久命名空间和收件箱；Task 表达依赖；Dispatch 是一次尝试；Message 记录邮件；Gate 表达人为决策。worker_done 绑定 taskId 与 dispatchId；settled、ended、destroyed 分别有证据。[编排模型、决策与恢复][orch] · [Worker 归属][workrecord] | 虎虎 BOT 负责跨主体请求、答复和报告追踪，正式派发与回执调用 Tasks；[Bot→Tasks→HomeCLI→HC](dispatch.md) 补受控 Pi 受理路径，HC 内部队伍、终端、worktree 和项目规则归 HC。测试一对多、多级、失败重试后旧尝试晚报、待决策、离线状态未知和回收；HC 无相应证据时保留其原始状态并标明缺口。首发 AI 注册表仍仅 Pi。 |
| B8 工作区、交接、产物与接管 · 等价＋协同 | 代码工作可在独立 worktree 执行。工作列表记录 worker、所在机器、工作区和 PR；可把已有工作区交给 Bot；用户可打开工作区查看原始工作和结果。仅所有者可对明确未能启动的自动化 run 点击“再发”：宿主先为该 run 持久领取一次发送权，再将原卡片内容送回所在会话。[用户接手][quick] · [接管][take] · [未启动自动化的再发][resend] · [工作记录][workrecord] | 编排树和详情联动，可打开原会话、查看工作目录/分支、文件、diff、PR 与报告或转入 HC。记录从谁交给谁及接受结果。跨机路径不可达、文件丢失、PR 无权限有分别反馈。两端同时重送一笔未启动的自动化，只允许一次发送尝试；已成功、已消耗机会或归属不符的 run 均须拒绝。 |
| B9 活动、收件箱与多端 · 等价＋协同 | 聊天树和活动可读出主会话、worker 来源和运行状态；搜索按树和用户范围取数。Agents feed 展示进展；实验性 Activity inbox 汇集已结束回合、求助、Needs you 和访问申请，支持已读、未读和清理，求助待解决时不可清除。[树读模型][tree] · [搜索][search] · [收件箱行为及实验状态][feed] | Web 左侧 Bot/群组/线程/派遣树，详情显示来源、目的、等待、报告、产物及可执行动作；H5 逐层导航，返回保持位置。虎虎 BOT 的活动收件视图及获准的通知入口共用事实键并跳回同一对象，现有个人速记 Inbox 保有其原业务。测试新事件→双端查看→答复→双方消除待办；运行中子任务留在活动树，不能因提醒已读而改执行状态。 |
| B10 记忆编辑、溯源、撤回与维护 · 直复＋协同 | 文件有 MEMORY.md 与主题笔记；可 edit、forget、history、undo。整理运行使用禁止工具的回合，产出由宿主应用的变更；源码将可整理的 agent 范围和 Look around 规则分开。[记忆操作][mem] · [Home][home] · [无工具策略][policy] · [支持判定][tidycap] | [Bot 自有记忆](home.md)支持查阅、编辑、溯源、撤回编辑与遗忘。独立 Wiki 写入另获授权。用两位 Bot 及并发人工修改测试归属、冲突和 Undo；手工和定时整理使用同一服务，实际验证 Pi 回合无执行工具。 |
| B11 定时、事件、主动察看与建议 · 协同＋门控 | 定时/事件触发可定向 Bot 或群主题。Look around 定期只读收集建议；一次性等待/到期、记忆整理和用量限制恢复与宿主自动化协作。该提交的 Look around 仅允许 Claude/Codex，Pi 不在该只读名单。[调度绑定][lookbind] · [能力名单][look] · [自动化运行][auto] · [等待结束][wait] | 自动化是定时的唯一入口。Bot 详情引用同一 planId，支持手动触发、暂停、修改、删除、记录漏跑及结果流向。群成员撤销后拒绝触发；跨端暂停即时可见。Pi 的主动察看保留其入口、条件和验收任务，验证宿主只读约束前返回明确不可用，不能用提示词声明通过。 |
| B12 谁可以请求、连接与外部渠道 · 协同 | 分开外部请求者、Bot 对外身份、工作账户和回传线程。Slack、GitHub、Linear、Google 与 Webhook 入口不同；Google 主要提供工具/事件。RPC 另含 Discord、Telegram、飞书/Lark、Composio 与 Bot 工具管理。[渠道与身份][connect] · [RPC 全集][rpc] · [访问批准][access] | 渠道插件负责身份关联、签名、凭据、重试、范围和来源线程；虎虎 BOT 负责准入后的请求、委派、回复、去重和原路回传；Automation 负责触发规则。渠道逐个验收请求/事件/工具适用角色，覆盖送达、重复、撤销、过期、拒绝、重连、来源方回执。未配置渠道展示实际缺失项，不能用 Web 收到一条消息代替真实渠道证据。 |
| B13 Bot 工具、技能、项目范围和登录 · 等价＋协同 | 不同 Bot 可装配不同工具、项目技能和授权。会话启动时注入工具、上下文及回合范围，工具健康诊断与登录状态可查询。[Bot 工具][tools] · [上下文装配][wiring] · [Bot 范围][botmethods] | [技能集中安装和逐 Bot 链接](home.md)，由[提供插件与受限网关](tools.md)确定可用动作。MCP 逐来源逐工具授权。本轮 Pi 桥禁止外部发现旁路。记录实际加载与调用结果，未启用的包不能初始化。 |
| B14 共享包、团队访问与手机授权 · 直复＋等价 | 导出/发布/预览/停止分享处理可复制的包；团队账号/邀请管理的是运行中 Bot 的访问；手机授权另外绑定已配对设备，可接受、拒绝和撤销。三种授权范围不同。[包内容与筛选][pkg] · [分享与停止][share] · [团队邀请][team] · [手机授权][phone] | 分别测试包预览→选择→导入副本、邀请→接受/拒绝→仅授权 Bot、已授权用户在 H5 的设备能力和撤销。复制包不传用户密钥/会话；撤销访问阻止继续读写原 Bot，已生成副本有独立身份。没有账户/设备授权后端时，在该行保留依赖、边界及真实联验欠项。 |
| B15 本机、远程执行主机与手机接续 · 等价＋协同 | 上游区分本机、SSH 目标、独立远端 Server 和独立云 VM；手机访问配对宿主。离线恢复和停止需要运行机器提供权威证据，云中继、主机和客户端各有职责。[主机模型][hosts] · [移动行为][mobile] · [联邦 worker][orch] | Windows 启动的本地 Engine 与 Linux Server 以同样 HTTP/WS 契约提供 Web/H5。跨主机保留 hostId、Vault、可执行位置和权限；受管主机、SSH/HC、持有会话的主机分别标识。测试关页、断线、换设备、失联和恢复。Orca 部分 macOS/Linux 本机会话可跨应用重启保持工作，Windows/远端则随应用结束。Huhu 分别记录桌面壳重启、Engine 重启、原进程仍可附着与原生历史可恢复的实测结果，不推定同等进程存活。本机命令与远端同名路径不能混用。 |
| B16 业务联动与宿主外围 · 等价＋协同 | Orca 还提供 CLI、原始终端、Git/worktree、文件编辑、浏览器、代码审查、远端服务等独立工作台能力；Bot 案例把外部请求、执行和交付串起来。[平台目录与场景][readme] · [业务案例][cases] · [工作区与远端][hosts] | #29 验收 Bot 与这些能力的交界：以 CLI 发起/读取同一委派，从结果回访原文件/PR、由授权用户查看工作区/接手、返回原会话。编辑器、Git 操作、终端/PTY、云计算和配对传输本体由相应宿主拥有。未具备的连接要列出依赖与缺失用户动作；不能把第三方平台可用性或整套 IDE 重写计作 Bot 的验收成果。 |

## 相对旧样本的新增入口

- B3 [接续主聊](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-chat-tree.ts)按原会话、目标会话和主人身份核验，旧会话仍可回看。B9 [本人请求查询](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-asks.ts)以运行身份识别 Bot，禁止靠可填的 sessionId 读取他人待办。
- B12 [Telegram](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts) 和[飞书/Lark](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts)分别覆盖配对、准入、断开和诊断，按[渠道表](channels.md)单独联验。上游保留的旧客户端空应答不在 Huhu 重造，审计记录处置理由。

## 从注册表复查遗漏

该固定提交的 `BOT_RPC_METHODS` 装配了 **41 个注册项**。注册项可包含一组子方法，以下索引覆盖 41/41 项。递归展开得到 234 个不同的已注册方法。每个方法的上游源文件、精确行号与对应业务行见[完整方法索引](source/orca-bot-rpc.md)。它用来检查代码入口的归属；用户行为、共享宿主和故障分支仍按上面各行验收。更新上游版本时应展开组内新增/删除的方法、调用方权限与共享规则，附差异记录。[固定注册表][rpc]

| 业务入口 | 上游注册符号 | 对照行与核验点 |
| --- | --- | --- |
| Bot 基础 | `BOT_METHODS` | B1–B3、B9–B10、B13；展开该组还应逐个核对聚合的 kickoff、chat、memory 等子方法。 |
| 创建与导入 | `BOT_CREATE_OFFER_METHOD`、`BOT_REMOTE_OFFER_METHODS`、`BOT_OFFER_ANSWER_METHOD`、`BOT_TEMPLATE_METHODS`、`BOT_IMPORT_METHODS` | B2、B15；本机和配对主机均须核对提议的发生地和接受者。 |
| 工作与交接 | `BOT_TAKE_OVER_METHOD`、`BOT_RUN_SEND_AGAIN_METHOD`、`BOT_WORK_METHODS`、`BOT_ITEMS_METHODS`、`BOT_REQUEST_OUTCOME_METHOD`、`WORKTREE_RELEASE_BOT_HOME_METHOD` | B1、B4、B6–B8；工作区释放与工作结案分别验收。 |
| 群组与准入 | `BOT_GROUP_METHODS`、`BOT_ACCESS_METHODS` | A6、B5、B9、B12。 |
| 主动察看与整理 | `BOT_LOOK_AROUND_METHODS`、`BOT_TIDY_UP_METHODS` | B10–B11。 |
| 共享 | `BOT_SHARE_METHODS`、`BOT_TEAM_SHARES_METHODS`、`BOT_SHARE_PHONE_METHODS`、`BOT_SHARE_RECEIVE_METHODS` | B14–B15。 |
| 渠道与身份 | `BOT_SLACK_METHODS`、`BOT_LINEAR_METHODS`、`BOT_GITHUB_METHODS`、`BOT_DISCORD_METHODS`、`BOT_TELEGRAM_METHODS`、`BOT_LARK_METHODS`、`BOT_CONNECT_METHODS`、`BOT_CONNECTOR_OFFER_METHOD`、`GOOGLE_SETUP_METHODS`、`GOOGLE_SETUP_SAVED_KEY_METHODS`、`BOT_LINKS_METHODS`、`BOT_CONNECTORS_METHOD`、`BOT_COMPOSIO_METHODS`、`BOT_COMPOSIO_EVENTS_METHODS`、`WEBHOOK_METHODS` | B11–B13；分别覆盖申请、连接、设置、保存账户引用、读取、接收事件、回传与断开。 |
| 工具与外部服务 | `BOT_TOOLS_METHODS`、`BOT_TOOLS_HOST_MCP_METHODS`、`BOT_TOOLS_OWNED_SIGN_IN_METHODS`、`MCP_SERVER_METHODS`、`MCP_SERVER_SIGN_IN_METHODS`、`MCP_SERVER_PASTE_METHODS` | A6、B13；覆盖 Bot 私有配置、宿主共享服务和所有者登录的作用范围。 |

## 联验样例与覆盖记录

1. **从单人请求到团队交付。** A 收到工作项，请 B 修复问题、请 C 查规范并核对文案，B 将代码子任务委派给 HC。C 等待用户决定。H5 回答后 C 回到原分支，HC 返回工作区、报告和产物，B 汇总，A 结案。导出任务、父子边、请求、响应、各次尝试、操作者、最终产物及事件顺序，可直接复现 B4–B9。
2. **从外部事件到原处回复。** 使用一个实际配置的渠道在测试线程投递两次同一事件。只生成一个工作项；可在原处收到一次正确归属的结果；撤销授权再投递应拒绝。每个其他目标渠道按其实际角色分别提供联验，Webhook 触发和 Google 工具调用各自有专属断言。覆盖 B8、B9、B11、B12。
3. **从创建到归档的所有者操作。** 从模板或导入评审生成 Bot→检查工作区/权限→给 A 启用真实 Pi 扩展→两端发起、答题、重开→编辑/撤回记忆→群组或共享→撤销→暂停/删除。中断后检查调度、邀请、写权限和未清理进程。覆盖 A1–A6、B1–B3、B5、B10、B13–B15。
4. **失联与恢复。** 按“用户意图已保存”“Pi 已受理但未落盘”“工具可能已执行而结果未知”“上游已确认退出”分别注入中断。逐项保存可追溯记录、用户可做的下一步和恢复后投影；重送旧代次结果不能关闭新的尝试。覆盖 A3–A5、B6–B9、B15。
5. **维持逐项登记。** 工程验收为每一行附固定基线、实现 PR/文件、测试场景与命令、设备和版本、真实产物或回执、当前状态。对协同项记录领域和依赖入口；对不能复现的能力记录具体原因和解除条件。更换上游 commit 时对照 Bot RPC 注册、产品文档、运行时目录和测试增删项，并更新此表；不能仅凭首页截图或单次 Pi 聊天结束关闭 #29。

复刻时记录固定提交与 Huhu 对应位置，产品验收以实际接通的 Huhu 服务为准。[上游项目资料][license]

[rev]: https://github.com/stablyai/orca/commit/b26ef56709c76065ede3aa27da2d14c14906baaa
[license]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/LICENSE
[quick]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/bots/index.mdx
[rpc]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts
[runtime]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/orca-runtime-bots.ts
[lazy]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-structured-host.ts
[def]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/native-chat/agent-session-wire/providers/structured-agent-definition.ts
[reg]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/native-chat/agent-session-wire/providers/structured-agent-registry.ts
[registrations]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/agent-session/installation/structured-agent-runtime-registrations.ts
[route]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/native-chat/agent-session-wire/providers/structured-agent-session-adapter-router.ts
[adapter]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/native-chat/agent-session-wire/providers/structured-agent-session-adapter.ts
[pireg]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/pi/rpc-runtime-registration.ts
[pidef]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/pi/rpc-agent-definition.ts
[piadapter]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/pi/rpc/rpc-session-adapter.ts
[pilaunch]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/pi/rpc/launch/rpc-launch.ts
[home]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-home.ts
[itemstore]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-items-schema.ts
[itemsruntime]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-items-runtime.ts
[security]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/bots/security.mdx
[access]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-access-host.ts
[controller]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-controller.ts
[botmethods]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts
[template]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-template-create.ts
[offer]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-offer-answer.ts
[imp]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/bots/import.mdx
[chat]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/agents/native-chat.mdx
[chats]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-chats.ts
[items]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-items.ts
[groups]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts
[mentions]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-group-mention-handoffs.ts
[request]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-request-policy.ts
[settle]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-turn-ended.ts
[orch]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/cli/orchestration.mdx
[workrecord]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-work-record.ts
[take]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-take-over.ts
[resend]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-run-send-again.ts
[tree]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-chat-tree-host.ts
[search]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-chat-search-host.ts
[feed]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/activity.mdx
[mem]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-memory.ts
[policy]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-look-around-policy.ts
[tidycap]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bot-types.ts
[lookbind]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-look-around-runtime.ts
[look]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-look-around.ts
[auto]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/cli/automations.mdx
[wait]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-waits.ts
[connect]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/bots/connectors.mdx
[tools]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts
[wiring]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-structured-session-wiring.ts
[pkg]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/sharing/bot-package-content.ts
[share]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share.ts
[team]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-team-shares.ts
[phone]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share-phone.ts
[hosts]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/ways-to-run.mdx
[mobile]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/mobile.mdx
[readme]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/README.md
[cases]: https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/docs/site/content/docs/bots/use-cases.mdx
