# 【Personal Bot】完整复刻 Orca 架构与协作业务流，首版仅接 Pi，预留自研 SDK 的 Harness 接口

来源：<https://github.com/NAMEWTA/huhu/issues/29>。2026-12-09 重订，以下为本次 Issue 正文。

---

## 产品决定

**完整复刻 Orca 的 Personal Bot 架构、设计模式和业务流。首版 AI Harness 只注册现成的 Pi Coding Agent，后续自研 SDK、Coco 或其他实现接同一个宿主接口。** Bot 是用户长期拥有的工作伙伴，有身份、主机、工作区、人格、记忆和团队关系。一位 Bot 可以有多段会话；一次工作可以经过多位 Bot、项目 worker 和人，最后回到原来源。

本版对照包括 6 个架构层面、16 组业务，以及从 Orca 的 Bot RPC 注册表展开的 [39 个注册项、210 个去重方法][leaf]。结构化会话、编排、自动化和宿主等独立注册的接口另按业务链追溯。当前交付为开发规格和交互原型。#29 是唯一实施票，独立于七成员全局批次。#23、#26 已归并关闭。本次以 [Huhu a1c0c2a][h]、[Orca 945b86f][o]、[Pi 3a29887][p] 为代码依据。完整开发包在[原 Change 入口][brief]。

## 1. 用户应能办成的事

负责人 A 从工作台、外部渠道或计划接到“核对客户端显示的服务端错误”。A 给 B 和 C 派两份完成条件不同的请求。B 把修改交给项目 D 的 HC，在隔离工作区执行；C 等用户在手机补充测试环境。D 回传测试和 diff，B 汇总证据，C 回报阻塞，A 查看“直属回件 2/2，C 阻塞，根任务待验收”。A 可进原工作区、追问某一分支，完成核验后将结果送回发起线程。

复刻时须保留以下业务能力。每项均需有固定上游代码、Huhu 实现位置、成功和失败用例。[完整架构与功能对照][parity] · [产品规格 P01–P21][spec]

| 业务域 | 交付与签收要点 |
|---|---|
| 身份、Home、首次上工 | 名册、头像、角色、所在主机、工作区、人格、记忆、项目与技能；空白创建、模板、导入和 Bot 提议创建。主人确认提案才创建，多设备只生成一个 Home。模板目录覆盖六类 24 个模板。时间计划初始暂停，事件规则在首次对话选择目标并确认。支持暂停、恢复和删除处置 |
| 会话、工具与人工输入 | 长期身份、可恢复会话和短期执行分别管理。支持多会话、消息/附件、工具调用和结果、待回答、取消、恢复；声明的可选动作按有效能力启用。浏览记录无需启动模型 |
| 工作项、Home 活动和待办 | 计划中、办理中、等待外部、需要你、完成、取消。保留评论、链接、附件、工作区、PR、同宿主改派与结案；读提醒不会回答问题。能看清在等 CI、等其他 Bot，还是等自己 |
| 群、线程与团队 | 成员、顺序、多个主题、@ 定向唤醒、回复关联、停止与移除。跨宿主组按托管主机和成员资格核验；含远端成员时由托管主机发帖，H5 对应上游手机的只读视图。图片不转发给远端成员，停止群轮次不表示远端工作已停止 |
| 跨主体委托与项目 worker | question 等待答复，handoff 移交工作，status 单向通报。每接收方一份投递；Run、Task、Dispatch、Message 与 Decision Gate 分层。分叉、重试、迟到回件、拒绝、阻塞、过期独立核对；HC 内部成员沿原项目规则执行 |
| 工作区、证据与接手 | 在工作区处理，打开文件/diff/PR、回看报告、人工进入现有会话。工作区移交被拒须恢复原归属；仅经证实未启动的自动化运行允许一次显式再发。选中对象、阅读结果或刷新页面不触发派单 |
| 计划、记忆与建议 | 定时/周期/事件、群主题目标、漏跑处理及运行历史统一归 Automations。私人记忆支持来源、编辑、遗忘、历史、撤回及整理。Orca 此版本的主动巡看 Look Around 限 Claude/Codex；Pi 只读约束经真实验证前明确标为不可用，保留能力缺口 |
| 渠道、工具、准入与共享 | Slack、GitHub、Linear、Discord、Google、Webhook、Composio、MCP 按各自上游角色映射。发问、事件触发、工具调用与答复投递分别取证。授权发起人、Bot 对外身份、运行账号与原线程可追溯。共享包生成独立副本，团队邀请和设备授权控制对原 Bot 的访问与撤销 |
| 工作台、手机与外部入口 | 共享 Web/H5 后端；名册/群、关系树、看板与右侧详情共用权威数据。可进入纯 HC 的实际运行，也可由 CLI/MCP 访问获授权的业务能力。工作区、Git/审查、终端、远端与移动服务的交界均在对照表中登记并联验 |

[Orca Bot 业务入口][orpc] · [Bot 用户路径与远端组约束][oquick] · [编排对象与 worker 回执][oorch] · [主动巡看能力名单][olook]

## 2. 按 Orca 的层次装配

