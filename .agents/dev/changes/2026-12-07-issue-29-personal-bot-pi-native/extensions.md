# #29 Personal Bot · Orca 架构复刻与可插拔 Harness

## Pi 适配器的原生资源与验收手册

此文件规定首个生产适配器内部如何接入原生 Pi 包、Skill、工具和扩展交互。Personal 的 Bot、协作、任务与收件箱使用 [Harness 宿主契约](harness.md)。首版执行机器通过 `pi --mode rpc` 使用已有 Pi。将来接入自研 SDK 时，实现同一宿主契约并声明它实际支持的资源种类。本文所列 CLI 参数、Pi 账号目录、ExtensionAPI、工具 exposure 和 JSONL 均属于 Pi 实现细节。

核对基线为 Orca `945b86f` 与 Pi `3a29887`（包版本 1.8.0）。用户资料归属 Bot，执行机器持有安装与账号；插件按 Vault 启停。停用时回收活动运行并保留用户材料、历史与机器安装。产品行为及资源所有权见 [规格](spec.md)、[架构](design.md)和[计划](plan.md)。[Pi 包与可执行入口][pi-package] · [Orca 的 Pi 实际启动参数][orca-argv]

## 1. 从用户选择到真正生效

| 用户能核对的状态 | 谁提供事实 | 判定与失败处理 |
| --- | --- | --- |
| 这台机器装了包的哪个版本 | 执行机器的 Pi 包管理结果及可读的已解析入口 | 记录来源、精确版本/提交和解析结果；本地路径记录文件摘要。安装失败保留错误，启动握手成功不足以判定包可用。 |
| 给哪位 Bot 启用了哪些资源 | Bot 配置所选的包版本和资源 | 选择可精确到扩展、Skill 或模板。配置页和实际启动共用解析结果；运行中编辑后显示“下轮生效”。 |
| 这次会话加载了什么 | 当前 Pi 进程、会话代次及入口报告 | `get_commands` 可列扩展命令、Skill、模板。对于模型工具，可通过受信原生诊断扩展读取 `pi.getAllTools()` 和 `pi.getActiveTools()`。保存工具名、来源、exposure、激活状态和观测时间。动态注册发生后刷新。缺少探测或探测失败时，显示“待验证”。 |
| 某项工作实际用了什么 | 当前运行的事件及产物 | 工具调用记录 `toolCallId`、名称、必要的参数摘要、终态和结果引用；同名入口还需核对来源。终态须读取 `isError` 和具体结果。Bot 对话按本轮可核对的结果呈现。请求/响应、任务与收件箱引用宿主结果及产物，由对应业务模块判断该项工作是否完成。 |

一个包可包含多种资源。Pi 可在启动时跳过安装失败的包并继续工作。配置中的包名、`get_state` 应答、模型自述，分别只能证明各自的事实。Huhu 的能力页用这四步说明失败位置，用户可以直接判断是否需要到执行机安装、为这位 Bot 启用，或处理该次工具错误。[Pi 包安装行为][packages] · [RPC 可发现的命令][get-commands] · [工具元数据][inventory] · [工具事件][tool-events]

## 2. 模块间的契约

Bot 声明对当前 Harness 的资源选择。Pi 适配器读取选择并生成不可变的启动清单，Pi 加载扩展、校验工具参数并运行扩展生命周期。Engine 接收统一能力、交互与执行凭据。新增常规的 Pi 资源沿这条通路工作。

