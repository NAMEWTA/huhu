# Issue #24 统一业务定时的行为规格

**已签原型**　冻结包 `2bcb489c7590` 于 2026-12-06 确认。默认 LF 检出指纹为 `ea0c9d332a32`，差异仅涉及许可证换行。[两种指纹与恢复方法](prototype-review.md#入口与版本) · [原型入口](prototype/index.html) · [签收范围](prototype-review.md#用户确认)

## 问题与目标体验

Vault 用户打开一个页面，就能看到有哪些业务定时、何时运行、谁负责，以及上次实际做成了什么。模块开发者要能在自己的插件注册动作，为对象自动确保内置计划，或让用户显式创建计划。全新 Vault 可用 Tasks 默认扫描和 Task 页提醒演示两种管理方式，Mail 演示已受理与业务完成之间的差别。新增消费者通过同一注册接口接入，新增测试动作即可验证中心是否需要改动。[Issue 原文及八项验收](source/issue-24.md#验收用例)

## 来源与约束

原始需求调查基线为 `main@b391f0a6`。当前分票状态见[七项接续](../process_2026-12-05-program-issues-21-24-25/handoff.md)。Issue 原始基线为 `5eee0e9e`，两者之间仅有文档提交。行为及共享接口依本 Change 的 D01–D14，跨票先后与写入交接依七项父编排。[原始简报](brief.md) · [决策记录](decisions.md) · [架构与调用示例](design.md) · [批次契约](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md)

复用 Huhu 的 croner、排期工具、全局暂停、SQLite 领取模式及各领域端口。Lead 已按 Issue 中的完整提交核验以下四个上游的 10 个引用文件，实施从复用台账中的固定快照读取。[Orca 的动作详情](https://github.com/stablyai/orca/blob/272f5641458f6f26b3ea95ee154dda1f0f550b61/src/renderer/src/components/automations/details/AutomationDetailActions.tsx#L45-L100) · [T3Code 的来源投影](https://github.com/pingdotgg/t3code/blob/6a00740f738fc6e1b762aee17eeff1673e6a7a54/apps/web/src/components/chat/ThreadAutomationsPanel.tsx#L76-L102) · [Cronicle 的参数声明](https://github.com/jhuckaby/Cronicle/blob/58594f350f695e82b4ef43f1879367540025db71/docs/WebUI.md#L683-L706) · [Kestra 的恢复交互](https://github.com/kestra-io/kestra/blob/61fba4983b322a669bff428aa0f31e49db423a80/ui/src/components/triggers/TriggerEnableDialog.vue#L15-L68) · [复用台账](reuse.md)

来源快照里的 `apps/web/src/components/chat/ThreadAutomationsPanel.tsx` 定位在 T3Code 上游。本仓基线的 Automations 视图入口是 `plugins/automations/src/ui/AutomationsModule.tsx`，Web 入口直接渲染工作台。批次研究提到的 `packages/boot/plugin-manager/...` 与 `apps/web/tests/preview-boot.e2e.ts` 同样是上游路径。[本仓工作台入口](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/apps/desktop/src/web/main.tsx) · [Automations 视图](../../../../../../../plugins/automations/src/ui/AutomationsModule.tsx)

## 管理类型与生命周期

| 用户操作或来源事件 | 可观察结果 |
| --- | --- |
| Tasks 激活，在本 Vault 多次确保同一默认扫描 | 出现一条 `builtin`，默认每 15 分钟。归属、扫描条件、动作和实例身份固定。可读取原因，按定义暂停/恢复、立即运行或改到 30/60 分钟。 |
| 用户在 Task 页、中心或获准的外部入口创建提醒，或选模板再保存 | 均产生 `user`。模板只预填草稿，放弃不产生计划。按 Tasks 来源筛选可同时看到内置扫描和用户提醒。用户不能提交 `managementKind=builtin`。 |
| 插件在对象创建和恢复时 `ensureBuiltin` | 以定义 ID、业务对象、Vault／设备等 scope 唯一登记。并发或再次确保同一版本返回同一实例和修订。每账户、每阶段、每设备都按定义确定身份。 |
| 定义升级，用户此前已调频率并暂停 | 默认值与用户覆盖分存，升级只替换未覆盖部分，保留合法覆盖及暂停。被收紧范围排除或被锁定的覆盖呈现“需调整”，阻止执行。恢复某字段或全部可覆盖项后使用**当前**默认，重新校验。单纯恢复参数不清空用户的暂停选择。 |
| 可信来源通知对象已删除 | 只能由该来源退休其内置实例。未来排期消失，已领取未送的旧发生取消，已受理的领域回执和历史仍可打开。同一失效对象关联的用户计划保留并标明原因。 |
| 删除一条用户计划 | 当前授权与修订匹配时停止未来排期，从活动目录退出。已有发生、冻结版本与效果可依 ID 查阅。用户删除内置实例、伪造退休或换 owner 均被拒绝。 |

分别保存管理类型、领域来源 `source.plugin/object`、动作/目标、创建入口及主体、执行 owner（Vault／设备／连接）、启停意图。计划状态分别投影用户意图、来源/目标可用性和实际调度状态，全局暂停只影响自动调度。中心、来源详情、CLI/MCP 均以同一 `planId/revision` 观察。[D01](decisions.md#d01-动作注册与生命周期归属) · [D03](decisions.md#d03-现役消费者分类定案)

## 动作注册与来源可用性

1. Kernel 的 `provideScoped/useService` 为激活中的请求方绑定真实 `pluginId/origin/grants`。`automations.host` 提供 `registerAction`、`registerBuiltin`、`ensureBuiltin`、`retireBuiltin`。每个动作/定义的 ID 须与注册方前缀一致，插件不能伪造他人来源、修改他人计划，或以内部身份任意改用户字段。外部扩展的 `contributes.automationActions` 经真实安装清单解析，且须获 `automations.register` 授权。预检、到点和恢复均由宿主绑定该扩展、动作、阶段及当前命令修订，通过内部 Dispatcher 入口以 `plugin:<id>` 调用本扩展已声明的精确命令。子步骤只接受已声明并获准的目标。Engine 强制预检和核对的委托调用只读。受信扩展作者须保证其进程的直接 I/O 无副作用，使用实际包核对领域状态和投递计数。退出、换包或撤权使在途绑定失效。重启核对沿用原 `operationRef`，未能核实保持待核实。[生产调用与准入](design.md#外部扩展命令如何进入调度)
2. 动作声明稳定 ID、版本、名称/说明、允许的触发方式、参数 schema、展示/脱敏规则、对象选择器、错过和重叠策略、外部权限。业务处理器提供只读 `preflight`、真实 `execute`，异步/需对账的效果还提供三态 `inspect(operationRef)`（`accepted` / `confirmed-not-accepted` / `unknown`）。内置定义另有默认排期、对象范围、固定字段/原因、允许覆盖字段及操作集合。未登记回调不可执行。
3. 动作目录、筛选、表单和详情由上述声明生成。新增测试插件（含获准安装的外部扩展）只登记一次文本、枚举、对象引用等字段及处理器，即可预览、运行和查历史。无需改中心 UI 选项、时间循环或 Tasks/Mail 源码。用户层始终只见两种管理类型。
4. #25 先使 Dispatcher 拒新调用再 `dispose`。任一方停用即注销该作用域的注册。既有计划通过快照可读，计划调度判据统一为 `blocked / plugin-disabled`；详情透传插件投影中 8 个共享诊断代码（`plugin-disabled / missing-dependency / dependency-disabled / untrusted / hash-mismatch / read-only / activation-failed / invalid-manifest`）；`cleanup-unconfirmed` 在调度层仍按不可用拒绝并给通用说明，`awaiting-activation` 在非插件中心省略未运行告警。用户启停意图不受修改。恢复后重新注册、确保，停用期间不积攒补发。从未启用的来源没有内置实例，筛选时说明原因。停用 Automations 自身也释放全部注册并保留存储。
5. 启动依次经过 Vault/偏好 → 插件注册 → #25 内置插件期望启停 → #24 内置动作/内置确保 → 私有回环监听 → #25 外部扩展协调与 #24 获准外部动作注册 → #21 公开监听与 `McpRegistries`。#25 已确认新 Vault 的 `tasks/notes/automations` 默认启用，`inbox/ledger/mail/safe/homecli/ssh/versioning/mcp` 默认关闭，由 Lead 实施前核对矩阵。测试使用 Mail、homecli、外部 MCP 时显式启用对应插件和所需监听/授权。#25 管 `desiredEnabled / selectionSource / runtimeState / reasonCode` 及 PluginPreferences/ExposureStore 原子写与只读守卫。#24 消费投影。[#25 决策](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md)

## 字段策略与写入

- `list/read/preview/createUser/update/pause/resume/runNow/delete/restoreDefaults/history` 共用 PlanService。`computePolicy` 以管理类型、动作/内置定义、真实调用者权限和来源可用性计算 `editableFields / fixedFields / allowedOperations`。列表、详情、预览、写入、运行前复核以及进程内代用户调用使用同一规则。授权的来源操作可增减自己的内置实例，可代表明确的用户意图提交，不能伪造用户授权。
- 写入仅提交 `planId, expectedRevision, intentId, patch` 所需字段。补丁以叶路径表示，逐项校验已声明路径、值类型、可空性、枚举/上下限/步长和对象所在 Vault/归属。冲突或重叠路径整体拒绝。`{reset: true}` 表示撤去可覆盖字段的覆盖。遇 `fixed / unknown / invalid / out-of-range / not-owned / forbidden` 返回对应字段原因。混合包、批量/内部调用任一字段失败，整次操作不改字段、修订、意图成功结果或排期。只读 Vault 拒绝写入及副作用。
- 在事务内比较预期修订并重新检查策略与取消信号，过期返回当前修订供对比。对于已成功的相同意图重传，核实主体和同一请求摘要后重用原结果，包括首次成功已推进修订的情况。同键不同目标/载荷拒绝。生命周期操作各自检查 `allowedOperations`。固定敏感信息只输出安全引用或脱敏摘要。外部入口仍受网关和动作 `externalUse` 限制。固定提示词和受批准终端的外部投影只读，保留原先仅桌面可做的操作限制。
- 公用规范化函数签名为 `stablePrincipal(caller, subject) → [kind, subject]`。`PlanService.intents`、手动发生、`Occurrence.createdBy` 和 `TaskScanOccurrences` 一致使用带 Vault 实例的持久归属。Web Key 经认证后得到 `[vaultInstance, "web", webKeyId]`，重新登录同一 Key 可查原操作，换 Key/Vault 隔离。临时资源按 `web:<sessionId>`。CLI/MCP/HTTP 走网关授权，外部扫描复核 `taskScanPrincipalCurrent`，#21 汇总私有与公开存活的 MCP registry 并在关闭公开入口时注销。工作台沿用桌面/Web 的调用边界。[D04](decisions.md#d04-字段级策略引擎与锁定一致性) · [D06](decisions.md#d06-稳定-web-主体归一化) · [#21 共享函数](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d03)

## 时钟与恢复

| 条件与动作 | 调度与可观察结果 |
| --- | --- |
| 创建一次性、间隔、日历或高级 cron 计划 | 只允许动作声明的方式。`once.at` 固定为 UTC，`interval` 支持秒/分/时，按 Unix 纪元固定时隙。`calendar` 有日/周/月、当地时间、起始日及相应星期/月日。`cron` 校验表达式。观察为间隔＋比较动作，旧 `observe/event` 触发删除。 |
| 预览后到点、执行耗时或重启 | 预览、下次时刻和领取使用同一计算函数。给出最多三次（一次性只一次）、日期、时区、对象、到期前提和错过策略。预览不写发生、不通知、不开会话、不提交 Outbox。Engine 持有时钟，关闭 Web/H5 标签不会停止已经运行的 Engine。 |
| 改 `settings.time.zone`，跨日、月末、DST 缺口/折叠 | 只重算未来日历/cron。历史保留当时的时区、计划时刻、实际 UTC。一次性/间隔无漂移。不存在的本地钟点跳过，同一墙上时刻＋时区在秋季折叠最多领取一次。月末用账本实际规则校验，例如从 2027 年 1 月 31 日起按月发生，2 月落在 28 日，3 月回到 31 日。高级 cron 指定每月 31 日时跳过 2 月。以现有 croner 对照，再以相同向量比较预览/发生。 |
| 宿主离线后恢复 | `skip` 记错过。`latest-within-grace` 只补宽限内最近一槽。`bounded-window` 只在明确有限窗口及上限内逐槽领取。扫描/同步默认合并最近一次，默认扫描宽限 30 分钟，提醒/跟进过期不补。邮件仅限显式有效窗口，账本按业务日去重。手动暂停、全局暂停、插件停用区间均不积攒补发。 |
| 多个前端、重复 tick、目标忙或 owner 不符 | 事务按 `(planId, revision, slotKey)` 唯一领取，核对本机 owner 和执行资格。每计划默认单飞，后继槽按 `overlap=skip/coalesce`。其他计划独立推进。改期或换 owner 撤销旧修订未受理时隙。 |
| 用户点击“立即运行”，或响应丢失 | 获准时用独立 `digest(稳定主体, intentId)` 记手动发生。同一点击重传得到原发生，不同点击可区分。不会移动自动排期。是否可对暂停计划手动运行由动作与权限决定。 |
| 在 `claimed` 处重启 | 已登记未送。重查修订、owner、暂停、来源、对象可用性、窗口与取消信号，符合才发送，否则记取消/错过及原因。 |
| 在 `dispatched` 处重启 | 送出前已写稳定 operationRef。先按原引用调用三态 `inspect`：`accepted` 记回执推进；重送须有 `confirmed-not-accepted` 且动作声明按原键幂等。外部写命令还须原键未 claim 或匹配的父回执为 `paused`。重启遗留的父 `accepted` 或不确定回执保留原键待核实，零次重送。[父回执判定](design.md#外部写命令的恢复)；`unknown`（临时不可查、超时、无结果或无法证明）、缺少 `inspect` 或不可安全重送一律保持“待核实”，零次重送。 |
| 在 `acknowledged` 处重启 | 有回执的发生按原效果从领域事件或 `inspect` 推进。已受理并不证明原生任务已完成或邮件已送达。受理后改期/删除仍可查领域结果。 |

`Occurrence` 保存计划/定义版本、触发理由、计划/实际时间、输入快照引用、phase、结果与原因。结果区分等待、执行中、完成、无变化、跳过、错过、取消、失败、待核实。`Effect` 关联 taskId、runId、通知 ID、Mail operationId 等，领域持有正文、凭据和成功判据。外部系统的未知副作用必须沿原 ID 对账。[D05](decisions.md#d05-时间dst错过窗口与崩溃恢复) · [D11](decisions.md#d11-触发模型收敛)

## 三条业务链

### To Do 提醒

用户在 Task 详情或中心选定 Task 并创建 `once` 用户计划，Task ID 冻结。中心改期后 Task 页显示同一 planId、新 revision 和时间，双方可跳回原对象。到点 Tasks 复读资格，已完成或已删除分别显示原因，通知数为零。符合条件时复用既有通知递送和检查点。重复 tick 或确认丢失只查原发生/效果，最多产生一条该次通知。[现状与入口](research.md#61-tasks-提醒与任务页视图)

### Tasks 与 homecli

内置扫描使用固定条件和指定设备。用户也能自选条件扫描现有可派任务，或选择已授权任务模板。每个新 occurrence 冻结任务选择、模板/输入版本和哈希，模板按 occurrence 幂等确保**一份新 Task**。同一 occurrence 重传或恢复只回到同一 taskId/dispatchId，下一 occurrence 才生成另一单。Tasks 检查输入、占用和目标，受理后返回 runId。仅可信 `plugin:tasks` 可调用 `homecli.runs.dispatch`，在项目 cwd 启动或复用相应原生会话。展示到点、Tasks 受理、原生运行结束三个时刻/事实。目标忙、插件停用、发送确认丢失分别有原因，按原 ID 对账。[基线的受理入口](../../../../../../../plugins/homecli/src/engine/dispatch-capabilities.ts)

### 指定版本草稿定时发送

用户从 Mail 草稿页或中心选择草稿，确认账户、主题、脱敏收件人摘要、草稿修订和有效发送窗口。用户计划仅接受 `once`，参数为 `{draftId, confirmedRevision, sendWindowMinutes}`。同步收信沿用独立内置动作。改期须核对用户确认的版本。若内容已变，保留原确认，提示重新确认。用户在草稿页显式确认新版后，由 Mail 核验原对象和新版本，以同一 PlanService 的授权写入生成新计划修订并撤销旧未受理槽。通用 patch 对固定的草稿 ID、确认版本、账户、收件人仍返回字段错误。

到点先只读预检，再经 Mail Outbox `submit({draftId, expectedRevision: confirmedRevision})` 执行写前版本/账户检查。已删除、版本不符、账户停用或不可用记“已跳过·需处理”，超发送窗口记“错过·需处理”，均无 SMTP 投递。Outbox 按草稿/版本稳定生成 operationId，登记后异步发送。UI 展示受理、成功、部分成功、未知及原操作。未知先查原操作，只有明确未投递、仍合资格的收件人才通过 Outbox `retry` 精准重试。预览不连 SMTP，验收使用受控测试传输。每周发送新邮件需有每次新草稿及确认依据，本期不对同一草稿循环投递。[D12](decisions.md#d12-mail-指定版本草稿的版本绑定) · [Outbox 实现](../../../../../../../plugins/mail/src/engine/outbox.ts)

## 全部消费者

表中列出生产创建路径与领域证据。来源页表达同一计划的引用，字段与恢复策略以 D03 的逐项表为准。[D03 完整分类](decisions.md#d03-现役消费者分类定案)

| 来源与计划 | 管理、字段及执行结果 |
| --- | --- |
| Tasks 默认扫描、自选扫描、模板派遣 | 默认每 Vault 一条内置，15/30/60 分钟，其他两种为用户计划，创建后动作/归属固定。合并宽限内最近一槽，由 Tasks 返回逐项受理与运行引用。 |
| Tasks To Do 提醒、跟进派遣、任务活动观察 | 均为用户计划，固定 Task。提醒/跟进可改期、暂停、删除，过期记错过。活动观察是间隔动作，跳过离线槽，保留变化、无变化及关联结果。 |
| Mail 账户同步、指定版本草稿发送 | 每账户一条内置同步，1–1440 分钟、步长 1、可暂停/手动。固定账户与归属，合并宽限内最近一次，记录同步结果。发信是用户创建的一次性计划，结果见 Outbox。 |
| Versioning Git 拉取与推送 | 每 Vault × pull/push 内置各一条，仓库/模式/动作固定，30–3600 秒，复用现有约束。未配置远端显示领域原因，按宽限合并，保留同步运行结果。用户显式新建同类动作时按用户计划管理。 |
| Notes 知识阶段、Wiki 构建、用户显式新建 | 每阶段一条内置，保留阶段/模型资格和串行执行，间隔可调。Wiki 每 Vault 一条，固定范围，允许暂停和手动运行，错过跳过。`wiki.compile` 通过 `ensureBuiltin` 后的句柄 `runNow` 并返回真实发生及任务引用。主动新建同类动作为用户计划，与内置实例独立。 |
| Ledger 固定收支 | 用户新增条目产生用户计划，账本/条目/动作固定。按条目编辑日历，中心可跳来源修改。有限窗口逐业务日结算，业务日和规则键去重，链接实际收支记录。 |
| SSH 转发恢复、监控面板采样 | 用户启用转发规则的恢复计划，固定规则，间隔 30–3600 秒。监控每面板一条内置计划，固定对象，间隔仅 `2/5/10/30/60` 秒。均跳过错过槽。租约只对当前时隙 `wake(planId)`，过期停止唤醒。计划是面板采样唯一时钟。结果返回转发状态或采样记录。 |
| homecli 会话/机器状态观察 | 用户创建，冻结会话或机器，间隔、暂停、删除可调。比较已知状态记录变化或无变化，不补离线槽。 |
| Automations 通用提醒及 Inbox 模板 | 用户计划，允许选择通知、建任务、两者，文本与排期可调。过期记错过，逐项效果保留通知/Task 引用。 |
| 固定提示词 Agent、获准终端 | 均为用户计划。固定提示词允许宽限内最近一次，终端错过跳过。保留原工作台/外部边界与固定目标批准。修改终端命令须重新批准，已批准环境引用在执行时解析，通过 #28 的 `homecliTerminal` 启动唯一 HC 会话。响应未知时查原启动回执，结果链接同一领域运行。 |
| 工作台专注截止 | 公开为用户计划，来源 `kernel / focus-session`，动作 `automations.focus.settle`，每 Vault 最多一条活动实例。工作台与中心共享 planId，截止后由 `FocusDeadlinePort` 结算。 |
| 域内回执与技术定时 | homecli 派遣本身、回执 ACK/排空/等待，Tasks 派遣恢复、UI 午夜刷新、结果邮件递送，Safe 自动锁定，Versioning 防抖均保留原职责。它们不生成业务计划。 |

## 工作台与来源视图

- **列表**保留“计划／触发记录／运行”。计划默认“全部”，可切“内置／用户创建”，叠加模块、动作、状态与搜索。唯一主按钮“新建计划”进入动作/模板/观察选择。每行含名称、管理类型、模块/目标、排期摘要、下次时间和最近结果。详情补执行设备。空库、空筛选、加载失败和来源从未启用分别有可行动的说明。
- **详情**显示下次时间及时区，分“可以调整／由模块固定”。固定原因、提供者、可安全复制的值靠近字段，全固定时直接读详情。服务端许可决定暂停、恢复、立即运行、删除和恢复默认的入口。用户暂停、全局暂停、只读、来源停用、目标忙或不可达的原因分别表达，状态文字可由键盘及辅助技术读取。
- **编辑**依次选择动作和目标、设排期、预览最多三次、保存启用或先暂停。通用控件按 schema 生成，领域选择器返回授权对象。内置编辑仅提交开放字段。版本冲突/保存失败保留当前输入并可比较新版本。离开有未保存修改时可返回或明确放弃。真正的“立即运行”须清楚展示目标及重要前提，发信还须展示确认版本/收件人摘要。
- **历史与来源**提供每次的计划/实际时刻、自动或手动、结果、原因、逐项效果及领域跳转。连续“无变化”可折叠并还原明细。切换详情或重读历史没有副作用。Tasks、Mail 只投影原对象的摘要、获准的快捷改期和“在自动化中管理”，深链接保留 planId 与来源对象，更新任一端即可读到同一修订。
- **桌面与窄屏**沿用 #22 T3 的双栏、`SlideDrawer`、实际容器 `<820px` 断点、`data-control-toolbar`、`appearance.density` 三档、`DataTable` 和 CSS `@layer` 顺序。窄屏返回保留筛选、滚动和触发焦点。键盘可完成查找、浏览、改期、保存、历史/来源跳转和返回。桌面经 `window.huhuHost`，共享视图通过宿主接口独立运行。[T3 规格](../feature_2026-12-04-t3-ui-design-system/spec.md) · [D08](decisions.md#d08-ui-原型前置门禁)

#24 的列表、动态表单、历史和 Tasks/Mail 来源视图沿用 2026-12-06 已签原型 `2bcb489c7590`。实施可见部分前执行 `zh-modern-web-guidance` search/retrieve，分别核对桌面 Chromium 与目标浏览器。共用控件由核心 UI 契约约束，业务字段及其可写性仍来自同一动作定义。[签收范围](prototype-review.md#用户确认) · [08 工作台票](tasks/08-workbench-ui-and-source-views.md)

## 零兼容切换及门禁

`<vault.root>/.huhu/automations/automations.sqlite` 为权威计划/覆盖、发生、效果、意图存储，以索引分页。可写连接固定使用 `journal_mode=DELETE`。目录不可写且无伴随文件时，只读 Vault 可查询干净关闭的原库。仅真正缺库返回空视图。热日志待恢复、异常 WAL 格式、损坏或权限错误须呈现错误，读取过程保全文件且无领取或递送；`packages/vault/src/package/package.ts` 将 `.huhu/automations/automations.sqlite*`（含 `-wal`/`-shm`/`-journal`）纳入数据包排除名单并由 `#21 08` 复用。用户已有 `automation-rule` Markdown 原件、Task、Mail、知识和领域回执留在原处。停止读取旧计划、备忘标记及旧发生。既有草稿/不明旧操作不自动提交。列出需重建的规则、周期、提醒、观察、跟进、专注等及原业务结果查看方式。仓库已有 `v0.0.1–v0.0.3` 发布标签，当前按根规则固定为零兼容切换。[D02 删除清单](decisions.md#d02-单一调度核心与存储收敛) · [D10](decisions.md#d10-计划存储位置与旧规则文件) · [D13](decisions.md#d13-已发布标签与不兼容切换)

| 项 | 同批退出的生产端及调用点 |
| --- | --- |
| L1 | `packages/contracts/src/automation-plan.ts` 的 `PeriodicPlanSource.defaults?` |
| L2 | 同一类型的 `legacy?` |
| L3 | `plugins/automations/src/engine/periodic-plans.ts` 的 `Store.imported` |
| L4 | `importSources / importSource / importReady` 及目录 `plans.ts`、Mail `sync-schedule.ts`、`plugins/notes/src/engine/wiki/capabilities.ts:89–95` 的旧导入。Wiki 改用可信确保和手动发生 |
| L5 | `readLegacyOccurrence` 与逐文件发生回读 |
| L6 | `packages/contracts/src/kinds/automation.ts` 中 `terminal.envRefs` 的识别 |
| L7 | `hasLegacyTerminalEnvironment / legacyEnvironment` 各引擎、schema、目录与专用编辑器分支 |
| L8 | `replacingLegacy / terminalActivation(run, legacy)` 及 `terminal-environment.ts` 的旧批准/替换提示 |
| L9 | Mail `sync-schedule.ts readLegacy` 与 `.huhu/mail/sync-settings.json` 读取 |
| L10 | Versioning `sync-plans.ts legacy(config)` 与其 `index.ts` 调用 |
| L11 | `default-task-scan.ts` 的 pending / initialized / tombstone 及显式恢复旧入口 |

删除旧周期协议、规则实体种类、排期/领取循环、专用 UI 写分支、冗余测试与文档。未注册的旧规则文件不得使 Vault 索引或启动失败。保留 Ledger 冲销领域的 `legacyOffsetRecordIds`。`lint-scheduling` 识别箭头函数/函数表达式回调在同模块标识符或同类 `this.method` 调用图中的直接/间接自调度，保留既有标识符规则。一次性超时及带 `-- 用途` 的技术定时可通过，跨模块动态调用是已知静态边界。迁走 SSH 采样自排队，补 Tasks 派遣恢复用途，复核 homecli 回执豁免。[D07](decisions.md#d07-lint-scheduling-门禁补强)

01–03 仅在整合分支建立新契约与核心，生产来源保有现有执行权。04 起逐消费者在同一变更内交接执行权。04–08 中间点可出现旧 UI 或调用暂不能运行，不能部署。07 删除完旧机制且 08 接通工作台后，09/Lead 在同一候选验收，产品切换一次完成。[D14](decisions.md#d14-整合分支与中间不可运行点)

## 规模与回归

固定一个可复建的新 Vault、**1,000 个计划和全库 100,000 条模拟发生**，包含相同时间戳、多来源/状态、若干未结行和大量已结历史。复测首屏、组合筛选、全局和单计划历史首/次/深页、恢复。记录种子、页长、冷/热条件、重复次数、提交、硬件/OS、Node/SQLite 版本、查询计划、实际读取/返回行数、端到端耗时 p95。没有现成实测阈值。以同环境基线对比，查询不得为展示一页逐行加载全部历史，恢复只处理未结项与到期候选。分别验证深分页不漏/重、等时刻稳定排序、历史增长时列表读取保持有界。[设计中的表和索引](design.md#数据库与分页)

在真实桌面/Web 工作台复验全局暂停、来源与中心同步、窄容器往返焦点、断线后同意图核实以及停用/切 Vault 的隔离。领域测试使用受控通知、项目内 homecli 派遣目标和 Mail 测试传输，记录计划、发生、效果和真实域引用。#21 Web Key/公开 MCP 重连由集成后以同一候选补验。当前文档只指明验收口径，实测值由实施阶段记录。[现有工作台回归](../../../../../../../tests/e2e/workflows/automation-center.spec.ts)

## 验收

| 原 Issue 条款 | 可判定的完成条件 |
| --- | --- |
| 1 分类与来源 | 全部/两类/Tasks 组合筛选正确，来源详情与中心创建的提醒均为用户计划，模板放弃无记录。 |
| 2 锁定一致性 | 默认 15 → 30 → 恢复当前默认。各入口拒绝越界、混合补丁和删除内置，修订与列值不动。用户可删其计划并回读既有发生。 |
| 3 注册即接入 | 最小插件登记即获得表单、固定原因、来源及历史。同对象反复确保、升级、停用再启用均保持预期实例/覆盖。 |
| 4 时间与幂等 | 假时钟预览与领取一致，覆盖四种触发、时区/DST、窗口、暂停、重复 tick、双端手动重传与三个断点。 |
| 5 三条领域链 | 已完成 Task 无通知，模板每次一单、目标忙不越权，指定版本邮件的受理/部分成功/未知及精准重试可通过原回执核实。 |
| 6 工作台 | 桌面双栏、窄屏与键盘能完成查询、查看锁定原因、编辑保存和返回。丢确认、冲突、无权、目标不可用均可区分，Task/Mail 深链接保留身份。 |
| 7 规模与回归 | 在规定的 1,000/100,000 数据集留下行数、查询计划、环境与 p95，并执行上述桌面/Web 回归。 |
| 8 架构门禁 | 全部消费者按表接入或保留技术职责。测试插件接入中心零修改，11 处旧读取及旧执行权退出。业务私设时间循环被门禁拦截，全新 Vault 无 Bot 也可演示。 |

实施者只运行受影响的单文件定向单测，并提交需要的 Playwright spec 与用例名。Lead 串行运行 E2E、视觉对照与整合验收。文档阶段不产生业务验收报告。[计划与覆盖反查](plan.md) · [项目测试职责](../../../../../../../AGENTS.md)

## 范围之外

Personal Bot 实现、任意外部 HTTP webhook 回调服务器（获准外部扩展通过既有 `ExternalPlugins` 子进程命令桥接接入）、跨设备复制计划、更改 Tasks/Mail 内容或凭据所有权、账本冲销数据清理均由其所属项目维护。旧状态文件与用户项目文件由用户保管，本次没有迁移、重放、删除或双写路径。

## 实施前确认

2026-12-06 用户已确认 D03 的 SSH 粒度与专注归类、D10 本地 SQLite 与 Git 的取舍、D13 的直接替换及重建说明，08 原型已签。#25 K2 已确认。上述前置可直接消费。[决策记录](decisions.md) · [原型签收](prototype-review.md)

## 现状证据

下列为 `b391f0a6` 上的基线入口，用于定位被替换的行为。

| 观察 | 代码或资料 |
| --- | --- |
| 契约未含管理类型与字段策略，周期接口同时声明导入入口。 | [automation-plan.ts](../../../../../../../packages/contracts/src/automation-plan.ts) |
| 源名单、两个技术心跳、规则 Scheduler 的装配在 `index.ts`。`catalogue/historyRows/submit` 汇总多个来源。 | [引擎装配](../../../../../../../plugins/automations/src/engine/index.ts) · [目录与写入](../../../../../../../plugins/automations/src/engine/plans.ts) |
| SQLite 有唯一发生和按计划最近行，旧全局查询仍会读取整表。默认扫描有删除标记。 | [PeriodicOccurrences](https://github.com/NAMEWTA/huhu/blob/c38e8c9443a3d79f3da9ec7da5ef9b243beccef8/plugins/automations/src/engine/periodic-occurrences.ts) · [DefaultTaskScan](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/automations/src/engine/default-task-scan.ts) |
| 任务页使用旧提醒能力。Mail 有内部 Outbox，此时没有指定草稿的定时发送动作。 | [Task 来源](../../../../../../../plugins/tasks/src/ui/TaskReminderPlans.tsx) · [Mail 内部服务](../../../../../../../plugins/mail/src/engine/drafts.ts) |
| SSH 箭头回调自排队与 Wiki 手动编译入口体现两个须实改的调用点。 | [采样器](../../../../../../../plugins/ssh/src/engine/monitors.ts) · [Wiki 能力](../../../../../../../plugins/notes/src/engine/wiki/capabilities.ts) |