| 层 | Orca 依据、Huhu 落点与强制边界 |
|---|---|
| 客户端与能力入口 | Web/H5、桌面壳和外部授权入口使用 Huhu Engine 的命令与查询。认证上下文确定 Vault、发起人、权限及目标；视图可订阅快照和增量 |
| Bot 控制与协作 | 复刻 Controller、群组运行时、items/work、mail/request、worker、投递回执与活动读模型。Bot 处理身份、会话与业务决策；正式委托和最终验收由 Tasks 拥有；项目细节由 HC 拥有。上游代码见 [Bot 控制器][oc]、[群运行时][og] 和[请求结果][oreq] |
| 结构化会话宿主 | 按需装配，管理唯一写者、队列、代次、提交、命令受理、事件、待答项、取消和恢复。UI、任务、派遣代码只依赖宿主。参考[会话宿主装配][oassembly]和[适配器协议][oadapter] |
| Harness 定义、注册与路由 | `HarnessDefinition` 注册稳定 ID、契约版本、能力、主机/账号探测及工厂；`HarnessRegistry` 校验唯一性和能力与方法一致；`SessionRouter` 按已保存 owner 把会话发回原适配器。参考[注册表][oreg]、[运行时装配目录][oregs]和[会话路由][orouter] |
| Pi 适配器 | 生产注册集合严格等于 `[pi]`。Engine 在选定执行机器用普通管道启动原生 `pi --mode rpc`，Pi 负责现有模型循环、工具、扩展、会话文件。握手、事件翻译、原生路径和账号都在适配器内部。参考[Pi 注册入口][opireg]、[Orca 实际启动][opilaunch]和[Pi 官方 RPC][prpc] |

### 以后开发自己的 SDK，要实现什么

1. 提供一个定义和工厂，在适配器实现新建/恢复、提交输入、接收事件、回答问题、取消、检查与关闭。可选能力逐项声明。宿主接收规范化消息、工具、交互、终结、拒绝或未知结果。
2. 保存 `vaultId / botId / hostId / sessionId / harnessId / contractVersion` 及适配器签发的不透明恢复引用；活动句柄和代次另管。未来内嵌 SDK 可以使用自己的对象、回调和原生会话 ID，无须模拟 Pi 的 JSONL、进程或 PID。
3. 新增注册并跑同一组契约与业务用例。测试使用单独注入的内存适配器，在无 Pi 安装时也能完成派遣、发问、回报和恢复/明确拒绝恢复；对已有会话的请求仍送到原 owner。**当前不实现自研 SDK，不引入 Coco 等第二个生产实现、自动回退或无效选择器。**

Pi 扩展属于另一层。每位 Bot 可选择已安装的 Pi 包、工具、Skills 和模板；验收区分“安装、启用、实际加载、取得真实工具结果”。这类包不注册新的 Harness。完整接口、失败语义和接入步骤见 [Harness 契约与 TypeScript 草案][harness]、[Pi 原生扩展手册][ext]。

## 3. Huhu 接入与数据所有权

| 归属 | 接入位置 | 不变量 |
|---|---|---|
| Bots / Engine | 新增 `plugins/bots/`，使用现有 manifest、Kernel、Cordis 作用域与贡献装配；共享边界 DTO 归 contracts | Huhu 按 #25 在每个 Vault 默认关闭该插件；Orca 的默认值为开启。在途工作持有 Engine 活动引用。页面关闭、连接断开、停用插件、宿主重启分别处理 |
| Tasks | 复用派遣、回执、问题与回复能力；补 Bot 目标、父子委托及查询 | 根 Task 的验收与各分支的送达、受理、回件是不同的事实。无 Task 的普通聊天/通报无需虚构根任务 |
| Automations | 复用统一计划、发生记录和操作入口；从 Bot/群可定位同一个计划 | 新增、编辑、暂停、恢复、删除均能在自动化模块管理。重复 occurrence 不重复执行 |
| HomeCLI / HC | 复用项目、工作区、运行、询问、停止、工作树与会话定位 | HC 是项目执行端，不是第二个 Bot Harness；不嵌套 PTY。未报告的内部成员不从时间、目录或模型文本推断 |
| Vault、Notes 与渠道 | Bot 用户资产在 `Bots/homes/<botId>/`，私有运行绑定在 `.huhu/bots/`；Pi 会话在其原生目录。知识与长期记忆、计划和渠道凭据归其权威模块 | 使用 Markdown、JSON/JSONL 和可重建索引。事务、写者锁、跨主机归属与来源端回执均可恢复。只读访问不成为执行授权 |
| 公共前端 | React/Vite 共享 Workbench 的列表、主从布局、主题与路由；后端采用现有 Node/TypeScript、Zod、HTTP/WebSocket | 手机与桌面看到同一批事实。页内返回保留所选分支，未经授权的标题、人数、路径与新消息不会泄露 |

[Huhu 内置插件规范][hauthor] · [Tasks][htasks] · [Automations][hauto] · [HomeCLI][hhc] · [Notes][hnotes] · [跨 Change 接口交接][coord]

## 4. 运行、失败与恢复

