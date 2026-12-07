# Personal Bot 的原生 Pi 架构

本开发设计服务于 [Huhu #29](https://github.com/NAMEWTA/huhu/issues/29)。首版只有一个可执行 Agent：运行机器上真实安装的 **Pi Coding Agent**。用户创建的每位 Bot 都有持久身份、可定位的工作目录、单独存放的原生会话和自己启用的 Pi 资源。Bot 可以休眠，Engine 在需要时以 `pi --mode rpc` 启动或恢复它。用户在桌面或手机访问同一个 Engine。扩展协议与包管理见[扩展开发指南](extensions.md)，实施顺序与验收见[开发计划](plan.md)。

## 1. 一次工作的调用链

```mermaid
flowchart TD
  W["桌面 Web / 手机 H5"] --> E["Vault 写入端的 Huhu Engine"]
  E --> B["Bots 服务 · 身份、受理、事件"]
  B --> H["Bot Home · 人格、工作区、会话绑定"]
  B --> P["本 Bot 的 Pi 子进程"]
  H -->|显式输入与资源路径| P
  P -->|原生读写| S["本 Bot 的 Pi 会话 JSONL"]
  P -->|RPC 事件和扩展提问| B
```

1. 用户选择 Bot，工作台通过已有能力接口提交带 `clientRequestId` 的输入。Engine 从调用上下文确定 Vault 与授权，并分配一次 `runId`。浏览器不提供本机绝对路径。
2. Bots 读取稳定的 Bot 配置、宿主账号引用和启用资源，固定本轮配置修订，检查目标工作区与指定会话归属。持久保存业务受理记录之后，才允许子进程执行。
3. 启动器借助已解析的宿主命令、独立 argv、工作目录和必要环境启动 Pi，建立普通管道。先订阅事件，握手取得 Pi 实际报告的 session 信息，再发本次输入。会话首条用户或助手消息之前，Pi 可以只分配 session 路径而尚未创建文件。
4. Pi 负责实际调用模型、工具、扩展和写原生会话。Engine 提取上层需要的消息、工具进度和待回答项。用户在手机回答时，Engine 校验问题仍属于活动中的进程代次，再写回 Pi。
5. 本轮收束后，Engine 持久化结果和可恢复绑定，释放该次运行占用。后续输入可恢复到同一份会话，其他 Bot 的工作按其自身配置独立运行。

Orca 在 Bot 的原生会话创建中传入工作区和 agent。选中 Pi 的分支构造 `--mode rpc` 的 argv，解析现有会话文件、cwd，并通过 `get_state` 接入实际会话。Huhu 复用这些有直接需求的行为，源码只实现 Pi 一条运行路径。[Orca 会话创建](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/bots/bot-chat-session.ts#L224-L281) · [Pi 启动参数](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/pi/rpc/launch/rpc-launch.ts#L176-L201) · [恢复核对](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/pi/rpc/launch/rpc-launch-resolution.ts#L162-L200) · [握手](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/pi/rpc/rpc-session-startup.ts#L43-L94) · [Pi 首次落盘时机](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/src/core/session-manager.ts#L1188-L1215)

## 2. 技术栈与代码职责

基线是 [Huhu `2d3425a`](https://github.com/NAMEWTA/huhu/commit/2d3425aa11e24e2bcfdbbe7761e40b552dbae806) 和 [Pi `00ba0b0`](https://github.com/earendil-works/pi/commit/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88)。这些是历史架构取样。本次在 [18aa6be 的 Engine 装配](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/apps/engine/src/boot.ts) 与[插件作者指南](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/skills/huhu-dev/references/builtin-plugins.md) 复核了归属，开工后用已归档工作留下的真实 API 校准表中入口和版本。上线时记录实际宿主 Pi 和扩展版本，对所用协议能力做探测。

| 层 | 沿用什么 | 本次职责 |
| --- | --- | --- |
| 构建与运行 | pnpm 12 workspace、TypeScript 5.9、ESM、Node.js 24+ | Engine 使用 Node 的 `child_process`、streams、`fs`、`path`、`AbortSignal` 管理 Pi。Windows 桌面的 Electron 主程序或 Linux 服务都复用 Engine 服务端实现。 |
| 插件和契约 | `@huhu/kernel`、仓库内 Cordis 作用域、`@huhu/contracts`、Zod 4 | 以 `plugins/bots` 装配能力。跨边界 DTO、能力描述符和错误用 Zod；进程对象、文件句柄、原始环境变量留在 Engine。复用已有作用域清理与授权。 |
| Web/H5 | React 19、Vite 8、现有 Workbench、`@huhu/ui` 和已有 Engine 客户端 | 共用 Bot 详情、会话和扩展对话框。长报告与逐字流式输出支持窄屏。客户端只订阅状态和提交业务动作。 |
| 通信 | 工作台现有 Engine HTTP/WS 通道；Engine 与本地 Pi 通过 stdin/stdout JSONL | 使用现有鉴权与断线恢复入口。在浏览器与 JSONL 之间翻译成稳定的产品 DTO。stderr 单独诊断。 |
| 数据 | 用户材料 Markdown、应用配置和运行事实 JSON，Pi 原生会话 JSONL | 若规模需要再加可重建的查询索引。凭据归机器账号，原始会话归 Pi，业务受理归 Bots 或调用方已有的业务模块。 |
| 验证 | Vitest 3、Playwright、Windows 桌面包与 Linux 服务 | 分开验证协议解析、真实子进程、真实原生扩展与手机交互。只用样例流无法证明扩展实际可执行。 |

[工程依赖](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/package.json) · [Engine 依赖](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/apps/engine/package.json) · [共享工作台](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/workbench-app/package.json) · [仓库 scoped 服务](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/kernel/src/context.ts#L47-L75)

宿主注册按当期 manifest、插件协调器和工作台贡献系统办理。建议 `defaultEnabled: false`、`activation: vault-open`：获得当前 Vault 的启用选择后，服务先登记查询与恢复能力，只在已授权的执行请求到达后启动 Pi；插件 UI 由权威贡献列表投影。在途与排队工作在启停边界按第 6 节对账。原型与产品都区分插件的启用、Bot 资源的选择、进程的实际加载。

Web 路由沿归档后实际使用的共享模块路由表注册 Bot 与 session 的稳定引用；桌面、独立浏览器和 H5 用同一解析器处理刷新、返回和深链。已停用插件的旧链接进入工作台并显示停用原因，跨 Vault、未知 Bot 或会话绑定不匹配时按调用上下文返回相应结果。Web 工作台沿 Host 已有登录、续接和写权限返回路径，过期先冻结操作，重新认证后只回读快照；Engine 持有的运行继续按本轮事实推进。按已注册的能力提供访问，页面不直连 Pi，不为此开第二个端口。[Host 路由与身份规格](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/spec.md)

建议的新增文件和现有注册点如下。文件名可按工程惯例调整，应保持各自的数据所有权。

```text
packages/contracts/src/           Bot 配置、能力输入输出、运行状态和用户交互 DTO
plugins/bots/
  huhu-plugin.json                插件入口、能力与默认启停策略
  src/engine/
    index.ts                      组装插件，按 Vault 生命周期启动和清理
    profiles.ts                   Bot Home、人格与配置修订
    runtime/launch.ts             机器安装定位、启动参数、工作区与会话归属
    runtime/rpc.ts                stdio 读写、命令关联、事件与输入回复
    runtime/session.ts            单会话办理、挂起/恢复、取消和进程回收
    resources.ts                  按 Bot 选择扩展，解析实际资源与诊断
    runs.ts                       持久受理、绑定、恢复与可读取的快照
  src/ui/                         Bot、会话、能力详情、待回答问题与返回导航
apps/engine/src/boot.ts            现有 Engine 装配、Vault 写入权、活动租约
packages/workbench-app/src/       现有共享客户端入口与主从视图
```

## 3. 设计模式与取舍

| 模式 | 用在什么地方 | 需要守住的约束 |
| --- | --- | --- |
| 适配器（Adapter） | 单一 `PiRpcSession` 在字节流、Pi 原生事件与 Huhu 的 `BotRun`/用户问题之间映射 | 所有 Pi 特有的 ACK、dialog id、进程退出和 `agent_settled` 都保留语义。新 Pi 扩展通常只需要资源声明，不需要加一套运行时实现。 |
| 组合与插件注册 | 从 Bot 配置组合固定版本的人格、Skill、Pi 扩展、模型和已授权账号；扩展由 Pi 的注册 API 执行 | Huhu 保存资源选择和加载证据。Pi 负责发现明确传入的入口并执行扩展。按当前运行修订生成启动快照，正在执行时不热替换。 |
| 按键串行的会话协调 | 一份原生 JSONL 所属 Bot 和 session 只有一个活动写者。每次独立业务输入只绑定一个 run | 支持同一 session 顺序处理多项工作。不同 Bot 可按宿主能力并行。先持久化再运行，页面数量与运行数量无关。 |
| 状态机与读投影 | 业务运行、Pi 进程、扩展询问分别记录，组合成前端摘要 | 进程空闲、回复消息、问题待答、任务验收有不同依据。异步回件和掉线只能推进其实际对应的状态。 |
| 目录仓储与恢复日志 | Bot Home 保留用户资产。Engine 保存稳定业务键与操作绑定，Pi 原样持有 JSONL | 读取、备份和恢复知道每类数据的所有者。复用 Vault 文件写入互斥、既有操作回执和插件作用域，减少重复基础设施。 |

这些边界足以让未来的 Pi 工具、Skill、模板、命令以资源形式接入。首版不引入通用 Agent provider 工厂、备用执行器、嵌套终端或专属调度器。已有 Tasks、Automations、HomeCLI 可通过各自的正式所有者衔接产品工作；这些模块是否有任务、日程、终端，不影响 Bot 能建立原生 Pi 会话。

## 4. Bot Home、账号与原生会话的所有权

```text
<vault>/Bots/homes/<botId>/
  bot.json                       稳定 ID、显示名、配置修订、逻辑资源和账号引用
  workspace/                     本 Bot 固定 cwd
    AGENTS.md                    宿主管理的索引与入口
    SOUL.md                      首次播种、用户可编辑的人格正文
    .agents/skills/<name>/       单个 Skill 的目录
    desk/                        Bot 的工作资料和产物
  sessions/                      Pi 的原生 JSONL。文件名和内容由 Pi 管理
<vault>/.huhu/bots/
  bindings/<botId>.json           按 sessionId 分项保存原生文件相对引用、工作区、owner 与代次
  runs/<runId>.json               受理、版本、执行归属、证据及状态
  dialogs/<runId>/<id>.json       待答/已答/失效的 UI 投影
<机器的 Pi 配置位置>/             已选择的 Pi agentDir、模型/认证和 Pi 包安装
```

`botId` 使用宿主生成的稳定 ID。改名只变更显示属性；配置包含资源版本和逻辑账号引用，`auth.json` 和平台绝对路径留在原运行机器。每位 Bot 的 `sessions/` 与 `workspace/` 明确分离。机器可显式选用已有的 `~/.pi/agent` 或另外一个准备好的账号目录，操作应显示实际“运行机器、Pi 版本、账号来源、工作目录”；Bot 使用自己的资源白名单，多个 Bot 使用同一账号时仍有各自的会话与配置。认证、模型和扩展包升级应能按机器定位失败原因。

示意：Linux 服务可能以 `huhu` 用户工作，其 cwd 是 `/srv/vault/Bots/homes/b-42/workspace`，账号目录由服务账号的配置选定。Windows 的同一逻辑位置可能是 `D:\我的资料\Vault\Bots\homes\b-42\workspace`。解析和映射基于实际机器及 Vault 实例，带空格或中文的路径作为独立 argv 传递；Windows 支持能直接启动的 Pi 发行入口，或由受控 Node 可执行文件运行核对过的 Pi JS 入口。不要把 npm 的 `.cmd` 当作可以直接用 `shell:false` 执行的原生程序，也不要将未校验的用户路径拼入 shell 字符串。独立 Node 路径不能假定就是 Electron 的 `process.execPath`。Linux 服务使用该服务实际生效的环境，真实发行环境要能诊断 CLI 缺失、Node 版本不符、入口无权限、账号不可用，以及模型不可用。

新会话启动可用宿主预生成的合法 `--session-id` 便于崩溃关联，同时设置 `--session-dir`。已有会话只用已绑定的完整文件 `--session <absolute-path>`。Engine 在握手时记录 Pi 的 `sessionId`、`sessionFile` 并核验目录归属。恢复已落盘会话还须核对文件头 `type=session`、`id`、`cwd` 与真实路径；ID 匹配但目录不同、文件越出 Bot 目录或别的 Bot 持有该绑定，均停止恢复并展示修复入口。一份会话的树形 `parentId` 指向 Pi 对话条目，不能拿来推断 Bot 工作的委托关系。首次运行写入前文件可能不存在；仅在能证明该会话尚无已提交工作时按原身份初始化，已提交工作的历史缺失时提供核对入口。[Pi 的会话命令](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/cli.md#L86-L111) · [Pi JSONL 文件头与条目](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/session-format.md#L49-L83) · [Orca 人格与生成文件](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/bots/bot-home.ts#L155-L230)

建议把入口、cwd、agentDir、sessionDir、允许的完整文件路径及人格修订在一次启动前解析为不可变参数。启动参数的最小形状如下，数组展示各参数边界。首个元素为已解析的目标程序；各 `<...>` 由宿主填充。

```text
<pi-executable>  --mode rpc  --agent-dir <account>  --session-dir <bot-sessions>
                 --no-extensions  --extension <enabled-extension>
                 --no-skills  --skill <enabled-skill>
                 --no-prompt-templates  --no-themes  --no-context-files
                 --append-system-prompt <resolved-instructions>
                 --session <verified-existing-file>
```

首次创建改用 `--session-id <new-id>`；`--session-id` 与 `--session` 不同时传。生成的人格文件只包含已批准的宿主入口、SOUL 和当前需要的引用。明确选取的模板等资源可按需要追加相应路径。额外原生参数由结构化配置产生；不得允许额外参数重新指定 mode、session 或扩展范围。Pi 的项目 trust 是独立策略，在非交互式宿主上测试实际加载结果。Pi 扩展在宿主账号权限下执行，“按 Bot 加载”限定资源选择范围，并不提供操作系统沙箱。[原生资源与人格参数](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/cli.md#L194-L244)

## 5. RPC、运行状态和用户交互

### 5.1 传输与关联

普通子进程管道使用 `stdin/stdout/stderr`，`shell:false`。stdout 连续读取 UTF-8 字节，只按 LF `0x0A` 分帧，允许行末 CR；保留半帧和跨块 UTF-8，不把 U+2028/U+2029 切成新行。stdin 写入一条 JSON 对象和一个 LF，遵守写背压；同一连接的写入集中排队，每条命令有独立 `rpcCommandId`。持续排空 stderr 并保留有界诊断，stdout 只解析协议。配置单帧/缓存上限并用实际含图片和较大工具结果的样本校准；解析异常、超限、意外退出会让本代次不能继续确认业务结果。[Pi JSONL 契约](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc.md#L35-L89)

`clientRequestId` 解决用户重复提交；`runId` 识别这次办理；`rpcCommandId` 匹配一条命令的应答；`generation` 标识一次进程生命周期；`dialogId` 由 Pi 给出。异步 session 事件通常没有正在办理的命令 ID，因此同一会话只给一个独立业务 run 投放 prompt。内部 `steer` 仅用于正在办理的工作，新的独立工作先进入宿主持久待办列表，等上一轮确认收束再投放。Pi 的内部工具调用、模型重试和上下文压缩全部归本轮。[Pi 命令语义](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc-commands.md#L5-L128)

### 5.2 建议的状态机

| 事实 | 由什么推进 | 产品处理 |
| --- | --- | --- |
| `accepted → queued` | 业务输入和 run 已可靠写入，有其他活 run 或在等待可用资源 | 用户可看到稳定 runId 与排队原因。 |
| `queued → starting` | 写者取得会话、设备与本次代次的所有权 | 检查版本、读取权限、账号、cwd、资源，挂接事件再写 prompt。 |
| `starting → running` | Pi `prompt` 回复 `started`，或有匹配当代次的运行证据 | `queued` 只表明 Pi 接收排队，仍需观察；`handled` 表明扩展消费该输入，单列为“命令已处理”，按扩展显式结果结束，不能永久等待 `agent_settled`。 |
| `starting / running` 中出现待回答项 | 当前代次收到 dialog，请求可能早于 prompt ACK。问题各自持有 id 和状态 | “等待回答”是这一运行上的显示状态；记录原阶段。问题结束后按当时的真实事件恢复展示；不因用户回答就推断模型已经运行。 |
| `running → settled / failed / cancelled` | Pi 发出 `agent_settled`，并核验 aborted、消息错误、相关工具结果，或已明确终止 | 展示真实本轮结局。`agent_end` 单独出现时继续接收可能的重试/压缩。一次工具失败可能由模型修复，不能立即把整项工作判失败。 |
| 活动状态 `→ outcome_unknown` | 发送后断线、写入后缺确认、进程意外退出且证据不足 | 留存输入与证据，先对账原会话和业务产物，需要时由用户明确重试。 |

`agent_settled` 表示 Pi 在该轮没有更多自动工作。需要接入其他模块的任务验收时，正式完成由实际业务来源判定；仅聊天时显示本轮结果，不伪造验收。`get_state`、消息与历史文件有助于恢复已知事实；它们不能证明一次网络发布或外部命令“肯定没有执行”。

### 5.3 扩展提问、取消与读者重连

- `select/confirm/input/editor` 产生阻塞问题。Engine 发往 UI 的 DTO 含允许的选项或输入类型、Bot、run、代次、原对话 ID，以及版本支持的超时字段。回传时在 Engine 校验调用人权限、所选值、对话仍有效，采用一次性占用防止桌面和手机两次作答。
- Engine 给 Pi 写 `{type:"extension_ui_response", id:<Pi 原 id>, ...}`，此帧没有普通命令 ACK。写入后只先记录已发，后续运行事件确认进程继续；发送后立即断线则标注“已发、结果待核对”。可重放给浏览器的只是问题的读取投影。进程死亡后旧问题失效；恢复原生 JSONL 不会复活内存中的 Promise。换代后只有 Pi 重新发出的问题可回答。
- `notify/setStatus/setWidget/setTitle/set_editor_text` 按 Pi 文档做单向显示；无需回复。纯 TUI `custom()` 在 RPC 下返回 `undefined`，工作台给出已知的兼容说明。附带超时的请求依 Pi 侧语义收束，关闭手机页面不会自动替用户答复。若同一轮出现多个 dialog，应以 ID 集合跟踪，全部解决后才撤去“待输入”。
- 停止动作核验 run 和代次。在确实存在属于当前操作的 Pi 内部排队内容时，依据用户预期先 `clear_queue` 再 `abort`，同时保留宿主持久队列中其他未投放工作。单独 `abort` 可能让 Pi 随后继续其内部队列。等待运行收束或明确退出后释放互斥，允许另一个工作开始。退避、连接和截止时间属于运行协议控制；业务周期任务交给现有自动化模块。

[扩展 UI 请求分类](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc-extension-ui.md#L3-L29) · [按原始 id 回写](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc-extension-ui.md#L172-L195) · [取消与清队列](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc-commands.md#L94-L131)

## 6. 持久化、生命周期与故障处理

**写者与工作归属。** 只有持有当前物理 Vault 写者锁的 Engine 可调用 Pi 的写操作。在创建进程、登记输入、修改配置、回复 dialog 前主动核对 `readOnly` 和绑定的 Vault 实例。只读打开可能有可写临时 stateDir，不能用这个目录可写来判定 Vault 有办理权。`generation` 由宿主建立，一次启动只用一次；进程退出、停用插件、Vault 关闭后，所有旧回调在写入前验证它是否仍是当前代次。[Vault 写者与只读语义](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/vault/src/vault.ts#L96-L125)

**应用空闲退出。** Huhu 的非驻留 Engine 在无连接且长期无活动时可退出。活跃 Pi 工作需要持有现有长操作活动机制的受限引用，覆盖启动、模型运行、等待活进程扩展输入和终止对账；最后一次用户关闭页面不会影响这份工作。`retainLongOperation` 当前由 Engine 装配，新增 Bots 作用域接入，保证释放函数只执行一次。仅有休眠的 Bot 或未送出的排队项时不占活进程。显式关机时停止受理，记录在途事实，限时取消并回收自己创建的 Pi，最后释放 Vault；不能把文件恢复误当作重新连接已失去的旧 stdio。[现有长操作计数](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/apps/engine/src/boot.ts#L174-L192) · [空闲退出判定](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/apps/engine/src/run-engine.ts#L26-L39) · [停用插件后释放 Vault](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/apps/engine/src/boot.ts#L874-L900)

**写入与对账。** 创建 Bot 的幂等键由已授权主体、当前 Vault、创建操作和客户端请求 ID 定位；首次受理即分配并保存 botId，重复创建先回同一身份。提交工作另按 Vault、Bot 与客户端请求 ID 去重，保存已授权的目标 sessionId 和输入摘要；同键换会话也返回冲突。新建会话是独立操作，先返回稳定会话引用，再向它提交工作。同键同内容返回既有 run，不同内容返回冲突。先原子写受理记录，再持久写发送意图并发给 Pi；有序保存 ACK、代次和终态依据。不能仅依靠传输层短期去重，Huhu 普通幂等租约有 24 小时期限。与宿主可重复调用的写操作可复用持久操作回执；对不支持稳定幂等键的第三方工具，宿主只能识别“已知成功、已知未送出、结果未知”，不声称端到端恰好一次。[Vault 提交队列](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/vault/src/commit-queue.ts#L41-L57) · [普通幂等租约](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/kernel/src/idempotency.ts#L29-L41) · [持久操作回执](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/kernel/src/operation-receipts.ts#L59-L94)

| 中断点 | 恢复行为 |
| --- | --- |
| 创建 Home 分步失败 | 使用稳定 botId 对账目录和配置。补建宿主拥有的缺项，保留已存在的 SOUL、Skills 和 desk。 |
| 受理已持久化，还未形成发送意图 | 同键同内容恢复排队；下一次处理仍绑定同一 runId。 |
| 已写发送意图，缺少 Pi ACK | 先查已绑定会话中对应的工作证据、工具/业务回执；证据相同不得仅凭文本相等归因。无法证实时展示结果未知。 |
| 握手报告的 session、配置修订或 cwd 不符 | 阻止该进程继续投放工作，记录预期与实际的非敏感诊断，可修正配置后重开。 |
| 配置或扩展正在更新 | 已受理运行保留启动快照，原进程正常收束后重新加载。启动失败显示失败的包与版本；已完成工作不被重跑。 |
| 浏览器离线、进程仍在 | 打开现有 run 的快照。恢复授权后的订阅，按业务序列补读最终消息和待答项，过期游标改拉摘要/分页。 |
| Engine 重启或插件停用 | 准确终止或标记上次代次。清理仅限经身份确认属于自己且仍活着的子进程，不能根据 PID 数字猜测归属。查验原生历史，再决定续办或提示人工核对。 |

快照给每次公开的状态更新分配单调递增的版本，带入 run/代次；重复与旧代次事件可以安全丢弃。逐字流可在内存有界缓冲，丢失时回取完整消息和当前快照。长期会话用 Pi 原生历史读取与分页，避免因断线在 Vault 再复制整份聊天、双写每个 token。

## 7. 能力接口及用户可验证的结果

下表是业务契约建议，名称应随仓库能力描述符定稿。调用权限在 Engine 检查；Web/H5 的只读状态使用同一授权结果。凭据、运行机环境、所有 Bot 绝对文件路径不得出现在一般观察者的响应中。

| 动作 | 契约要点 | 用户可见结果 |
| --- | --- | --- |
| 读取、创建、配置 Bot | 使用 botId、`expectedRevision`、人格与逻辑资源引用 | 清楚显示身份、运行机器、所选账号引用、能力版本。并发编辑提示版本冲突。 |
| 提交一条工作输入 | 接收 botId、明确的 sessionId、输入体与 clientRequestId；owner 从授权上下文派生，核对所选会话的 Bot 与 Vault 归属 | 立即返回持久 runId 与排队/启动状态。两次独立但同文的输入都可办理。 |
| 读取 Bot 会话、查询 run | 摘要、终态证据、工具来源、等待原因、游标、当前代次 | 首屏优先回答“现在做什么、等谁、哪里能看结果”；可点开工具详情。长报告和历史按需读取。 |
| 回答或取消扩展提问 | runId、generation、dialogId、与类型匹配的答复值、幂等键 | Web 和手机共用问题。重复回答提示原结果，代次失效时指回当前工作。 |
| 停止当前办理 | 指定 run，校验状态与代次；保留后续待办的处置语义 | 区分“停止已请求”“已停止”“状态待核对”，显示上一次可确认的成果。 |
| 查看实际扩展 | 分列目标包、启用范围、实际资源和真实调用/诊断；按调用人权限显示 | 能区分包未安装、包未启用、加载失败、命令可用、工具已实际运行与扩展仅支持原生 TUI。 |

桌面和 Web 共用现有主从组件；手机从 Bot → 工作/会话 → 待回答项或结果逐层进入。返回时恢复列表和阅读位置，其他 Bot 的更新只增加提示。用户打开 Bot 列表、刷新页面、查看过去的结果都不应启动模型。活动状态在服务端持有；渲染层不读取磁盘或直接启动 Pi。[共享工作台注册](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/workbench-app/src/workbench.tsx#L191-L206) · [主从组件](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/ui/src/components/MasterDetailPane.tsx#L6-L35)

最终验收必须留下真实 Pi 版本及可执行来源、两位 Bot 的独立原生 session、真实扩展的一次执行结果、一个 Web/H5 可作答的 dialog、一次异常中断后的业务处置，以及 Linux 服务账号和 Windows 实际桌面发行环境的运行记录。验收材料注明已有证据和仍待覆盖的场景。
