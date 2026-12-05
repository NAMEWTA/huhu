# GitHub Issue #24：【基础架构 / Personal 前置】重构 Automations 通用定时插件：内置与用户计划、参数锁定、统一工作台与模块接入

## 来源与抓取范围

- 平台类型与实例：GitHub Issues（`github.com`）
- 账号、工作区及项目或仓库：`NAMEWTA/huhu`
- 原生报告 ID 与编号：`I_kwDOVmq61M8AAAABlaIjgw`（#24）
- 原生引用：https://github.com/NAMEWTA/huhu/issues/24
- 作者与来源更新时间：`NAMEWTA`（Anner）；创建 `2026-12-05T02:19:08Z`，更新 `2026-12-05T02:19:08Z`
- 来源状态与关联对象：状态 `OPEN`；标签：无
- 抓取时间：`2026-12-05T12:10:00+08:00`（经 `gh issue view 24 --repo NAMEWTA/huhu`）
- 完整度：已取得完整标题、正文（16942 字符）、元信息与全部评论（0 条）；正文无内嵌待下载图片附件。
- 所属 Change 与当前契约：`.agents/dev/changes/2026-12-05-issue-24-automations-refactor/`；现行行为契约见 `../spec.md`，需求简报见 `../brief.md`。

## 原始正文

## 目标与范围

