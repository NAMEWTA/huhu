# 核心、宿主与插件的功能边界

归属由谁决定业务含义、谁可以发布权威状态、谁负责在故障后对账来判断。文件后缀、页面位置、计时 API 名和能力前缀仅供查找。下表的“项”是固定提交内置清单里的能力声明数；完整 628 项可从调查脚本逐项输出并与注册表核对。[清单查询](inventory.mjs)

| 区域 | 权威状态 / 输出 | 允许的调用关系与具体约束 |
| --- | --- | --- |
| Desktop / Web / CLI / MCP | 窗口、导航、输入焦点、平台交互、协议和当前会话 | 将请求送到 Engine。桌面使用 preload 的 `window.huhuHost`，Web 通过浏览器宿主独立运行，CLI/MCP 保留原主体和可见错误。[桌面宿主](../../../../../../apps/desktop/src/preload) · [Web](../../../../../../apps/desktop/src/web) · [CLI](../../../../../../apps/cli/src) |
| Engine 与 Kernel | 装配、授权、能力名称、插件启停、受理身份、事件和进程生命期 | Engine 提供具体领域实现与宿主依赖，Kernel 拥有主体约束、幂等和恢复次序。整理 `boot` 时逐项保留登记顺序及停用后的目录语义。属于领域的判定放回插件。[装配](../../../../../../apps/engine/src/boot.ts) · [Kernel](../../../../../../packages/kernel/src) |
| Vault / contracts / 编辑与 UI 共用包 | Vault 目录边界、原子写、版本、操作日志、通用索引；DTO 与端口；显示、编辑交互与宿主适配 | 私有领域规则由插件解释。共享组件可处理 Markdown、文件选择和声明式卡片；访问数据仍携带原调用者。[Vault](../../../../../../packages/vault/src) · [合同](../../../../../../packages/contracts/src) · [工作台](../../../../../../packages/workbench/src) |
| Automations · 41 项 | 规则、统一计划、`planId/revision`、启停窗、到期发生、补跑、动作回执和全局暂停 | 来源描述要做的领域动作。中心为具体时间受理，调用源执行并保存发生。任务跟进/提醒、专注截止、事件观察、手动运行分别保留各自触发语义。[计划合同](../../../../../../packages/contracts/src/automation-plan.ts) · [引擎](../../../../../../plugins/automations/src/engine/index.ts) |
| Notes · 87 项 | 普通笔记、日记、附件、档案、批注、资料来源、知识发布、记忆、Wiki 和派生索引 | `notes.*`、`archives.*` 等以实际声明归属核验。Notes 决定文档标识、来源、可读版本、遗忘、内容校验及重建；定期维护登记计划。Vault 可作为具体索引机制的提供者。[文档服务](../../../../../../plugins/notes/src/engine/service.ts) · [知识发布](../../../../../../plugins/notes/src/engine/knowledge/publication.ts) |
| Inbox · 8 项 | 捕获、处理状态、原输入绑定、转换意图以及关联的目标标识 | 调用目标的创建能力，由目标域确认回执。撤销转换解除绑定，原文档/任务继续由其所有者管理。[转换](../../../../../../plugins/inbox/src/engine/service.ts) |
| Tasks · 41 项 | 任务、状态、评论、受理的派遣与提问回执 | 提供资格和结果。跟进、提醒和按期扫描进入 Automations；homecli 负责执行通道。任务 Markdown 的状态和执行标识归 Tasks。[任务服务](../../../../../../plugins/tasks/src/engine/index.ts) |
| Ledger · 74 项 | 账簿、导入、交易、预算、冲销与固定收支的记账规则 | 业务发生由 Ledger 入账，周期意图由 Automations 提供。金额、币种、日期和重复导入保持原语义。[固定收支来源](../../../../../../plugins/ledger/src/engine/recurring.ts) |
| Mail · 56 项 | 账号、同步游标、邮件/文件夹、草稿、附件和发送结果 | 自动同步通过来源端口排期，手动刷新仍走 Mail 操作。内容成为知识证据时由 Notes 建立来源；凭据保持模块归属。[同步计划](../../../../../../plugins/mail/src/engine/sync-schedule.ts) |
| Versioning · 22 项 | Git 历史、冲突、检查点、回滚和远端同步 | 周期同步由 Automations 排期。对已接收写入的历史重试由原队列收尾；知识内容的备份、历史可见性和恢复要调用 Notes 的策略。[同步计划](../../../../../../plugins/versioning/src/engine/sync-plans.ts) · [历史收尾](../../../../../../plugins/versioning/src/engine/pending-history.ts) |
| SSH · 164 项 | 主机、信任判断、所属连接/终端/文件会话、传输和监控采样结果 | 定期业务监控经计划来源。连接的 ACK 超时、租约及流量控制随连接取消；公开入口仍逐对象授权。[监控计划](../../../../../../plugins/ssh/src/engine/monitor-plans.ts) |
| homecli · 108 项 | HC 工作区、面板、终端生产者和挂接租约、运行回执与原生历史关联 | HC 是宿主边界。按时间派遣归 Automations，派遣任务的业务状态归 Tasks。多个视图可共享一个会话但各自关闭订阅。[会话桥](../../../../../../plugins/homecli/src/engine/terminal-bridge.ts) · [客户端](../../../../../../packages/herdr-client/src) |
| Safe · 20 项 | 个人保险箱密文、解锁期和条目 | 只返回允许的结果；模块凭据仍按既有用途、锁定和调用者条件处理。加密和权限强度属于等价条件。[保险箱](../../../../../../plugins/safe/src/engine) |
| Agent Guide · 7 项 | Vault 中的工具指南、保留和恢复记录 | 从权威能力目录生成指南，维护用户编辑语义；生成和权限判定各有自己的所有者。[指南](../../../../../../plugins/agent-guide/src/engine) |
| 外部插件、native 与 vendor | 外部插件清单/安装作用域、按平台的 PTY、受固定版本约束的上游组件 | 示例 `daily-review`、`portable-export`、`quick-clip` 按外部插件注册/撤销、冲突和运行时依赖验收。宿主只暴露明确的端口；原生资源随其拥有者释放。[样例](../../../../../../examples/plugins) · [原生](../../../../../../native/agent-pty) · [上游库](../../../../../../vendor) |

