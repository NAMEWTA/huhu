# #29 Personal Bot · Orca 架构复刻与可插拔 Harness

## 宿主接口

本文件定义实施契约。Bot 由 Huhu 拥有身份、工作区、权限和协作记录。Harness 是承担模型会话、工具与生成过程的执行实现。一个 Bot 当前选用一个 Harness，一段已经建立的会话固定归属该 Harness。第一版生产注册表仅包含 `pi`，通过执行机器上现成的 Pi Coding Agent CLI 提供能力。以后自研 SDK 只需实现同一宿主接口、注册其定义并通过契约测试。本次交付的是设计文档，以下行为均待实现。

[总体设计](design.md) · [Pi 扩展接入](extensions.md) · [实施与验证](plan.md)

## Orca 的实际组成

| Orca 固定源码 | 可观察行为 | Huhu 对应点 |
| --- | --- | --- |
| [注册项类型][registration] · [生产注册表][registrations] | 定义与运行实例分离。元数据可解析身份、主机、账号和模型目录，工厂获得宿主依赖。Orca 在组合入口装配多个具体实现。 | `HarnessDefinition` 描述身份、契约版本、能力及探测。每个实现提供工厂。生产装配只有 Pi。 |
| [宿主装配][assembly] · [会话路由][router] | 宿主首次使用时创建注册表与 Router。创建按 agent 选择，既有 session 的 dispatch、answer、cancel 发给取得它的适配器。 | `HarnessRegistry` 校验唯一 ID 和接口版本，`SessionRouter` 先核对持久绑定、再取得当前会话的唯一所有者。 |
| [统一受理与结果][outcomes] · [适配器边界][adapter] | admission、provider 确认、拒绝和结果未知有独立语义。提供回合投递、原生会话、交互问题、可选操作、退出与资源回收。 | `HarnessAdapter` 向 Engine 返回规范化事实。业务结果由业务对象及可验证产物决定。 |
| [Pi 元数据][pi-meta] · [Pi 工厂][pi-register] · [真实适配器][pi-adapter] | Pi 占一个注册项，独立实现启动解析、原生状态、控制与退出。 | Pi 相关协议、原生标识、包加载、版本判断和错误映射都留在 Pi 适配器内。 |
| [Pi 启动参数][pi-launch] · [恢复绑定][pi-resume] · [能力定义][pi-def] | Orca 用 `--mode rpc` 配合独立子进程，恢复时核对原生文件标头和 cwd；能力记录明确说明 fork、压缩、steering 等差异。 | Huhu 给会话固化运行机器、工作区与绑定。客户端按当前会话的有效能力展示操作。 |

这是对 Orca 模式的 Huhu 接口设计；下文的类型名及错误分类用于 Huhu 实施，并非声称 Orca 导出了同名 API。

## 契约与责任