在实现 [Personal Bot #23](https://github.com/NAMEWTA/huhu/issues/23) 前，先将现有 Automations 重构为整个工作台可复用的**定时任务插件**。用户打开一个页面就能看到本 Vault 的全部业务定时，知道何时运行、谁负责、允许改什么、上次做成了什么。模块开发者注册一次动作，便可创建内置计划，或让用户为这个动作创建计划。Tasks、Mail 是本票的首批真实消费者；验收可以在没有 Bots 插件的全新 Vault 中完成。

这是独立的基础设施 Issue。已关闭的 [#16](https://github.com/NAMEWTA/huhu/issues/16) 提供了统一计划中心，本票落实通用动作注册、管理类型、参数锁定和消费边界。源代码基线为 [Huhu 5eee0e9][h-main]。以下新接口/数据布局为提案；允许替换旧 schema、写接口、表单和持久化布局，不要求兼容旧版本。

### 对用户而言只有两类计划

| 管理类型 | 如何产生和消失 | 用户可以做什么 | 例子 |
| --- | --- | --- | --- |
| **内置** `builtin` | 插件在代码中声明，宿主按定义和对象自动登记。插件/对象生命周期决定是否存在。 | 打开即见，查看动作、目标、排期和历史；只改维护方声明开放的字段。可否暂停、恢复、立即运行也由策略声明。用户不能新建内置实例、换动作、改归属或删除。 | Tasks 的默认可派任务扫描；Mail 某账户的内置同步；未来每位 Personal Bot 的内置巡检。 |
| **用户创建（外部）** `user` | 用户在自动化中心、业务详情或经授权的 CLI/MCP 明确创建，可选择插件提供的动作或模板。 | 在授权与动作约束内创建、改期、编辑开放参数、启停和删除；已发生的执行保留历史。 | 在某个 To Do 点“明早提醒我”；为项目建“每周一派遣周报任务”；安排某份草稿明天发送。 |

**分类看这条计划是谁定义和管理。** 在 Task 页点“提醒我”，即便代码由 Tasks 插件调用，仍是用户创建。反过来，同一 Tasks 插件随程序提供的默认扫描就是内置。模板仅预填一份用户草稿，保存后仍是用户计划。`managementKind`、领域来源（`source.plugin/object`）、实际调用者/创建入口和执行归属（Vault／设备／连接）分别保存。模块自己是内置插件，不等于它涉及的所有计划都内置。

## 现状审计

| 现在已有 | 阻碍通用复用的地方 | 本票变更 |
| --- | --- | --- |
| Automations 集中驱动时钟，已有 croner、全局暂停、工作台时区和禁止私设业务 timer 的仓内规则。 | 周期来源硬编码 `mail/versioning/ssh/ledger/notes`；目录与写入根据不同实现逐一分支。 | 复用时钟和域执行逻辑，把跨模块扩展点改成注册表，启动/停用时登记与注销。保留协议 ACK、租约、界面绘制等技术定时的界限。[集中时钟][h-tick] · [来源名单][h-index] · [现有目录][h-dir] · [写入分派][h-submit] · [时间与边界][h-zone] |
| `PlanSummary` 已有 planId、revision、来源、归属、允许操作、最近/下次运行。 | 缺少管理类型和字段级可改策略；周期项通常直接给出 delete；低层 configure 也可写 deleted。默认项按插件单次导入，无法覆盖之后创建的对象。 | 登记受信的内置定义、每对象实例、字段策略、管理动作；读和写复用同一策略。[契约][h-contract] · [操作推导][h-ops] · [写入路径][h-config] · [默认导入][h-import] |
| 工作台已有“计划／触发记录／运行”、主从布局、筛选、模板和来源跳转；Task 页已能打开同一条提醒。 | 前端枚举约 10 个动作、9 个来源、5 个固定模板，并按类型打开专用编辑器；用户在三个并列新建入口之间选择。 | 保留已有导航、窄屏和焦点行为，改为统一“新建计划”、动态动作目录，以及显示“可调整／固定”的通用详情。[已有视图][h-module] · [枚举和模板][h-uiopts] · [入口与主从布局][h-uipane] · [Tasks 来源视图][h-taskview] |
| Tasks 能定时提醒、扫描和派遣；Mail 已有同步来源、Outbox，Tasks 的结果可已有邮件递送关联。 | 普通规则动作仍以 Agent、终端、提醒为固定种类；Mail 同步和定时提交指定版本草稿是两项不同能力。 | 保留已有领域回执，新接一个 Mail 动作来证明通用注册可以处理真正的业务副作用。[旧动作模型][h-kinds] · [Mail 同步][h-mail-sync] · [已有结果递送][h-result-mail] · [发生详情的邮件状态][h-mail-effect] |
| 周期发生已有唯一键、SQLite 发生日志、按计划索引。 | 部分全局列表/历史依靠枚举聚合；各路径的“已触发”“已受理”“业务已完成”容易混读。 | 一个查询/分页接口，通过稳定 occurrence 和各域回执展示上次结果；原始发生保留，视图可合并连续“无变化”。[发生存储][h-journal] · [历史查询][h-history] |

一个有意改变的旧行为：默认“处理可执行的 Agent 任务”现在每 15 分钟运行、允许删除并留下标记。新版将它明确列为 Tasks **内置**，动作和扫描归属锁定，用户可暂停、改允许的频率。要按自己的条件派任务，则新建用户计划。[当前默认扫描][h-default]

## 复刻依据

| 参考实现 | 查到的做法 | Huhu 的取舍 |
| --- | --- | --- |
| **Orca** | 自动化列表列出项目、下次与上次执行；详情统一暂停/恢复、编辑、Run now。高级 cron 给出自然语言描述与即时校验。调度先确定理论时刻，超宽限记录 missed，先记录 run 再启动。[列表][o-list] · [详情][o-detail] · [cron 编辑器][o-cron] · [到期处理][o-run] | 复制列表—详情—发生记录的导航和可解释的状态。预览给未来三次时间；立即运行独立记账并继续执行 Huhu 领域前置校验。Orca 主要定时执行 Agent prompt；Huhu 将提醒、Mail 和其他普通动作也纳入。 |
| **Orca 插件 API** | 使用 `creationKey` 和插件创建来源追踪计划，来源不同的更新/删除有其自己的交互规则。[上游契约][o-api] | 借鉴来源和稳定键。Huhu 内置计划不可由用户删除的规则由 Engine 强制，另行实现。 |
| **T3 Code** | 线程侧栏筛选全局 scheduled tasks 数据，启停、立即运行调用同组接口；全局管理页能说明某次执行为何挂起。[局部面板][t3-panel] · [挂起 E2E][t3-held] | Task、Mail 详情投影同一个 planId。中心与来源页面共用详情组件、选项与 revision。 |
| **Cronicle** | 插件声明参数 ID、标签、默认值、文本/选项/勾选控件，事件编辑页根据插件生成表单；首页区分正在执行和即将执行。[参数定义][c-fields] · [表单实现][c-render] · [首页与计划列表][c-home] | 复制声明式表单；在 Huhu 增加服务端字段约束、锁定原因、领域对象选择器。动作通过现有模块服务运行。 |
| **Kestra** | 把离线期间错过的时刻区分为跳过、补最近一次、逐次补跑，重新启用时的 UI 会说明选择。[恢复选项][k-policy] · [恢复交互][k-ui] | 用清楚的错过策略解释“为什么没运行”。Huhu 继承 Vault 全局时区，按动作给合理默认；有外部副作用的动作只开放其能承诺的补跑方式。 |

## 公共接口与数据所有权

1. **动作定义，由业务插件提供。** `ActionDefinition` 登记稳定的 `actionId`、版本、提供模块、面向用户的名称/说明、允许的触发类型、业务参数及展示 schema、对象选择器、允许的执行/恢复策略。代码侧提供 `preflight`、`execute`，异步动作再提供 `inspect(operationRef)`。预检只读。运行时由 Kernel 注入插件身份和权限，动作只能调用自身已获授权的领域服务。每条计划绑定一个已登记的功能调用。多步工作交给 Tasks 或所属业务模块；已有受控终端规则继续使用自己的权限校验。
2. **内置计划定义，由提供方声明。** `BuiltinPlanDefinition` 绑定动作、默认排期、固定参数、可覆盖字段、可用操作及实例范围（每 Vault／设备／领域对象）。实例键含稳定定义 ID、业务对象和所需 scope；设备 owner 负责领取执行。对象建立及插件恢复时 `ensureBuiltin` 幂等补齐。程序的默认值与用户覆盖值分存，升级只更新未覆盖字段，支持“恢复默认”。覆盖值在新版 schema 中不再有效时显示需调整；不会带着无效参数运行。停用插件显示来源不可用；对象删除由受信来源退休对应内置实例，保留历史。指向失效对象的用户计划保留并展示原因。
3. **计划实例，由 Automations 管理。** 每条 `Plan` 有 `planId/revision`、管理类型、来源对象、动作/目标引用、触发规则、允许覆盖的参数、用户启停意图、执行归属。用户计划从 `createUser` 进入；内置实例从经认证的来源声明进入。`list/read/preview/update/pause/resume/runNow/delete/history` 对工作台及已授权来源共用一套服务。已有不向外开放、仅桌面可操作的能力保留相应限制；CLI/MCP 按网关授权调用同一服务。
4. **一次触发与实际效果分别记录。** `Occurrence` 由 Automations 先持久领取，保存计划版本、计划时间、实际时间、触发原因和输入快照引用。`Effect` 记录动作受理状态及领域引用，例如 taskId/runId、通知 ID 或 Mail operationId。业务正文、凭据、SMTP、HC 会话与业务成功条件归所属模块。用户能从一次发生跳到真正的回执，也能从业务对象查到关联计划。
5. **写入一定通过策略。** Engine 根据“管理类型 × 注册定义 × 当前用户权限 × 来源可用性”产生 `editableFields`、`fixedFields` 和 `allowedOperations`。写请求仅提交变更字段、`expectedRevision` 与幂等意图键。服务端对嵌套字段逐项验证类型、范围、空值、对象归属，拒绝越权字段或未知字段并返回字段原因；一包修改中混入锁定字段则整体拒绝。绕过 UI 直接调用、批量写、底层 configure、启停和删除走同一校验。固定的敏感字段仅显示安全引用或脱敏摘要。

建议接口形状（拟议 TypeScript 接口，名称可按项目规范调整）：

```ts
// 内部：插件注册一个领域动作，宿主绑定真实调用者。
registry.registerAction(pluginContext, actionDefinition, {
  preflight, execute, inspect,
});

// 内部：按来源对象确保内置实例，重复调用保留用户覆盖值。
plans.ensureBuiltin(pluginContext, definitionId, objectRef);

// 工作台、来源详情和获授权的外部入口复用同一计划服务。
plans.preview(caller, draft);
plans.createUser(caller, draft, intentId);
plans.update(caller, { planId, expectedRevision, patch, intentId });
```

新增模块的完成条件：在其清单/Engine 注册一个动作和可选内置定义，工作台便可正确列出、过滤、预览、编辑授权字段、查看结果。中心的枚举、按插件 ID 的 `switch` 和每种动作一个专用弹窗都无需修改。复杂业务对象从领域选择器取引用，通用表单只管理该引用与排期。插件未安装或未启用时能解释不可用，不加载未知回调。

### 内置计划的字段示例

| Tasks 默认扫描详情 | 显示 | 改动与约束 |
| --- | --- | --- |
| 动作、提供模块、执行范围 | “扫描可派遣的 Agent 任务 · Tasks · 当前 Vault/指定执行设备”并显示锁图标及文字原因 | 程序固定；前端显示只读文本，Engine 拒绝改目标和动作 |
| 运行频率 | “每 15 分钟（模块默认）”及编辑控件 | 只接受定义声明的范围/枚举；改为允许的 30 分钟后显示“已自定义”，可恢复默认 |
| 工作台时区 | 例如 `Asia/Taipei`，提供“查看工作台时间设置”入口 | 继承 `settings.time.zone`，用户在全局设置统一修改 |
| 暂停、立即运行、删除 | 显示获准的“暂停／恢复”“立即运行”，旁边说明该计划由 Tasks 提供 | 此内置定义允许暂停；不提供删除。用户创建的计划可以删除。管理员直接发非法更新也得到同一业务错误 |

## 工作台与交互

**列表。** 沿用“计划／触发记录／运行”。计划页默认“全部”，显著提供“内置／用户创建”，与模块、动作、状态和搜索组合使用。唯一主按钮“新建计划”创建用户计划，模板和状态观察纳入动作选择。列表展示名称、管理类型、模块/目标、排期摘要、下次运行、最近结果；执行设备和其他长信息放详情。只读 Vault、全局暂停、来源停用、目标忙要能看出各自原因。无计划和筛选无匹配分别给出合适操作。

**详情。** 桌面延用列表＋详情，窄屏选中后进入详情、返回保留筛选/滚动/焦点。顶部列名称、状态、下次时间及其时区，动作区按服务端许可显示。参数分“可以调整”和“由模块固定”，固定值允许阅读/复制并解释由谁锁定；全部固定时直接显示详情。历史页按发生列计划时刻、实际时刻、自动/手动、结果及领域跳转。颜色配文字，键盘可完成查询、切换、编辑与返回。源模块只展示相关对象的计划摘要和“在自动化中管理”；若提供快捷改期，就调用同一写接口。

**新建／编辑。** 选动作及目标 → 设“一次／每隔／每天或每周／高级 cron”等该动作允许的方式 → 预览 → 保存。预览显示带日期、时区的将来最多三次时间、业务目标、到期前提与错过策略；一次性只列一次。预览和真正调度共用同一计算函数，不发送通知、不开终端、不发邮件。保存时可明确启用或先暂停。内置编辑复用同一表单但只提交开放字段。版本冲突保留用户正在编辑的值并提示重载差异。“立即运行”是明确的真实执行，产生独立发生，不移动下一次排期；对发信等动作显示对象/版本/收件人摘要，保留领域授权和版本核验。

**例如用户在任务页为“周会材料”设周一 09:00 提醒。** 中心列表出现一条“用户创建 · Tasks”，点击能回到原 Task。在中心改为 09:30，任务页立刻显示同一条计划的新时间。旁边另有“内置 · Tasks 默认扫描”，可以改频率，却不会出现“改成发送邮件”或“删除”。当用户切换到运行历史时，两条记录各自指向实际通知或派遣结果。

## 三条必须跑通的真实业务链

| 场景 | 到点前后各归谁管 | 完成与异常的依据 |
| --- | --- | --- |
| **To Do 提醒** | 用户在 Task 详情或中心创建一次性用户计划，Task ID 随 plan 冻结；Automations 到点，Tasks 核对任务仍可提醒，复用通知递送能力。内置的每日待办检查也可使用同一提醒能力，但身份由定义确定。 | Task 已完成/删除时展示“已跳过：任务已完成／不存在”；重复发生不多发通知。改期两端同步，从提醒详情回原 Task。[当前提醒实现][h-remind] |
| **定时派任务 → homecli** | 内置扫描或用户计划选现有可派 Task，或用模板按 occurrence 确保只创建一份新 Task。Tasks 冻结输入版本、负责检查资格与占用，受理后交 homecli 在项目 cwd 启动/复用原生会话。 | “到点”“Tasks 已受理并返回 runId”“原生任务完成”展示为不同事实。目标忙、插件停用、发送确认丢失分别回报；按原 ID 对账。沿用 `homecli.runs.dispatch` 仅信任 Tasks 的边界。[现有模板与受理][h-dispatch] · [homecli 受信入口][h-hc] |
| **定时发指定版本的邮件草稿** | Mail 新增可排程动作。用户在草稿页或中心选择草稿并确认版本、账户和收件人摘要；首版限一次性。到点由 Mail 取已确认版本、校验资格，经内部 Outbox 提交。已有周期收信/同步作为另一项业务继续。 | 草稿修改、账户停用或版本失效时显示需处理，未确认的新版本不会被发出。Outbox 已受理显示 operationId，成功/部分成功/未知由 Mail 的证据决定。遇未知先查原操作；只重试确定未投递且符合条件的收件人。按周寄新邮件需每次产生新草稿及其依据，不能循环投递同一草稿。验收用受控邮箱/测试传输。[Mail 内部服务][h-mail-port] · [提交和精准重试][h-outbox] · [先登记再异步发送][h-send] |

其他现役消费者逐项纳入清单：提醒/跟进、Agent 观察、现有获准的终端规则、邮箱同步、Git 同步、SSH 采样、固定收支、知识处理、工作台专注等。迁入通用调度后保留各领域执行资格和结果查询。#23 将来消费“每个对象确保一条内置计划”即可。第三方来源如获宿主许可，也走相同的注册、权限、注销和历史呈现流程。

**其他来源如何归类（新版设计示例）**

| 实例如何产生 | 归类和展示 |
| --- | --- |
| Mail 账户启用同步，或为受监控的 SSH 目标自动配备采样计划 | 每账户／目标一条内置实例；允许的同步/采样间隔可调，账户、连接和动作归属固定。来源未连接时仍可查看原因。 |
| 用户在账本里新增一笔每月固定收支，或主动为某一会话建状态观察 | 用户创建；来源显示 Ledger 或 homecli，对象和参数按相应领域约束。 |
| Notes 或 Versioning 随功能启用提供周期维护，同时也允许用户显式创建其他计划 | 随生命周期登记的条目归内置；用户主动新建的另一条归用户创建。两者可执行相同动作。 |
| 工作台专注倒计时、运行中的技术等待 | 若产品将其公开为业务计划，沿用对象的同一 planId 提供倒计时/历史；内部 ACK 超时或 UI 刷新继续由其运行时处理，不进入业务计划列表。 |

实现阶段按每项的真实创建路径核对这一归类，不能依据插件名批量推断。

## 调度语义、数据与切换

- **时间。** 沿用 `settings.time.zone` 作为工作台墙上时间的唯一来源，预览、执行、下次时间一致；间隔按固定时隙推进，处理耗时不会导致以后整体漂移。一次性保存选定时刻，历史保留计划时刻、UTC 实际时刻与当时有效时区。调全局时区后重算未来日历触发，历史不改。工作台跨夏令时、月末和跨日用同一套预览/执行用例约束，建议高级日历规则默认跳过不存在的本地时刻；秋季重叠时段同一计划的同一墙上时隙最多触发一次。测试先对照现有解析器，并使预览与最终实现一致。
- **宿主关闭与恢复。** 由持有 Vault 的 Engine 调度。关闭某个 Web/H5 标签不影响仍在运行的 Engine；宿主离线时下一次上线再按计划策略处理。动作声明支持“跳过、宽限内补最近一次、按有限窗口补跑”；首版普通扫描可合并一次，提醒过期记录错过，邮件只有在显式约定的有效窗口内才能发送。手动暂停期间默认不积攒补发。每次写入/触发核对 owner 和 revision，多个前端观察同一事实；跨设备不争抢同一运行权。
- **并发与崩溃。** 定时 occurrence 按计划、修订及逻辑时隙生成稳定键；改期/换 owner 撤销旧的未受理时隙。手动运行用独立意图键，同一次点击重传仍是同一发生，真实的第二次操作可区分。执行前持久领取、校验目标与取消信号，再调业务。缺省同一计划只跑一份，后续时隙按动作策略跳过或合并。重启恢复“已登记未送／已送未确认／有回执”三个断点。涉及外部系统时以原 operationId 对账，不承诺网络副作用天然恰好一次。
- **状态。** 计划分别保留用户启停意图、来源/目标可用性和有效调度状态。发生区分等待、执行中、完成、无变化/跳过、错过、取消、失败、待核实，并保存原因。异步领域结果可以晚于调度受理。失败一项不阻塞其他计划；全局暂停、用户暂停、目标离线的 UI 提供不同的处理路径。
- **存储。** 一个权威的版本化计划存储保存用户计划和内置实例的用户覆盖；内置动作/固定参数以注册定义为准。可参考现有原子保存、发生唯一键和 SQLite 索引。领域回执保持原归属，调度只存关联 ID 和安全摘要；历史固定当时定义版本/关键显示值。列表按来源/管理类型/到期时刻检索，历史按 `planId + 时间` 和全局时间分页。可重建视图索引与保障幂等的持久领取记录分别处理。
- **无兼容切换。** 允许用新契约和存储替代旧规则/周期/特例接口和中心专用表单。切换时只有一个调度实现持有执行权，停掉旧写入口和旧领取循环。不要求迁移旧计划或重放旧发生，不将既有草稿和未确认旧操作当新任务自动递交；清除兼容代码不涉及清除 Task、Mail、知识等业务数据。实现说明列明哪些旧计划需要用户按新版重建，以及如何查看领域中已受理但未完成的结果。

## 实施分工

| 阶段 | 源码范围与可合入成果 | 完成条件 |
| --- | --- | --- |
| 1．冻结契约与分类 | `packages/contracts`、`plugins/automations/src/engine`、必要的 Kernel 插件注册。给每一现有计划标明类型、领域动作、归属、开放/锁定字段、恢复策略和结果引用。 | 先用 Tasks 默认扫描/用户提醒两种相同来源验证分类。对内置字段修改、删除、伪造来源和旧 revision 的拒绝有服务端测试。 |
| 2．统一受理、计划实例与恢复 | 注册/生命周期、排期计算、持久领取、发生索引、能力网关和结果核对；淘汰手写插件名单与重复写入口。 | 动态增删对象、恢复后补齐内置项、保留用户覆盖；断电/重试/目标不可用用例得到确定状态。 |
| 3．统一工作台及来源视图 | `plugins/automations/src/ui`、共享计划组件，Tasks/Mail 详情接入。沿用工作台设计系统、响应布局和可访问性。 | 同一计划可从中心和来源互查；首页、详情、编辑、历史、窄屏、只读和权限受限视图按同一策略显示。 |
| 4．真实消费者与切换 | 完成 To Do、Tasks→homecli、Mail Outbox，逐一复核其他消费者；停用旧机制，保留现有业务能力。 | 加入一个测试插件，仅注册定义和处理器即可进入工作台并运行。无需改中心 UI 选项、时间循环或 Tasks/Mail 代码。具备 #23 可用的对象级注册接口。 |

### 验收用例

- [ ] **分类与来源**：内置 Tasks 扫描、Task 页的用户提醒、中心创建的同类提醒均在“全部”可见，切换两个管理类型得到正确集合；模块筛选仍能同时看到这两类。模板创建只能生成用户计划。
- [ ] **锁定一致性**：内置扫描可从默认允许频率改到另一允许值，可恢复默认；固定动作、目标、owner 与实例身份可见且不可更改。桌面、Web、可达的 CLI/MCP 与内部写路径对越界、删除或混合补丁均拒绝且不部分落盘。用户计划可删，已产生的运行仍有依据。
- [ ] **注册即接入**：用最小测试插件注册文本/枚举/对象引用等字段，中心自动出现“动作＋表单＋只读原因＋运行历史”；插件停用/恢复时计划状态准确，相同对象反复注册不新增；升级不覆盖用户已调频率或暂停选择。
- [ ] **时间与幂等**：无副作用预览与假时钟真实触发对应；覆盖一次性、间隔、日历/cron、全局时区更改、夏令时、错过窗口，以及暂停后恢复。重复 tick、两前端同时打开、重启和手工按键重传不重复受理同一时隙/意图。
- [ ] **三条领域链**：To Do 完成后不误提醒；Task 模板每次只产生一单且 homecli 占用仍受控；邮箱测试传输覆盖草稿变更、异步已受理、部分成功与未知回执。预览产生零次外部副作用，恢复时不重复发信。
- [ ] **工作台**：桌面双栏与窄屏完成查询、查看固定参数、改排期、保存、返回。未保存变更、过期修订、没有权限和目标不可达均有清楚反馈；全部环节可用键盘操作。来自 Task/Mail 的深链接保留原对象和 planId。
- [ ] **规模与回归**：以 1,000 个计划和 100,000 条模拟发生记录测首屏、过滤、历史翻页与恢复，只读一页时记录读取行数、p95、测试环境与基线；不得通过逐条加载全部历史实现首屏。运行已有工作台全局暂停、桌面/Web 同步、窄屏焦点和断线恢复回归。这里的规模是验收样本，尚未实测。[已有 E2E 用例][h-tests]
- [ ] **架构门禁**：各业务插件不新增私有业务定时循环，不复制相同的排期字段和历史表单；业务执行权限照旧由所属插件核对。新装 Vault 即可完成演示，全流程无需启动 Personal Bot。[仓内调度规则][h-lint]

[h-index]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/index.ts#L371-L381
[h-dir]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/plans.ts#L405-L445
[h-submit]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/plans.ts#L590-L613
[h-zone]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/.agents/dev/notes/context/tasks-and-automations.md#L20-L31
[h-contract]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/contracts/src/automation-plan.ts#L16-L75
[h-ops]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/periodic-plans.ts#L94-L132
[h-config]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/periodic-plans.ts#L341-L415
[h-import]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/periodic-plans.ts#L426-L455
[h-module]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/ui/AutomationsModule.tsx#L46-L94
[h-uiopts]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/ui/PlanDirectory.tsx#L58-L78
[h-uipane]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/ui/PlanDirectory.tsx#L294-L385
[h-taskview]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/tasks/src/ui/TaskReminderPlans.tsx#L24-L85
[h-kinds]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/contracts/src/kinds/automation.ts#L10-L50
[h-mail-sync]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/mail/src/engine/sync-schedule.ts#L208-L231
[h-result-mail]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/tasks/src/engine/result-delivery.ts#L261-L305
[h-mail-effect]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/ui/OccurrenceDetail.tsx#L213-L241
[h-journal]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/periodic-occurrences.ts#L32-L81
[h-history]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/plans.ts#L480-L554
[h-default]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/default-task-scan.ts#L102-L130
[h-remind]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/task-reminder-plans.ts#L76-L109
[h-dispatch]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/task-scan-occurrences.ts#L454-L521
[h-hc]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/homecli/src/engine/dispatch-capabilities.ts#L54-L90
[h-mail-port]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/mail/src/engine/drafts.ts#L541-L556
[h-outbox]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/mail/src/engine/outbox.ts#L114-L145
[h-send]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/mail/src/engine/outbox.ts#L285-L329
[h-tests]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/tests/e2e/workflows/automation-center.spec.ts#L422-L589
[h-lint]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/scripts/check-lint-rules.mjs#L43-L60
[h-tick]: https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/index.ts#L443-L459
[o-list]: https://github.com/stablyai/orca/blob/272f5641458f6f26b3ea95ee154dda1f0f550b61/src/renderer/src/components/automations/listing/AutomationListTableHeader.tsx#L19-L43
[o-detail]: https://github.com/stablyai/orca/blob/272f5641458f6f26b3ea95ee154dda1f0f550b61/src/renderer/src/components/automations/details/AutomationDetailActions.tsx#L45-L100
[o-cron]: https://github.com/stablyai/orca/blob/272f5641458f6f26b3ea95ee154dda1f0f550b61/src/renderer/src/components/automations/authoring/AutomationCustomCronPanel.tsx#L28-L65
[o-run]: https://github.com/stablyai/orca/blob/272f5641458f6f26b3ea95ee154dda1f0f550b61/src/main/automations/automation-trigger-runs.ts#L53-L98
[o-api]: https://github.com/stablyai/orca/blob/272f5641458f6f26b3ea95ee154dda1f0f550b61/docs/reference/plugin-host-api.md#L346-L375
[t3-panel]: https://github.com/pingdotgg/t3code/blob/6a00740f738fc6e1b762aee17eeff1673e6a7a54/apps/web/src/components/chat/ThreadAutomationsPanel.tsx#L76-L102
[t3-held]: https://github.com/pingdotgg/t3code/blob/6a00740f738fc6e1b762aee17eeff1673e6a7a54/scripts/scenarios/held-scheduled-occurrence.e2e.ts#L57-L75
[c-fields]: https://github.com/jhuckaby/Cronicle/blob/58594f350f695e82b4ef43f1879367540025db71/docs/WebUI.md#L683-L706
[c-render]: https://github.com/jhuckaby/Cronicle/blob/58594f350f695e82b4ef43f1879367540025db71/htdocs/js/pages/Schedule.class.js#L1662-L1710
[c-home]: https://github.com/jhuckaby/Cronicle/blob/58594f350f695e82b4ef43f1879367540025db71/docs/WebUI.md#L96-L139
[k-ui]: https://github.com/kestra-io/kestra/blob/61fba4983b322a669bff428aa0f31e49db423a80/ui/src/components/triggers/TriggerEnableDialog.vue#L15-L68
[h-main]: https://github.com/NAMEWTA/huhu/commit/5eee0e9e4352dd875d523624ae3fb6847a9bb021
[k-policy]: https://kestra.io/docs/architecture/server-components/scheduler


## 原始讨论

本次读取无评论。

## 抓取与版本说明

- 原始 API JSON 快照保存在同目录 [issue-24.json](issue-24.json)。
- Issue 正文声明的 Huhu 基线提交为 `5eee0e9e4352dd875d523624ae3fb6847a9bb021`；本次建立 Change 时的本地 `main` HEAD 为 `b391f0a6993dc616db1ba985c9532411cac8a6f2`。
- 本快照仅保留原样抓取材料，不包含需求分析、决策或实施结论；分析与契约请见同 Change 的 `brief.md`、`research.md`、`decisions.md`、`design.md`、`spec.md` 与 `plan.md`。