## 定时功能如何划线

1. **新业务发生。** 到点同步邮件、生成固定收支、采一轮监控、维护 Wiki/记忆、同步版本、提醒和跟进任务，即使只在未来发生一次，也需要在 Automations 有身份、时间依据、修订、取消和结果。Notes、Ledger、Mail、SSH、Versioning 已通过 `periodicPlanSourceService` 登记。不同类型的任务提醒已用 Automations 自己的跟进/提醒端口，保持既有计划、页面及触发语义。
2. **动作执行。** 以“修改邮件同步间隔”为例，来源页提交当前计划修订，中心更新并安排发生，Mail 使用该发生和冻结输入执行同步并回报。中心和来源页都读取同一计划。两张页面同时编辑只允许匹配修订的一次成功。
3. **技术计时。** UI 防抖、输入法提交、已接收动作的 ACK/取消、连接超时、租约回收、授权到期的主动收紧、文件事件合并绑定到对象或作用域。即使关闭 Automations，活动连接仍须超时、过期访问仍须被拒绝。逐项登记目的、开启/关闭位置、最长寿命及是否产生新业务发生。对“重试”还要区分核实一个已发生动作与创建下一个动作。
4. **静态规则的覆盖。** `oxlint.json` 对插件 engine/shared 配置已有两个调度规则。它能捕获 `setInterval` 的若干调用形式与显式自排队；组合函数、第三方周期 API、跨模块回调、宿主和原生路径仍须追到业务入口。固定提交的 174 行来自 103 个文件，已按所有者和触发场景列出全部行号。[计时逐文件清点](scheduling-audit.md)对停用状态、计划修订、时钟跳变、休眠唤醒做动态验证。[规则](../../../../../../scripts/lint-scheduling.mjs) · [门控](../../../../../../plugins/automations/src/engine/schedule-gate.ts)

