# 团队、Task、HC 和定时工作

## 先决定交给谁

| 用户或成员的请求 | 路径 | 归谁结算 |
|---|---|---|
| 聊天、查询、群内 @、一般通报 | 原始消息保留 sourceRef 和回复位置。status 只告知，不创建新的工作或等待答复 | Bot 或群主题。只问一次可在原会话直接回答 |
| 「问一下 B」或「让 B 接手」 | question 只求答；handoff 交接明确工作。带双方、目的、材料和目标。接受前所有者不变 | 轻量问答归 Bot；需要追踪、验收或项目出工时登记正式委托。交接后受托者负责工作，入口助理仍保留原处回报责任 |
| 「写一条任务」 | 预览标题、正文、分类、前置、时间和目标。人工用 `tasks.create`，Agent 用 `tasks.agent.create` | 写入后给 Task 链接。创建本身不立即派发。显示将来的自动扫描资格；仅授权建单时不设可被自动执行的目标 |
| 「把任务派给成员或项目」 | 使用现有 Task，或与主人确认新建。先冻结输入，再由 Tasks 向 Bot 或 HomeCLI 投放 | Tasks 保管请求、分支、尝试、问题、回件与最终完成 |
| 「每周汇总」「事件到达就跑」 | 预览并批准 Automations 计划。每次发生向一个 Bot 或群指定成员投放 | 计划运行历史归 Automations。任务、派遣、Wiki、对外投递各持权威回执 |

## A → B/C，B → 项目 D

**例子**　A 负责修复项目 D 的错误提示。A 给开发 Bot B 一条「修复并提交验证记录」，给资料 Bot C 一条「查规范并确认文案」。B 请求项目 D 执行；C 报「还缺测试环境」。A 看到「直属回件 2/2，C 阻塞，等待处理」。D 的回件只计在 B 一层。这里 B、C 的角色只属于本例。

1. Tasks 为正式工作持有根 taskId。现有 Task 继续用 open/completed 与显式完成操作。开放、依赖、最早开始、availableAt、输入版本、执行占用与设备资源在预览、冻结、投放前复核。父子交办关系用 parentDeliveryId；任务的前置依赖只表达先后。
2. 一份 request 包含 rootTaskId、来源、目的、完成条件、材料引用、截止和回报地址。每个接收者一份 delivery，记录 deliveryId、parentDeliveryId、受托对象快照、所授范围、状态和当前有效尝试。接收者不同或条件不同，分别登记。每次尝试关联 Tasks 自有 taskId、runId、dispatchId、attempt、输入修订和摘要。Bot 的运行用 botRunId 区分。
3. **适配 Tasks 现有独占模型。** 同一个 Task 的同一输入不能被并发占用两次。多路分派为每条需要独立执行的边创建并绑定独立 Agent 子任务，复用该子任务的单路 dispatch。单目标已有可执行任务可直接绑定本项。子任务建单意图以 rootTaskId、deliveryId 固定，空档恢复取回同一 ID。换尝试复用原子任务。父任务的详情聚合边，子任务标明来源，不进入无关的自动扫描。正式边写入和投递意图一起落盘，禁止先发后补关系。
4. Bot 接收端用 dispatchId 和输入摘要去重，先落入自己的待办再回受理。回执通过 Tasks 核验身份、当前尝试、交付条件与附件摘要。发问绑定原尝试和有效回答人，只允许一份当前答案，续问和补充沿原绑定。交接工作区失败回滚归属，结果未定时冻结继续交接。
5. B 向 D 再派前检查目标链无环、深度/数量/并发预算、资源授权和项目范围。转委托取原授权、转授上限和接收方权限交集。B 无权执行时不能请 D 代办；请求主人另批新意图。HC 内部子成员仅依据实际报告展示，不重复建 Tasks 边。
6. response 记录来源 attempt、类型、说明、证据引用、时间和送达凭据。当前有效结果为完成、阻塞、拒绝或失败，可计入「已回件」，普通状态、接单、过期及旧尝试不计。每条边至多计一次，分母为当前未撤销的直属应答边。重试后上一结果入历史；阻塞解除后的新结果取代同一边显示。只按可见分支计算，另有隐藏项时不披露其数量。变更完成条件要重验。
7. 交回报告后由有权负责人检查证据，未解阻塞、必要回件缺失或未决副作用均阻止正常验收。退回重办或显式取消分支要记录理由。Tasks 完成、入口回复已送达、项目终端已回收三项分别显示。外发失败只对账外发，不重办项目。