- 同一个会话只有一个写者。先持久记录动作 ID、目标及输入摘要再投放。同一 ID 同载荷返回原回执，同键异载荷报冲突；两次独立的人为同文输入可以各办一次。
- 区分“宿主已接单”“执行端已受理”“工具产生结果”“会话收束”“业务回复”“验收完成”。Pi 的 `prompt` 可以 started、queued 或 handled，`agent_end` 后可能自动重试，`agent_settled` 不等于根任务完成。
- 多端抢答以当前 session/run/generation/dialogId 校验。扩展问题可能早于命令 ACK，同一有效答复只认领一次；进程换代后旧问题失效。用户关页不取消工作。
- 若可能产生副作用后失去回执，先查原会话、工具、项目或渠道证据，仍无凭据标为“结果待核对”。恢复 UI 不得自动重放。取消已请求、远端已停和主机失联分别呈现。
- 远端工作和多设备共享按实际主机、版本、访问能力做裁决。某个驱动未装、服务账号缺配置、设备只读、第三方凭据不可用，各自登记；不能用预览样例或另一个渠道的成功填补。
- 上游同一功能在 Pi、其他 Harness、Windows/Linux、本机/远端上可能有不同能力。每一项差异必须绑定上游证据、Huhu 责任票、可见行为及复验条件。[完整设计][design]

## 5. 分期实施与关闭条件

先完成身份与 Vault、宿主注册/路由、真实 Pi 和会话恢复；随后交付工作项、团队与层级派遣、自动化、私人记忆、渠道与共享；按用户旅程整合 Web/H5。最终以同一候选完成逐项覆盖审计、Windows 桌面与 Linux Server 实包、真实 Pi、HC、手机和授权外部服务的签收。分期演示不缩减总范围。实施前沿用原 Change 的独立[启动条件][goal]。[分票及依赖][plan] · [验证协议][validation] · [原型与走查][preview]

- [ ] 全部 Orca 架构和业务条目有固定代码来源、Huhu 所有者、可操作场景、失败分支、结果和证据。宿主承担的能力有实际联验；尚缺依赖的功能继续留在缺口清单。
- [ ] 生产只有 Pi，测试替身通过同一宿主契约且不依赖 Pi 的进程/文件。真实 Pi 能恢复同一 Bot，会话错配、能力不支持和未知 Harness 明确拒绝。
- [ ] A→B/C、B→项目 D 的委托能从树、看板和详情追查，含并发、拒绝、阻塞、追问、迟到回件、取消和最终验收；已读/CLI 退出不改写业务结果。
- [ ] 创建、模板/导入、群/线程、工作项、外部渠道、共享与撤销、定时、记忆/整理、项目工作区及结果原路返回，按真实能力逐项验收。
- [ ] 真实 Pi 扩展仅在被选中的 Bot 初始化；工具调用、问答、关页、抢答及失联后的结果有原生证据；Windows/Linux、Web/H5、只读/停用和跨 Vault 隔离分别记录。
- [ ] 每张分票以真实执行结果补证；未验证、受上游限制、未实现、失败和通过分开登记。独立 #29 完成并有完整验收证据后再关闭。

[h]: https://github.com/NAMEWTA/huhu/tree/a1c0c2a82165aeb465ae0be57f70eac5ed48164f
[o]: https://github.com/stablyai/orca/tree/945b86fc0a4c5cf9af4bb0e945baf30fd7249850
[p]: https://github.com/earendil-works/pi/tree/3a298874ead360c085477277b7d694bff0ecc1e4
[brief]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/brief.md
[spec]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/spec.md
[parity]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/orca-parity.md
[harness]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/harness.md
[ext]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/extensions.md
[coord]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/coordination.md
[design]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/design.md
[goal]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/goal.md
[plan]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/plan.md
[validation]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/validation.md
[preview]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/prototype-review.md
[orpc]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts
[oquick]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/docs/site/content/docs/bots/index.mdx
[oorch]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/docs/site/content/docs/cli/orchestration.mdx
[olook]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/shared/bots/bot-look-around.ts
[oc]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/bots/bot-controller.ts
[og]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/bots/bot-group-runtime.ts
[oreq]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-request-outcome.ts
[oassembly]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/agent-session/installation/structured-agent-session-host-assembly.ts
[oadapter]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/native-chat/agent-session-wire/providers/structured-agent-session-adapter.ts
[oreg]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/native-chat/agent-session-wire/providers/structured-agent-registry.ts
[oregs]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/agent-session/installation/structured-agent-runtime-registrations.ts
[orouter]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/native-chat/agent-session-wire/providers/structured-agent-session-adapter-router.ts
[opireg]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc-runtime-registration.ts
[opilaunch]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc/launch/rpc-launch.ts
[hauthor]: https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/skills/huhu-dev/references/builtin-plugins.md
[htasks]: https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/plugins/tasks/huhu-plugin.json
[hauto]: https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/plugins/automations/huhu-plugin.json
[hhc]: https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/plugins/homecli/huhu-plugin.json
[hnotes]: https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/plugins/notes/huhu-plugin.json
[leaf]: https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/source/orca-bot-rpc.md
[prpc]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/rpc.md