## 笔记、知识和通用文件的分界

| 请求 | 完整调用链 | 验收边界 |
| --- | --- | --- |
| 收件转笔记或档案 | `inbox.convert` → 绑定原捕获版本和转换 ID → `notes.create` 或 `archives.create` → Notes 原子提交文档、身份与回执 → Inbox 读目标 ID 并回填 | 结果丢失按原 ID 核实。重复调用只出现一个目标。正文、空字符串、Markdown、附件关系和撤销后保留目标均可检查 |
| 转任务 | 同一条捕获绑定 → `tasks.create` → Tasks 按保留 ID 核实 → Inbox 回填 | 返回目标 ID。列表读取、日志及插件间回执不复制任务正文 |
| 提取邮件或会话为知识来源 | 原来源域核实身份和访问范围 → Notes 建立来源和出版代次 → 查询时再次核实可读范围 | 来源撤权、删档、切换主体或忘记后正文、摘录、引用、分数和历史不能泄漏原内容 |
| ZIP 导出、Git 快照或通用树读取 | Vault/Versioning 执行字节和历史机制 → 调用 Notes 的受管内容选择、验证和恢复策略 | 只读、跨 Vault、附件选项、散列变化、取消及还原的可见结果各自保留。文件扩展名不足以认定知识所有权 |

本轮 Inbox 的两个目标 reader 由 Engine 在已有装配点注入。选择同步、只返回已提交目标 ID 的只读函数，是为了让已获准的转换在写入后遇到插件停用仍能核实。若改成每次走新的公开查询能力，会改变在途回执的可见性和可调用面。新转换仍先检查插件启用状态；正文写入继续走原 Dispatcher。旧 Vault 插件专用导出已删除。[装配点](../../../../../../apps/engine/src/boot.ts) · [Inbox](../../../../../../plugins/inbox/src/engine/index.ts)

## 如何发现下一处越界

已发现一处需要保留用户行为的交界。笔记改名/移动时，Notes 会扫描 `Tasks/*.md` 并重写任务正文内的双链。`rewriteFile` 特意保留任务 frontmatter 字节。笔记与任务共同决定重命名事务能否成功，当前实现由 Notes 直接识别任务路径。后续由任务领域给出可重写正文及版本约束，再参加同一个操作日志提交。验收需涵盖单文件、文件夹、同批改名、并发改任务及失败后的全体回退。[重写入口](../../../../../../plugins/notes/src/engine/service.ts) · [任务票](tasks/11-tasks.md)

SSH 的定时入口也有两条可区分的实际路径。持久监控面板经计划来源登记；临时连接视图通过 `period(source, true)` 排除具有 `panelId` 的使用者，只在有启用的临时观察者时安排下一次采样。关闭最后观察者时应取消挂起请求。两种观察者共享同一连接时，应证明暂停持久计划后，临时采样不会替它产生新的业务发生记录。[监控实现](../../../../../../plugins/ssh/src/engine/monitors.ts) · [SSH 票](tasks/13-ssh.md)

从清单、编译入口、运行时 `provide/service`、动态 `api.call`、HTTP/CLI/MCP 能力名、事件订阅、字面文件路径、SQL 表与打包入口双向查找。对一项状态记录所有读者、写者、删除者、重放者和备份者；新路径必须能归到同一个领域决定。静态同名冲突可完整枚举，动态注册、回调所捕获的过期授权和跨进程重启需要单独验证。每张票的关闭条件包括删除替代入口和从真实调用方重放失败路径。