| 职责 | 输入 → 输出 | 约束 |
| --- | --- | --- |
| 资源解析 | 执行机器、Bot 配置版本、精确包版本、所选入口 → 本次有效资源清单 | 使用实际安装记录、包清单和规范化实路径。返回每个资源的来源、类型和错误。相同实路径去重。 |
| 原生启动 | 有效清单、cwd、agentDir、sessionDir、恢复绑定 → 可执行入口与参数数组 | 参数作为独立 argv 传给进程。资源选择、路径校验与启动使用同一份清单，避免 UI 勾选与运行脱节。 |
| 会话观察 | Pi 协议记录及当前 session/generation → 能力快照、待答问题、工具凭据 | 串行关联单个活动业务 run；保留原始请求和工具 ID。扩展注册、启用、调用分别取证。 |
| 扩展自身 | Pi 提供的 `ExtensionAPI` 与官方事件 → 工具、命令、Skill、对话框等 | 第三方按 Pi 原有格式交付。标准 Pi 工具或命令接入成功时，无需修改 Huhu 核心。 |
| 产品呈现 | 以上事实、授权和当前客户端可呈现的交互 → 状态、动作、证据 | 能力以参数和结果契约验证。H5 缺少完整 TUI 时展示具体限制，仍允许查看此前结果。 |

Pi 专属的资源配置可保存 `packageRef`、`selectedResources` 和 `configRevision`。宿主执行凭据带 `harnessId`、`hostId`、`sessionId` 和 `generation`；Pi 私有诊断记录实际 `piVersion` 与 `resourceRevision`。这些是 Huhu 拟议字段。Pi 的工具名、对话框 ID、包清单和事件类型继续用上游原名。工作目录中用户的人格和 Skills 与机器上的认证配置分别维护。[Orca 选择工作目录和资源][orca-resolve] · [Pi 的第三方包格式][package-selection]

## 3. 安装、逐 Bot 选择及升级

1. **定位执行机器上的 Pi。** 记录实际可执行入口、版本和工作账号。显式设置 Bot 工作区、会话目录、获准的 Pi 账号配置目录。新会话指定 `--session-dir`，恢复指定确切 `--session`。配置目录还承载模型与认证，Bot 配置只引用账号。服务重启、Windows 桌面启动器与 Linux 后台服务必须各验证一次。[Pi 目录与恢复参数][cli-session]
2. **复用原生包管理。** 在宿主选定的安装配置目录执行 `pi --agent-dir <安装配置目录> install <source>`。npm 钉确切版本，git 钉完整 commit；本地包按实际路径与内容摘要识别。本机可将一个已解析且版本稳定的安装供多位 Bot 使用。安装目录中有包不自动让所有 Bot 加载。包更新先解析到新的版本位置；旧版本仍被活动会话使用时保留原内容，待会话结束后回收。[Pi 安装与固定版本][packages] · [局部选择与包身份][package-selection]
3. **每位 Bot 单独确定入口。** 读取包公开的 `package.json.pi` 声明或 Pi 约定目录。包的 `extensions`、`skills`、`prompts`、`themes` 四类资源分别处理；Pi 原生 settings 的资源选择中，遗漏某一类表示采用包允许的全部，`[]` 表示该类全部关闭。需要只启用一个工具所在扩展时，传已解析的具体扩展入口；同一入口注册的多个工具再按该入口的能力规则呈现。一个完整包目录传给 `-e` 还可能携带其他资源，须与用户选择一致。[Pi 包定义与筛选][package-selection] · [Pi 实际资源解析顺序][resource-loader]
4. **构造明确的有效启动清单。** 独立 Bot 的严格选择可使用 `--no-extensions` 加选定的 `-e <入口>`，`--no-skills` 加 `--skill <路径>`，`--no-prompt-templates` 加 `--prompt-template <路径>` 等。各项开关独立；`--no-extensions` 也关闭 Pi 内建扩展，若用户选择的功能依赖某个内建扩展，基线 CLI 支持用 `-ne -e builtin:mcp` 只显式启用内建 MCP。选择其他内建资源时按安装版本核对，并验证本轮实际可用；无法在指定配置下提供时显示依赖未满足。需要控制继承人格时，加 `--no-context-files`，将获准人格和宿主入口组合成一份 `--append-system-prompt`。保留工具和资源所需的工作区信任设置，测试时使用没有额外配置的专有 agentDir。RPC 不会弹出 Pi 内建的项目信任窗口，`AGENTS.md` 的祖先发现也有独立开关。[CLI 的资源开关][cli-resources] · [项目配置与非交互信任][trust]
5. **验证与回退。** 创建新会话或空闲时重启相同 Bot 的精确原生会话，记录实际资源与一次调用。配置或包升级生成新修订，已启动任务沿用固定版本。新修订失败时标记具体包、入口和原因，允许用户恢复上一已验证配置。同一包有多个版本且无法提供稳定的版本位置时，等仍在用该包的会话结束后再更新。不得用其他 Bot 的用户全局目录重复安装后冒充隔离。

