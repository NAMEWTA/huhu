# Personal Bot 的架构、设计模式与业务流

同一位 Bot 能从会话接活、从计划接活、听见同事的请求，在自己的主机上恢复工作，把证据交回给发起方。Orca 将这些职责分在 Bot 控制器、协作运行时、结构化会话宿主、注册表和各家适配器。Huhu 以相同结构组织产品，以既有模块承接其拥有的数据和副作用。固定源码与每项对应的行为见[复刻对照](orca-parity.md)。

## 一笔工作的调用方向

```mermaid
flowchart TD
  Web["工作台与 H5"] --> Entry["Engine 能力入口"]
  Ingress["计划、外部渠道与 CLI"] --> Entry
  Entry --> Personal["Bot、群组与工作服务"]
  Personal --> Tasks["Tasks 委托、回件与验收"]
  Tasks --> HC["HomeCLI / HC 项目执行"]
  Personal --> Host["结构化会话宿主"]
  Host --> Router["按会话 owner 路由"]
  Registry["Harness 注册表"] --> Router
  Router --> Pi["唯一生产适配器 Pi"]
  Pi --> CLI["Pi Coding Agent 原生 RPC"]
  Host --> Journal["运行事实与待答项"]
  Tasks --> Views["授权查询和关系树"]
  Journal --> Views
```

1. 身份从认证上下文解析。外部渠道还绑定来源实例、频道/线程、发起人和授权 Bot。浏览历史、展开详情或重连只读数据库或 Vault 投影。纯 Bot 工作项由 Personal 持久受理；涉及正式 Task 或跨主体委托时先由 Tasks 登记，再通知接收方。关联的 Bot 工作项保留 taskId 与只读投影；普通问候和群聊保留在原会话。
2. Bot 服务确定这次办理的角色、工作目录、会话、允许的工具、资源修订、来源和回报地址。已有会话读取绑定的宿主及 Harness；新会话由策略选中已注册的 Pi。会话宿主取得有代次的写权，先订阅、再打开/附着、再投放已持久化的输入。
3. Pi 适配器探测当前主机，启动或恢复原生会话，将 Pi 命令受理、工具、待输入、轮次收束、退出翻译为中性事件。会话宿主记录可核对事实，发出带游标的快照更新。Bot 控制器通过业务端口继续工作，实际项目执行由 HomeCLI/HC 接管。
4. 协作服务调用 Tasks，为每个接收人登记自己的正式委托、投递和回件。负责方可以追问、退回、接收产物或保留阻塞；根任务由 Tasks 的有权负责人验收。渠道出口或内部收件人按原入口的权限与线程领取回报。用户关闭所有页面时，宿主仍持有活动工作的生命周期。

[Orca 业务运行时](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/orca-runtime-bots.ts) · [Bot 控制器](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/bots/bot-controller.ts) · [会话宿主装配](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/agent-session/installation/structured-agent-session-host-assembly.ts)

## 分层与工程落点

以下为目标代码职责；路径以实施时仓库规范校正。基线尚无 `plugins/bots/`。

| 位置 | 设计模式与职责 | 调用边界 |
|---|---|---|
| `packages/contracts/src/` | 跨进程的标识、授权可见 DTO、能力与事件信封，用 Zod 校验 | 不导出 Pi 类型、进程对象、可执行路径和账号秘密 |
| `plugins/bots/src/engine/` 领域与应用服务 | Bot 生命周期控制器；group/thread、工作项视图、来源回路、协作收件与待答项。命令和读模型分离；有副作用的调用只走命令 | 依赖宿主/模块服务与小口径接口，内聚各业务状态。UI 不直接调用适配器 |
| 同插件的会话宿主 | 管理 acquire/open、独占写权、队列、投放、活跃代次、取消、恢复和订阅；按注册信息装配并路由 | 详见[接口契约](harness.md)。锁和所有权按 Vault、host 和 session 建立，页面及显示名不参与寻址 |
| 同插件的 Harness 实现 | 注册定义与工厂、适配器策略、能力协商、反向事件归一；Pi 私有目录包含启动、JSONL、原生资源、session 解析 | Pi Runtime 是唯一生产注册。未来原生 SDK 可用自己的调用与事件方式；注册测试替身时无需改业务服务 |
| Tasks、Automations、HomeCLI、Notes / Knowledge、来源插件 | 模块拥有其数据和执行；Bots 调用显式 capability，消费有身份的回执；每次来源与目标调用共享关联 ID | 同进程走 Kernel，跨宿主走现有授权网关；对外 CLI/MCP 按描述符开放 |
| `plugins/bots/src/ui/` 和共享 Workbench | 按快照、增量、游标建立列表／关系／看板／详情。正交表示业务进度、执行存活、权限与新鲜度 | 桌面和手机复用相同 API 与同一份权限判定。真实主机路径和原生文件只按权限披露 |

技术栈基于当前 Huhu 的 Node.js、TypeScript、pnpm workspace、Cordis/Kernel、Zod、React、Vite、Workbench、HTTP/WebSocket、Vitest 和 Playwright。发行取证覆盖桌面宿主及服务器。版本以当期锁文件、系统可执行程序和实际探测三者分别登记。[仓库依赖与脚本](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/package.json) · [插件注册规范](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/skills/huhu-dev/references/builtin-plugins.md)

## 记录、归属与寿命