| 接口 | 输入和输出 | 失败、顺序及资源所有权 |
| --- | --- | --- |
| `HarnessDefinition` | 稳定 ID、契约版本、显示信息、能力描述及约束，`probe` 返回执行机上的可用性、实际版本、不可用原因。工厂接收日志、执行机解析、资源读取、事件写入等必要端口。 | 查看 Bot 或目录可只读探测，不启动模型。注册重复 ID、缺必需操作、接口版本不受支持，在装配时明确失败。凭据只保存在执行机，业务配置保存引用。 |
| `HarnessRegistry` | 接受受信任的定义和工厂。按 ID 获取定义、创建适配器，枚举已注册项目。 | 未知 ID 返回可解释的错误。选择尚未实现的适配器不会自动改投 Pi。测试替身仅由测试组合入口注入。 |
| `SessionRouter` | 新建时从 Bot 配置取 harnessId，既有会话按持久绑定取值。校验授权、Vault、Bot、工作区、会话、目标代次；建立并释放会话所有权。 | 同一会话相竞争的写入串行，取得所有权后才能投递。修改 Bot 默认 Harness 只影响以后明确新建的会话。跨 Harness 继续须另立显式导入方案。 |
| `HarnessAdapter.open / resume` | 输入宿主会话标识、工作区、账号引用、资源修订和可选原生绑定，返回经核验的活动句柄及能力快照。宿主先建立事件接收器，再启动握手。 | 精确恢复从签发绑定的实现读取 opaque 原生标识。未落盘、文件缺失、工作目录或执行机不匹配各自说明。内存 SDK 可返回与适配器作用域绑定的句柄，无需暴露 PID、路径或 RPC 概念。 |
| `HarnessAdapter.dispatch` | 输入操作 ID、runId、消息/附件引用、会话代次、可选已支持的发送语义；输出 admission。消息增量、工具执行、待答问题、回合收束通过事件通道进入宿主。 | 区分已受理待确认、开始、排队、由本地命令消费、拒绝与不确定。ACK 后发生的错误以随后事件记录。已消费命令可结束而没有模型回合。 |
| `HarnessAdapter.answer / cancel` | 回答使用当前会话、交互 ID、代次与幂等操作 ID，取消须指定交互或运行范围。返回送达状态，再以协议能够提供的事实补全。 | 过期问题、无授权、重复抢答、目标已结束或能力不支持分别返回。点击取消、写入成功、工具实际终止各自留证。 |
| `HarnessAdapter.inspect / close` | 检查运行与原生会话证据，订阅可回收；结束后关闭、解绑、排空待处理事件与写入。可选动作包括压缩、分叉、模型切换、运行中输入、原生资源目录等。 | 超时、丢失回执、退出和操作失败分别报告。无法证明已停止时保留恢复线索。插件停用时回收其拥有的全部活动，保留历史和用户材料。 |

域服务只依赖规范化的宿主协议。Bot、Team、任务、收件箱、卡片、HTTP/WS DTO 和 Web/H5 不导入 Pi 包或解析 Pi JSONL。Pi 的模型服务商与模型 ID 属于该 Harness 的模型配置；Pi extension 的增删属于该 Bot 的资源配置。两者都不改变生产 Harness 的数量。

### 最小开发接口草案

以下 TypeScript 描述 Huhu 侧调用形状。产品代码待实施；规范化消息、授权引用、结果和错误由 contracts 中的判别联合细化，事件流归会话宿主订阅处理。

```ts
type HarnessId = string;
type Admission =
  | { kind: "accepted"; operationId: string }
  | { kind: "admitted"; operationId: string; disposition: "started" | "queued" | "handled" }
  | { kind: "rejected"; operationId: string; reason: string }
  | { kind: "unknown"; operationId: string; evidenceRef?: string };

interface HarnessDefinition {
  readonly id: HarnessId;
  readonly contractVersion: number;
  readonly capabilities: CapabilityDeclaration;
  probe(host: AuthorizedHostRef): Promise<ProbeResult>;
  createAdapter(ports: HostPorts): HarnessAdapter;
}

interface OptionalOperations {
  compact: { input: CompactRequest; result: CompactReceipt };
  fork: { input: ForkRequest; result: ForkReceipt };
  // 其他受契约版本管理的可选操作采用相同形式。
}
type OperationHandlers = {
  [K in keyof OptionalOperations]?: (
    session: LiveHandle, input: OptionalOperations[K]["input"]
  ) => Promise<OptionalOperations[K]["result"]>;
};

interface HarnessAdapter {
  readonly operations: OperationHandlers;
  open(input: OpenSession, events: SessionEventSink): Promise<OpenedSession>;
  resume(binding: VerifiedBinding, events: SessionEventSink): Promise<OpenedSession>;
  dispatch(session: LiveHandle, turn: TurnCommand): Promise<Admission>;
  answer(session: LiveHandle, answer: InteractionAnswer): Promise<DeliveryReceipt>;
  cancel(session: LiveHandle, target: CancelTarget): Promise<DeliveryReceipt>;
  inspect(binding: VerifiedBinding): Promise<SessionEvidence>;
  close(session: LiveHandle): Promise<CloseEvidence>;
}
```