例如，第三方真实样本可选 `git:github.com/nicobailon/pi-web-access@4427fb2044adcd176ced091dc82ff787f3b039ff`。先核实该版本的 `web_search` 入口、服务配置和网络条件，再安排带模型的集成验证。该样本是验收候选，不能在没有调用记录时标注兼容通过。[候选包与用法][sample]

扩展代码与运行中的 Pi 享有相同账号的进程权限。按 Bot 选择入口能控制正常加载的代码和内容；工作区共享范围、Huhu 写操作授权在 Engine 校验，强隔离部署需由执行环境提供。运行资料中仅保存可公开的配置引用与必要回执。[Pi 扩展与执行权限][trust]

如需复刻 Orca 的 Bot 专属外部工具，可以从 [Orca 的 Pi 工具桥][orca-tools] 核对按会话传入服务器配置、经扩展注册、重载后恢复的方式。Huhu 在宿主校验 Bot 资源授权，再由 Pi 适配器映射成外部工具能力；宿主模块内部调用仍沿已登记的服务契约。验证只有获授权 Bot 的会话可见该工具，并核对启动后全局配置文件的内容。

## 4. 按能力接入 Pi 原生扩展

| 扩展能力 | Huhu 入口 | 可核实凭据 |
| --- | --- | --- |
| 模型工具 `pi.registerTool` | 将扩展加入该 Bot 启动清单；工具使用自身 TypeBox 参数 schema。由模型发起工具调用。 | `tool_execution_end` 的名称、`toolCallId`、`isError`、返回值或约定产物。并行结果按 ID 归集。动态注册后重新观察能力快照。 |
| 斜杠命令 `pi.registerCommand` | 从 `get_commands` 选类型为 extension 的实际命令，并经 RPC `prompt` 发送 `/<name> ...`。 | 能返回 `handled`。业务结果须读扩展实际报告或产物。某些命令会在返回应答之前要求人工输入。 |
| Skill、提示模板 | 加入明确路径，经 Pi 发现、列出并按该入口的原生行为运行。 | 以 `get_commands` 中的名称、类型和来源核对。Skill 被发现与某个模型工具执行成功分别展示。 |
| 事件钩子、后台扩展 | 由 Pi 的扩展工厂注册钩子；新会话、恢复及 reload 均按生命周期绑定。 | 按该扩展契约验可观察的作用或结果。开发自有扩展时，初始化可复入，`session_shutdown` 释放已有监听与会话资源。 |
| UI 交互或纯 TUI 主题 | 选择、确认、输入与多行编辑见下节。主题属于 Pi 终端体验，Web/H5 沿用工作台主题。 | 对依赖任意 TUI 组件的功能给出“需要终端界面”，不得将 `ctx.hasUI === true` 当作全部 UI 能力可用。 |

标准 RPC 提供原生命令发现，未提供“按任意名称执行任意扩展工具”的 RPC 命令。普通扩展回调和命令处理器不能直接调用 `ctx.executeTool`；该 API 属于 Pi 工具的 `execute` 上下文。将来确需让一个原生工具调用另一个时，通过当前 `ctx.tools` 可达集、目标参数 schema 与授权，检查返回的 `isError`。原生 exposure 中，`direct` 需激活才可嵌套调用，`model-only` 只可由模型调用，`codemode` / `deferred` 依上游规则可被其他工具调用，`hidden` 不可达。嵌套事件带 `parentToolCallId`；完整的嵌套工具结果不会自动成为独立的原生对话条目，需要结果留档时由父工具回交。[上游上下文类型][tool-context] · [工具可见性和嵌套调用][nested] · [RPC 命令范围][get-commands]