## 项目端必须真的通过 HC

[当前接线](https://github.com/NAMEWTA/huhu/blob/59031d4df40f1ee1ca1a5328740be53750e3c1c3/plugins/homecli/src/engine/dispatch-capabilities.ts)限定 `plugin:tasks`。[生产注册](https://github.com/NAMEWTA/huhu/blob/59031d4df40f1ee1ca1a5328740be53750e3c1c3/plugins/homecli/src/engine/index.ts)已支持交互 Pi，但正式 provider 目前装配受控 Codex；[本机写入资格](https://github.com/NAMEWTA/huhu/blob/59031d4df40f1ee1ca1a5328740be53750e3c1c3/plugins/homecli/src/engine/dispatch.ts)、[远端凭据](https://github.com/NAMEWTA/huhu/blob/59031d4df40f1ee1ca1a5328740be53750e3c1c3/plugins/homecli/src/engine/remote-task-dispatch.ts)也有专用条件。仅把 provider 字符串改成 pi 无法交付。

**选定路径**　Bot 工具请求 Tasks 派遣 → `createAgentDispatchExecutor` → `homecli.workspaces.targets` 冻结目标 → `homecli.runs.dispatch` → HomeCLI 受控 Pi 项目执行 → 宿主官方 HC。保留 HC 提供的可观察、可接手终端。新增 Pi 对现有 `DispatchProvider` 的受理证明，并更新只允许 Codex 的相关验证点、回答、停止和远端回执。现有非 Bot 项目不改默认执行器。Bot 主会话仍由自己的 Pi RPC 承载，不在终端内再嵌套 PTY。

| 阶段 | 开发契约与可核验结果 |
|---|---|
| 选择 | 信任已认证 machineId、coreId、spaceId、spaceRevision、worktree、目标配置摘要。按目标机真实安装和运行账户分别探测。第一条路径仅选受控新建 Pi；已有会话只在能验证原托管身份与输入所有权时续办。任意用户终端、旧原生历史均不可作为替代。 |
| 隔离 | 先用 HomeCLI 现有工作树能力分配工作区和基线提交。只查默认不启 worker。项目读写按明确 profile 获批。写入仅限指定工作树和经批准的检查，工作树只隔离改动，不能充当安全沙箱。受控工具只读写受限路径，命令须由宿主在具备边界的执行环境核准。不能限制时拒绝相应操作。 |
| 启动 | 由 HomeCLI 官方 Core 客户端在确定的本机或远端启动交互 Pi，显式 cwd 和可信入口，排除同名模板覆盖。记录启动意图、完整 HC 地址、连接上下文、原生会话和代次。远端按目标机解析路径与账号；不可用不改投本机。不得从共享终端取保险箱密钥。 |
| 就绪和投放 | 使用随 Huhu 交付的受信 Pi 扩展，在 `session_start` 与 HomeCLI 校验预留启动、确切原生会话、受控工具清单和工作目录。沿现有 owner 获取输入权，复核准入后只交付一次。用受控扩展收到的唯一工作引用向宿主领取冻结正文，不把不受信文本作为终端命令。 |
| 原生受理 | 扩展在已匹配输入进入 Agent 轮次后，通过受保护的本机通道提交本次执行绑定、输入摘要和唯一受理 ID；宿主按原生会话与轮次证据交叉验证，再写 ProviderAcceptance。受理前的 `core_written` 仍可能未知。不可用终端文字、屏幕截图、模型自述或进程退出代替。 |
| 回件 | 复用 HomeCLI 回执持久化、远端传输和校验。每份回执绑定 vault、machine、core、task、run、dispatch、attempt、session、摘要与类型。远端在目标机生成，走已认证连接取回；凭据与工作文件分离。项目 worker 不持有 Tasks 通用写令牌。报告含变更基线、工作树、文件/diff、检查命令与结果、未做项，按适用内容提供。 |
| 继续与接手 | `runs.inspect`、`runs.answer`、`runs.stop` 和对应 inspect 都回原尝试。待答进入 Tasks，已确认停止才释放。人工接管先交接输入权，禁止同时自动输入。打开历史、跳转工作区或阅读产物永不触发派遣。回收只针对本次创建且确认空闲的 worker，保留证据和有未保存内容的工作树。 |

入参和接受态沿用 `dispatch-store.ts` 和 `dispatch-capabilities.ts`。`accepted` 要有匹配的 providerAcceptance，`busy` 排队后重新检查，`unsupported` 给具体能力差距，`not_sent` 只表示可证明未投，`unknown` 占用保留。断线先用原键查 receipt、worker 和产物，未决不得另发。重试创建新尝试须已有明确终态或经有权人处置原风险。旧回件入审计。只有明确未启动的自动化卡允许主人原内容再发一次，先原子认领，禁止在查询和重连时触发。

## 一条计划怎样产生零个或多个 Task

- 复用 `registerTaskAutomationPlans` 的注册模式，Bot 提供拟新增的「交给助理」「投到群主题指定成员」「整理私人记忆」动作。现有任务模板、扫描、跟进和提醒仍用 Tasks 动作。只有需要语言处理或协作时才唤起 Bot。
- 计划保存 actionId、版本、目标 botId 或 groupId/threadId/memberId、用途、授权引用、输入、时区、漏跑策略和回报位置。模板初始暂停。自然语言先走 `automations.plans.preview`，展示下一次触发和可能写入；主人确认后调用统一管理入口。Bot 详情只按 planId 打开同一条计划。
- 时间入口沿用 once、interval、calendar、cron。用中心的 effectiveZone 和 slotKey，夏令时跳点、折返、睡眠、漏跑由中心裁决。默认跳过过期批次并留痕；明确允许补跑才补最近一次，禁止自动连发。手动运行以独立 intentId 记录。修改只影响未来，已冻结发生保留原内容并复核当前授权。
- 当前活跃 `PlanScheduleSchema` 无事件，`OccurrenceSchema` 仅 scheduled/manual。**新增事件必须贯通 Automations** 的类型、持久化、触发入口、历史、预览、权限和恢复。只接受已鉴别来源与稳定 eventId，按来源实例、事件、计划去重。忽略本计划引起的反馈事件，限制委托链回环。不从另一份含 event 的旧类型推断已接通。
- 中心先持久化 occurrenceId、plan 引用、frozenInputRef 和 operationRef。Bot 接收持久化后返回 accepted 和 domainRef。中心按操作引用检查，区分确认未受理、已受理与未知。每项写动作使用 occurrenceId 加稳定业务步骤和目标作幂等意图，创建 Task 后保存 taskId，派遣另用 dispatchId。多项结果保留各自 effect；超过中心现有单次明细上限时引用领域批次详情，不丢弃未完成项。
- 纯摘要只回主题；发现缺陷先查同一项目与来源是否已有开放 Task，匹配则关联或按授权补充，无匹配才按已批规则建单。选择既有任务按输入版本与占用再判定。创建、派遣、投递任一步未知时只查对应原回执。计划运行结束不会自动验收 Task。删除计划不删除 Task 或历史。
- 到期时重验成员、Bot、来源、目的地、插件、工作区和授权。失效则跳过或失败并给原因。受理前暂停阻止新投放，已受理工作另行取消。记忆整理只读本 Bot 的待整理材料，按[私人记忆规则](home.md)交回提案。