- `HostPorts` 提供被授权的资源、日志与宿主服务；事件接收器在 open/resume 之前准备好。`OpenedSession` 返回短期句柄、适配器私有且可序列化的恢复引用、实际能力和本次代次。宿主检查事件代次后才向读端发布。
- `TurnCommand` 携带 operationId、runId、目标代次、输入与附件引用。`InteractionAnswer` 还携带原问题及经校验的答复。`SessionEventSink` 接收带 session、run、代次及可关联工具或交互 ID 的事件，宿主分配发布序列。
- 可选操作按能力登记并有类型化的参数与结果，注册时校验相应 handler；对外的错误需区分永久不支持、暂不可用和执行结果未知。例如调用 compact 时，Router 在本代次核对权限和有效能力，再将参数交给会话 owner 的 operations.compact；未注册或当轮禁用均返回类型化原因。多个模型供应商仍属于一个 Pi 注册项。

### 能力协商

有效能力取适配器声明、执行机和安装版本的真实探测、会话当前状态、调用方权限的交集。保留支持、暂不可用和未验证，并附原因。缺失能力不模拟成功。上游 Pi 声明支持图片、steering、压缩和 portable fork 等，`threadGoal` 为 false。Huhu 能力只有在对应路径已实现并通过该平台验证后才可宣告可用。生产扩展加载、目录发现和真实调用的证据见 [Pi 手册](extensions.md)。

## 状态、数据与恢复

- **会话绑定。** Engine 原子保存 `vaultId/botId/sessionId/harnessId/contractVersion/hostId/workspaceRef/generation`、账号引用和由该适配器签发的 opaque 恢复信息。持久原生引用与短时活动句柄分开；Pi 的 JSONL 路径与原生会话 ID 放在绑定私有段。用户改名、换设备查看或关页不改变这段归属。
- **幂等。** 宿主先落操作意图，再投递。相同作用域的同一操作 ID、同一载荷返回原回执；相同 ID 携带不同载荷明确拒绝。不同操作 ID 可以提交相同文本。并发抢答只能有一个持久认领；写入管道后的崩溃保留“待核对”，不重复可能有副作用的操作。
- **事件。** 适配器按会话代次归一化消息增量/完成、工具开始/结果、交互提出/失效、取消/退出、低层回合结束/无后续自动工作等。Engine 按会话维护单调序号与订阅游标，先应用去重规则并按需持久化，再对外发布快照或增量。匹配代次、run、toolCallId 与原生事件可用的标识；对没有原生事件 ID 的重复内容，不凭文本相似度合并。新订阅避免快照与增量交接丢事件。
- **异常。** 安装缺失、版本不支持、认证或模型未配置、恢复归属错误、暂不可用、显式拒绝、交互过期、子进程退出、结果未知可分别诊断。对仍在工作的会话保留 Engine 活动占用。设备断线后按游标重连。重启时核对宿主日志、原生可恢复历史、已确认工具结果及交互代次；业务响应来源与产物可独立追踪。

## Pi 唯一生产实现

1. 在执行机器解析实际 Pi 安装、账号和工作目录，逐次核对版本；构造独立 argv，经 `pi --mode rpc` 通信。Pi 上游基线为 `@earendil-works/pi-coding-agent` **1.8.0**；该值描述所核源码，支持的安装版本须经实际协议探测。Windows 测可直接启动的入口或受控 Node 加实际 CLI 入口，Linux 测服务账号。Pi SDK 的 `createAgentSession()` 是独立的进程内 API；首版按 Orca 的进程边界接入。[Pi 包][pi-package] · [官方 RPC][pi-wire] · [官方 SDK][pi-sdk]
2. 持续读取 stdout 与 stderr，前者按 LF 分帧，跨块解码 UTF-8 并处理写入背压。命令按唯一 ID 关联应答，扩展问答使用原请求 ID。先监听后 `get_state`、再取得经核验的会话身份。不同进程代次的帧不能覆盖当前状态。[协议与时序][pi-wire] · [会话状态字段][pi-state]
3. 把 `prompt` 的 `started/queued/handled`、`agent_end`、`agent_settled`、模型错误、取消和工具 `isError` 分别映射。`agent_settled` 仅证明 Pi 当轮没有自动后续工作；向任务或发送者出具结果时必须对齐该业务记录所要求的回执或产物。提问可以早于 `prompt` ACK。[命令行为][pi-prompt] · [扩展问答][pi-ui] · [工具事件][pi-events]
4. 精确恢复时校验 Bot、主机、工作目录、原生文件与标头。新建、续会话、明确分叉分开记账。进程重启更新代次，旧问题失效；旧操作可核对但不得自动重放。关闭用原生正常退出通路，回收订阅及活动占用。[Orca 的恢复解析][pi-resume] · [Pi 原生会话][pi-session]