## 5. Web/H5 对话与异步事件

- `select`、`input`、`editor` 使用 `extension_ui_response` 加原始 `id` 和 `value`，`confirm` 加 `confirmed`。取消为 `cancelled: true`。该帧没有普通命令 ACK。客户端可见的待答键至少含执行机器、Bot、原生会话、进程代次与原请求 ID。用户在两个页面同时回答时，Engine 原子地认领一次并记录已送出或结果待核对。
- `notify`、`setStatus`、`setTitle`、`set_editor_text`、文本型 `setWidget` 都是无需回包的通知。UI 更新只作用于对应 Bot/会话。编辑建议可由用户采用，避免覆盖用户正在输入的草稿。组件工厂、`ctx.ui.custom()` 和终端输入钩子遵循上游 RPC 的降级行为。
- 浏览器离线后，Engine 仍继续读写 Pi 管道。有上游超时的请求采用该超时；对没有超时的请求，仍可由有权限的用户显式取消。重开页面后可认领同一进程仍有效的请求；原进程已退出则标失效。业务上仍需决定时，由新一轮产生新的问题，不能将旧的“同意”发给新进程。
- 每个协议对象以 LF 结束，以字节或流式 UTF-8 解码跨块读取。只在 LF 切分，可剥去其前的 CR。保持并发读 stdout、stderr，写 stdin 时处理背压。stdout 用于协议，stderr 用于诊断。必须在发命令前订阅事件；不要等 `prompt` ACK 才开始接收扩展提问，否则可能与正在等待答案的扩展相互等待。
- `prompt` 受理、`agent_end`、`agent_settled` 及业务结果分别记录。命令被扩展消费并回 `handled` 后可以没有模型运行。取消单个对话框与中止当前模型运行分别处理；需要停止 Pi 排队消息时，核对队列归属后采用 `clear_queue` 与 `abort`。独立业务任务保存在宿主自己的持久待办中。

协议示例中两个对象分别是 Pi 的提问与宿主的回答。生产代码须在上下文匹配后发送第二行。

```jsonl
{"type":"extension_ui_request","id":"dlg-17","method":"confirm","title":"复核","message":"是否采纳本轮结论？"}
{"type":"extension_ui_response","id":"dlg-17","confirmed":true}
```

[扩展 UI 子协议][rpc-ui] · [对话回复处理代码][rpc-ui-code] · [启动命令、事件和 LF 帧][rpc-wire] · [先执行命令、后回 handled 的实现][handled] · [停止与清除队列][rpc-queue]

## 6. 可复现的原生扩展样本

以下 TypeScript 是供实现阶段保存为 `proof.ts` 的本地验收样本，运行在 Pi 扩展进程内。初始化标记只可指向测试用临时文件。它能区分“根本没有加载”“已注册命令”“能回答扩展问题”“模型真正调用了工具”。类型导入供扩展作者使用，示例不向 Huhu Engine 注入模型执行依赖。[上游扩展示例与 TypeBox][quick-start]

```ts
import { appendFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

export default function registerProof(pi: ExtensionAPI) {
  const marker = process.env.HUHU_PI_TEST_MARKER;
  if (marker) {
    appendFileSync(marker, "loaded\n", "utf8");
  }

  pi.registerTool({
    name: "huhu_proof_value",
    label: "生成验收回执",
    description: "为一次指定的验收挑战生成唯一回执。",
    parameters: Type.Object({ challenge: Type.String({ minLength: 1 }) }),
    async execute(_id, { challenge }) {
      const receipt = randomUUID();
      return {
        content: [{ type: "text", text: receipt }],
        details: { challenge, receipt },
      };
    },
  });

  pi.registerCommand("huhu-proof-dialog", {
    description: "验证本次会话的确认与能力查询",
    async handler(_args, ctx) {
      const accepted = await ctx.ui.confirm("验收", "是否记录这次测试？");
      pi.appendEntry("huhu.proof.dialog", {
        accepted,
        activeTools: pi.getActiveTools(),
        proofRegistered: pi.getAllTools().some(tool => tool.name === "huhu_proof_value"),
      });
    },
  });
}
```