| 记录 | 建议持久位置或所有者 | 核对要点 |
|---|---|---|
| Bot / team / group / thread | `Bots/homes/<botId>/bot.json` 保存身份、主机、角色、默认 harnessId、资源修订和账号引用；组记录成员及来源主机，线程使用稳定 ID | 显示名可改。组成员变更有版本，发送、追问及回报前校验当前权限。共享引用和本机实例保留各自身份 |
| 用户资产 | `Bots/homes/<botId>/workspace/` 内 `AGENTS.md`、`SOUL.md`、`MEMORY.md`、`.agents/skills/`、`desk/` | 用户拥有的人格和材料持久保存；生成入口可重建。记忆有来源、修订和撤回通路，跨 Bot 访问按显式授权 |
| 会话与运行 | 宿主管理 `<vault>/.huhu/bots/` 中的逻辑绑定、运行事实、待答/投放意图与恢复游标。持久绑定记录 vault、bot、host、session、harnessId/契约版本、原生不透明引用。Pi 将自己的历史写入独立 `Bots/homes/<botId>/sessions/` | 应用会话、一次办理、一次调度和一个进程有不同寿命。可重建索引负责查询；流式 token 不双写。原生 JSONL 由 Pi 按其格式读取 |
| 根 Task / 派遣 / Delivery / Response | Tasks 已有数据与回执为事实源。如需正文归档，用同一 Task 下面的受控 Markdown 与附件引用；每接收方一条可独立追踪的 Delivery | 至少保存 rootTaskId、requestId、deliveryId、parentDeliveryId、双方、来源时间/修订、结果类别、附件摘要、验收人。针对同一分支的追问另关联原委托 |
| 项目工作与产物 | HomeCLI 持有 machine、space、workspace/worktree、原生 run、HC session 与观察时间。Personal 只保存经确认的关联 | 文件、diff、PR、检查结果保留证据出处。终端 idle、项目 worker_done、业务回件和根 Task 验收分别呈现 |
| 时间、渠道与凭据 | 计划及 occurrence 归 Automations；外部连接、签入、目的地、投递回执归来源服务；账号秘密保留在真实宿主凭据存储 | 稳定外部事件 ID 与回复目标分开持久化。导入、共享、复制模板、查看诊断均不复制凭据或扩大接收人范围 |

## 会话、协作与崩溃恢复

| 中断窗口 | 处理及用户可见结果 |
|---|---|
| 同设备双击、Web/H5 并发、外部事件重投 | 以权限域、操作 ID 和目标建幂等键，摘要不一致报冲突；同文的另一条独立操作正常办理。同一会话单写，不同 Bot 可在宿主预算内并行 |
| 已登记意图，执行方可证明还未受理 | 按原标识继续调度。若在可能已投放后丢 ACK，先查原会话、工具及业务回执；不能证明时标“结果待核对”，由有权人决定新意图 |
| 工具发问早于 ACK、两端争答、订阅掉包 | 按 session/run/generation/dialog 关联；一次有效占用，旧代次失效；快照带序列，增量重复可丢弃、断档重读。纯通知无回答接口 |
| 会话成功结束，分支仍未回件 | 所有者按 request/dispatch 的显式回应判断。失败、拒绝、未答复、阻塞与完成回件各自有因。已有两份回件仍可能等待根目标联验 |
| 自动化未启动、工作区移交失败、远端连接中断 | 只对可证明未启动的自动化 run 提供一次明确再发；收到移交拒绝须回滚已变更归属。远端不确定的创建/投递按原保留号与目标查回执；不得跨主机隐式替代 |
| 插件停用、宿主重启或长时间无人在线 | 插件先关受理与授权入口，然后对账、终止或释放属于自己的会话活动，保留资料。重启依据实际所有者、会话和主机身份恢复；可读历史与旧进程可重接分别展示 |

Orca 文档中的 Bots 默认开启。Huhu 遵循 #25，按 Vault 开关、默认关闭，这是本项目明确的宿主差异。Engine 保留正在办理或等待活输入的活动引用；普通浏览和休眠 Bot 不启动模型。投影按授权过滤后才计算计数。只读挂载即使有本地临时 stateDir，也无写入和执行权。正式委托由父节点分派，防止环和重复派发；单次 run 对并发/深度/工作量设置宿主预算，耗尽时显示排队或请负责人决策。没有来源证据的 HC 子节点显示“明细未提供”。

[Orca 受理、取消及所有权](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/native-chat/agent-session-wire/providers/structured-agent-session-adapter.ts) · [Orca 原始请求结果](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-request-outcome.ts) · [Huhu Vault](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/packages/vault/src/vault.ts) · [Engine 空闲退出](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/apps/engine/src/run-engine.ts)

## 派遣关系的具体例子

A 为根任务负责人，将“核对服务端错误”交给 B，将“验证客户端展示”交给 C。B 对 D 的 HC 再发项目请求。树的 A 层只计算 B/C 两个直属 Delivery。D 返回了带版本的日志和测试，B 根据它写自己的回报；C 回复“缺测试环境”。A 看到“直属回件 2/2，C 阻塞，根任务待验收”。点击 D 打开原项目工作区和授权证据。若 D 还有两个 HC 成员，只显示 HC 已报告的原生父子关系。附加证据或读详情均不产生新的正式委托。

群聊亦可产生正式分工。群消息、@ 成员及其回复保留在原 thread，每个正式请求拥有自己的 ID。Bot 提议新建另一位 Bot 时，另建“创建 Bot 提案”卡片，主人确认才分配身份，多设备确认只创建一次。卡片不是普通任务的接单回执。[Orca 群运行时](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/bots/bot-group-runtime.ts) · [提案创建语义](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/bots/bot-offer-creation.ts)