## 未来自研 SDK 的接入与验证

未来贡献者实现新的 `HarnessDefinition` 与 `HarnessAdapter`，在独立模块翻译 SDK 的事件与原生会话，提供 pinned 账号与工作区、能力、恢复方式和诊断，最后在宿主组合入口增添一项注册。若 SDK 没有结构化对话框、分叉或持久会话，就如实返回相应能力和原因。业务域无需新增针对实现名称的分支。生产依赖、安装探测、账号、配置页或网络请求中本轮均只有 Pi；测试替身不作为可选运行模式发给用户。

| 验收组合 | 具体用例及通过条件 |
| --- | --- |
| 契约测试替身 | 用测试专用内存适配器响应同一宿主端口，使用非文件原生引用、无 PID/无 stdin/stdout；完成创建、消息、事件、取消与关闭。将 fork 设成不支持，验证 UI 与 API 的一致结果。确认同一业务流程代码未改变。 |
| 注册与所有权 | 生产枚举恰为 `[pi]`；重复 ID、未知 ID、不支持版本、旧代次、跨 Bot 与跨 Vault 的请求各自失败。测试配置注册第二个替身后，针对既有会话的 dispatch、answer、cancel 始终命中原所有者。 |
| 并发与故障 | 两端重复提交与抢答；事件先于 ACK；相同字串不同操作；写入后失联；旧代次迟到；关页与 Engine 重启；检查有序视图、唯一副作用及不确定结果。 |
| Pi 原生 CLI | 在 Windows 和 Linux 的真实进程进行 `get_state`、具体会话恢复、对话与正常退出。再以已安装真实扩展验证仅 A 加载；配置模型后验证真实工具结果、失败与取消。分开记录模拟、免模型、真实模型及发行环境的执行证据。 |

[registration]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/agent-session/installation/structured-agent-runtime-registration-types.ts#L132-L159
[registrations]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/agent-session/installation/structured-agent-runtime-registrations.ts#L271-L298
[assembly]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/agent-session/installation/structured-agent-session-host-assembly.ts#L43-L74
[router]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/native-chat/agent-session-wire/providers/structured-agent-session-adapter-router.ts#L32-L55
[outcomes]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/native-chat/agent-session-wire/providers/structured-agent-session-adapter.ts#L94-L116
[adapter]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/native-chat/agent-session-wire/providers/structured-agent-session-adapter.ts#L191-L234
[pi-meta]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc-runtime-metadata.ts#L28-L63
[pi-register]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc-runtime-registration.ts#L20-L89
[pi-adapter]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc/rpc-session-adapter.ts#L147-L205
[pi-launch]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc/launch/rpc-launch.ts#L176-L201
[pi-resume]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc/launch/rpc-launch-resolution.ts#L162-L211
[pi-def]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc-agent-definition.ts#L3-L25
[pi-package]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/package.json#L1-L24
[pi-sdk]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/sdk.md#L1-L32
[pi-wire]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/rpc.md#L3-L94
[pi-prompt]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/rpc-commands.md#L7-L45
[pi-state]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/rpc-commands.md#L155-L186
[pi-ui]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/rpc-extension-ui.md#L3-L29
[pi-events]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/json.md#L101-L127
[pi-session]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/session-format.md