| 验证层 | 操作 | 通过标准 |
| --- | --- | --- |
| 原生进程、无模型工具调用 | 准备两个独立工作区、两个不同的临时 marker 路径和已配置的 Pi；仅给 A 的启动清单加 `-e <proof.ts>`。双方使用同一份文件，按实际运行配置禁自动发现。启动、读 `get_state` / `get_commands`。 | B 的 marker 不存在且无测试命令。A 的 marker 有初始化记录且发现命令。重新建立会话用于验证每次加载的归属；无需断言跨重启只初始化一次。 |
| 对话框、无需模型作答 | A 发送 `/huhu-proof-dialog`，读取 `extension_ui_request`；在另一获授权的 H5 页面确认。另跑拒绝、取消、关页、进程重启、重复答案。 | 验证原始 id 与 generation；活会话出现 `entry_appended`，对应条目的 `accepted` 和工具可见性正确，命令应答 `handled`。不等待一个不存在的模型回合。失效对话不跨进程投递。 |
| 带实际模型 | A 的独立任务给出随机 challenge 并指名调用 `huhu_proof_value`；另一位 Bot 执行自己的独立工作。 | A 的工具结束记录 `isError: false`，返回的 challenge 与本次一致，receipt 与工具实际输出匹配；引用对应工具 ID 和工作结果。只复述工具名称或输出一段类似 UUID 的文本均不满足。 |
| 后续选择第三方包时 | 固定一个已声明支持所需能力的包版本；在其服务配置就绪后，从 A 完成一次请求和一次可重现的失败。 | 记录 Pi、包、平台、实际工具、摘要、产物或失败原因。包缺失、超时、未配置服务、仅 TUI 各有独立结论，B 不初始化该包。 |
| 恢复与升级 | A 正在办事时调整扩展配置；关页面重开；下一轮启用新配置；与原会话 JSONL 对账。测试 Windows 执行机与 Linux 服务账号。 | 运行中修订保持稳定；新修订可见；重启未重做已完成工具副作用。测试样本、真实 Pi、真实模型/服务和人工界面的覆盖程度分开记录。 |

新增一个扩展时，先说明它提供的原生资源、适用的 Pi 版本、所需外部服务、交互能力和可观察结果。已覆盖的能力类型只需配置加一条真实样例；发现新的交互契约时，在以上能力表中增加其映射与失败行为，并用该包验证。上游代码移植登记固定提交、目标路径和改动原因。

[pi-package]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/package.json#L1-L17
[orca-argv]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc/launch/rpc-launch.ts#L176-L201
[orca-resolve]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc/launch/rpc-launch-resolution.ts#L194-L225
[packages]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/packages.md#L7-L44
[package-selection]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/packages.md#L118-L151
[get-commands]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/rpc-commands.md#L788-L834
[inventory]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/extensions.md#L1925-L1953
[tool-events]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/json.md#L101-L127
[cli-session]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/cli.md#L89-L110
[cli-resources]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/cli.md#L194-L221
[resource-loader]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/src/core/resource-loader.ts#L612-L661
[trust]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/security.md#L25-L90
[sample]: https://github.com/nicobailon/pi-web-access/blob/4427fb2044adcd176ced091dc82ff787f3b039ff/README.md
[tool-context]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/extensions.md#L1161-L1177
[nested]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/extensions.md#L2775-L2813
[rpc-wire]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/rpc.md#L24-L89
[rpc-ui]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/rpc-extension-ui.md#L3-L29
[rpc-ui-code]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/src/modes/rpc/rpc-mode.ts#L775-L788
[handled]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/src/core/agent-session.ts#L2205-L2216
[rpc-queue]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/rpc-commands.md#L92-L134
[quick-start]: https://github.com/earendil-works/pi/blob/3a298874ead360c085477277b7d694bff0ecc1e4/packages/coding-agent/docs/extensions.md#L68-L115

[orca-tools]: https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/bots/bot-tools-pi.ts#L1-L35
