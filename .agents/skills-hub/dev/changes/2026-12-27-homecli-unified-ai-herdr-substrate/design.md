# 架构设计：HomeCLI 统一 Herdr 底座与跨插件 AI 执行接口（C1）

[总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

本轮仅规划。页面与状态定位以走查记录为准，未确认的界面不进入实施。

## P5 直接调用与版面

直接移植 herdr-app 和 Orca 的 UX 逻辑，采用 HUHU 字体、字号、像素尺寸和间距。入口、回焦、关闭及各项宿主值按[复刻台账](core-workbench.md#宿主尺寸与对照)核对。

[前端复用台账与动作对照](core-workbench.md)记录 HUHU、herdr-app 和 Orca 的对应源文件与取舍。机器、检出与会话代际确定目标。单击会话行时先查所属标签，有则聚焦，没有则在所属检出新建一个标签并旁观同一进程。关闭后点原行仍能直接打开。只有明确启动程序才创建进程。终端占满窗格，标题和输入权留在边缘，不再提供输出转会话、消息编辑器、内联审批和临时预览。

按检出保留标签顺序、当前标签、窗格树、焦点和工具开合。草稿与输入权归原终端代际。空分栏只表示布局位置。旁观只改变本地显示，缩放不向远端写尺寸。切库、撤权、失联和更换代际使旧控制失效。沿用 HUHU 终端桥的输入和帧处理，底层输送方式按下节收敛。P5 以本地 xterm.js 测试终端交互，示例数据不构成提供方解析协议。

## 统一调用路径

**目标是让 HomeCLI 的所有实际调用都先经 herdr-core 统一适配，再交给官方 `hc` 执行。** 工作台、Agent Gateway、业务插件共用同一套目标寻址、授权、订阅、输入租约与回执处理。下图是拟定的调用顺序。

```text
工作台操作 → HomeCLI 宿主接口 ┐
插件或网关 → homecli.herdr   ├→ HomeCLI 引擎 → @huhu/herdr-client（herdr-core 统一适配）
插件 AI   → homecli.ai      ┘                       ↓
                              宿主官方 hc → 所选 herdr-core 服务 → 目标机 CLI
```

### 从 Alma 复制职责划分

| 固定源码 | 移植位置与边界 |
| --- | --- |
| [Core 客户端](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/electron/herdr/core-client.ts#L166) | 把 `call`、`subscribe`、`observe`、`type`、`hold` 的请求、帧、取消与断开责任收到现有 `packages/herdr-client`。UI 不拼命令行、不接套接字、不持有 PTY |
| [快照](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/electron/herdr/core-snapshot.ts)、[状态](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/electron/herdr/core-status.ts) | 在 HomeCLI 引擎合并全量基线和后续事件。侧栏、标签、终端及授权查询共用投影。原生状态、程序历史与“需处理”信号分开留证，未知就显示未知 |
| [多机寻址](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/electron/herdr/core-machine.ts)、[提交核对](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/electron/herdr/submit.ts#L170) | 用库、机器、工作区、终端地址、代际限定对象。对照提交前后证据。结果不确定时以原意图对账，保持待核对，禁止切通道再发一次 |

### 传输边界

[HUHU 当前服务管理](../../../../../packages/herdr-client/src/herdr-core.ts)使用官方 `hc` 管理服务。[当前客户端](../../../../../packages/herdr-client/src/client.ts)和 Alma 的 `HerdrCoreClient` 都有直接用 `net.createConnection` 连接 Core 的路径。**本 Change 的目标与这项现状有一处明确差异**。借用 Alma 的职责划分，把 HUHU 的请求与流也交给 `hc`。正式实施时在原客户端内替换直连传输，删除旧路径和对应测试假设。不保留探测 socket 或回落到另一套执行器的分支。

- 宿主定位已安装的官方 `hc`。版本、帮助、协议发现和服务管理由同一适配层调用。按已核实的会话选择 `hc connect`，有指定会话时传 `--session`。同时校验 `hello` 的服务身份、协议版本与 `rpc.discover` 能力。Core 会话与目标机是两个维度，不能把机器名当作会话名。
- `hc connect` 以 stdin/stdout 承载协议字节。沿用现有握手、请求关联、事件流、帧解码和流控，stderr 单独收集脱敏诊断。参数按数组传入。控制、订阅和终端流按各自实际生命周期释放，关闭一个标签不停止共享服务或其他窗格订阅。窗口失去输入权立即停写。目标机上的业务程序由 Core 创建。
- 缺少 `hc`、版本或能力不符、握手失败时，显示机器、失败阶段和重试入口。禁用受影响动作。连接断开先恢复订阅并核实同代地址。输入和启动结果不明时按原意图回读，不能从 UI、业务插件或 AI 快速档另起 CLI、PTY、SSH、直连 Core 或 LLM HTTP 请求。
- `hc connect --help` 只证明提供标准流入口。实施前先在测试会话验证两端握手、二进制 attach、分帧、背压、退出码、重连与宿主回收。能力不足时记录具体缺口，协议未验证前不宣称真实链路已打通。

### 动作到 Core 的映射

表中的子命令用于核对 CLI 语义。同一意图只执行一次。应用通过 `hc connect` 调用对应协议方法，不再并行补跑一遍同义子命令。

| 输入 | 经 hc 的调用与输出 | 权限和副作用 |
| --- | --- | --- |
| 工作区会话、状态与历史 | `events.subscribe` 取基线和增量，`terminal.list`、`terminal.get`、`terminal.read` 查记录。可对照 `hc events`、`hc ls --all`、`hc get` 与 `hc read` | 按库和主体过滤。滚动、改名、切标签和回焦只改布局。没有实际连接变化时不发请求 |
| 选中终端或显式启动 | 旁观用 `terminal.attach(observe:true)`，启动用 `terminal.run`。对应 `hc attach --observe`、`hc run --bg` | 复用现有地址。新建先验证目标、模板与目录，生成一个意图。仅选择空位不创建进程 |
| 人工接管、受控派发与等待 | 人工按键和尺寸走可写 attach 帧。自动投递、显式按键、等待分别用 `terminal.send`、`terminal.keys`、`terminal.wait`，对应 `hc send`、`hc keys`、`hc wait` | 核对当前写权、目标与问题。旁观不写入。原生输入无需逐键启动新进程，不把 Enter 再翻译成第二次 send |
| 关闭、归还、中断或结束 | 关闭仅解绑相应观察流和写入租约，保留尺寸按票据 02 管理。中断和结束分别用 `terminal.interrupt`、`terminal.kill`，对应 `hc interrupt`、`hc kill` | × 无确认。只在明确结束时核对后代、确认影响并用 `terminal.get` 回读。未知时保留证据。关闭绝不隐含 `kill` 或 `rm` |
| 受控 AI 与多机任务 | `fast / utility / primary`、定时提示和交互会话共用上述启动与投递。机器命令和目标文件操作对应 `machine.exec`、`file.read`、`file.write`、`file.edit`，对照 `hc exec`、`hc file` | 受控驱动和普通终端权限分别核对。引擎限制工作区、路径与操作。插件只接收有权查看的结果、状态和回执，不能传任意 hc 参数 |

## 本机协议核对

2026-12-29 在 Windows 读取 `hc --skill`、`hc --version`、`hc schema --json` 和 `connect / run / wait / send / events / attach --help`。本机 CLI 为 **0.1.23**。这是手册与 OpenRPC 契约，未启动测试终端。其他目标据 `hello`、`rpc.discover` 和 CLI 探测判断能力。

| 初稿问题 | 协议证据和设计选择 |
| --- | --- |
| 如何恢复现场 | `events.subscribe` 返回 `{seq, terminals}`。沿用 `subscribeEvents` 在应用首帧期间暂存新事件。全量订阅缺口、`missed` 或重连后重新订阅，对齐快照丢弃旧代和旧序号。过滤订阅的序号可跳跃。`--children-of` 不承诺传递闭包。已结束记录按需查 `terminal.list(all:true)`，与原生历史分开 |
| 能还原哪些边 | `Terminal.parent` 在启动时确定，可指定或省略。`--label mode=team --label role=reviewer` 每键单传，标签可变。`HC_TERMINAL_ID` 是本端自身地址。事件中没有通用 send、wait 或完整提示词记录。不从标题、cwd、时间接近或 label 推断协作权限 |
| 状态怎么解释 | `Terminal.state` 是 `live / finished`。可空根记录的 `status.state` 才有五种 Agent 状态。`kind` 可为 `permission / question / auth` 或缺省。`title / msg / progress` 仅在上报时使用。`records` 是附加上报，不能据此造子进程。`turn` 在离开 working 时增加，退出后可无 status。单列 `reason / exit_code`，`spawn_pending` 待核对 |
| 如何首次派发 | `hc --skill` 打印操作指南，没有 `hc run --skill` 自动注入。`templates.list` 取目标机模板，同名可能优先于程序，`--` 只隔参数。模板 `first_message.sent=false` 表示首信未送。直接给程序的参数没有这个证明。文件派发先取得空闲终端地址，不在 `run` 重复携带正式任务 |
| 如何等待和补发 | `hc wait` 一次等一个终端或通过 `--children all/any` 等子集。消息、超时或离开 working 都可能返回。按原因重读，不能把 `hc wait t2 t3` 或一次返回写成全部通过。`send --if` 支持 idle 或 working，blocked 拒送，不依赖某个固定退出码。`keys` 不等用户草稿 |
| 退出和保活 | 子终端通常随父程序结束，检查 `die_with_parent`。`--outlive-parent` 仅在明确要求下使用。`keep` 用于失联恢复，正常退出与 kill 不能依此续跑。保留布局安放后的 `retainPlacedTerminal` 回读，不给所有临时 worker 批量开 keep 或自动清记录 |
| 旁观会改变窗口吗 | `terminal.attach(observe:true)` 对应 `hc attach --observe`，不键入、不 resize。沿用帧桥，断线重核进程和租约。切到控制才申请可写连接。看板只读元数据，不为每个节点保持 attach |

## 影响与复用

重核至 `c3ccbadd1`。保留[现有工程约束](../../notes/context/agent-launch.md)及[投递、回执与来源反例](../../notes/errors/agent-orchestration-pitfalls.md)。下列 engine、ui、shared 路径相对 `plugins/homecli/src/`。

| 入口与输入 | 现有实现与差距 | 保留的输出、权限和副作用 |
| --- | --- | --- |
| 多目录、检出及外部进程 | `engine/{spaces,project-worktrees,external-session-ownership,workbench-agents}.ts` 已有 live、agents、assignSpace 和 saveDiscovered | 沿用已验证启动绑定、显式归入、同机 Git 项目和最深目录匹配。临时 cd 不迁移归属。保留受控父级定位限制。排除异库进程。外部发现和保存仍限桌面 |
| 树、列表与未读 | `shared/workbench-agents.ts`、`ui/{HomecliNavigationContent,WorkbenchAgentTree,SessionBrowser}.tsx` 已有父子、优先级、触控和未读。`needsAction` 合并 action 与 done | 拆出阻塞发生与已读时间。读完不清未答问题。保留未读完成与聚合筛选。树的保护深度不定义可派遣层数 |
| 订阅和拓扑 | `packages/herdr-client/src/client.ts`、`engine/{waiting,workspace-layout,launch-binding}.ts` 已有订阅、代际和 `scopedParent`。`index.ts` 中 `onBlocked` 先固定 `pinWaitingOwner`，再核对绑定并调用 `setWaitingTaskRun` | 先过滤库与对象。外部进程只显示获权态。使用同一次 waiting 发生标识，不能因重连再建问题。按机器补全地址，核对父子时间与代际，缺失或成环时保留孤立节点，禁止跨机猜父 |
| 新建与模板 | `shared/catalog.ts` 和 `engine/{launch,workbench-templates}.ts` 已有 claude、codex、pi、agy、Shell 和目标机模板 | 保留 `resolveAgentLaunch`、探测、预览和官方模板。OpenCode 等可按现有发现能力显示，不能承诺原生 OSC、问答或受控执行 |
| 看板和会话 | `ui/{WorkspaceCanvas,WorkspaceInspectorFrame,WorkspaceGraphInspection}.tsx`。最后一个服务 Git 提交历史。`plugins/tasks/src/ui/{graph-layout,graph-scene}.ts` 已有 ELK Worker 和关系遍历 | 复用现有布局思路与依赖，按需加载，禁止跨插件导入 Tasks 领域代码。Git 图、任务图、Agent 图各自选中。仅结构变更重排，失效布局请求不覆盖当前选择 |

对照 Orca [工作树分层与聚焦](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/sidebar/AttachedWorktreeCards.tsx)与 Alma [提醒标题](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/electron/herdr/alert-text.ts)、[提醒判定](https://github.com/yetone/alma/blob/df7b74cbd6466a785febf8e96d08c0a9d4b6b1a3/electron/herdr/phone-alert-gate.ts)。按 HUHU 的 Space、未读和导航规则[走查](walkthrough.md)。

## 输入与停止

| 操作对象 | 可选动作 | 冲突时的结果 |
| --- | --- | --- |
| 普通会话 | 先旁观。取得 `terminal-bridge.ts` 和 `input-ownership.ts` 的单写者租约后才可输入、调整尺寸、追加或中断 | 另一端在写、审核待恢复、草稿未完成或代际变化时保留旁观与草稿。重新申请，禁止抢占 |
| 外部进程、未绑定子终端 | 保留桌面原有 attach 和归入操作。仅可核实的已保存 Space 外部根进程能显式 `takeover` | 外部子终端不可借根的授权直接写。提供定位和获权原终端入口。不可见父节点不泄露标题、路径或子树数量 |
| 受控任务及提问 | 由 `dispatchId + 原问题标识 + operationRef` 走驱动答复，停止按同一运行和代际复用停止标识 | 禁止旁路原始按键、强制发送或转成可写 PTY。已回答、问题变化和撤权刷新原记录，未知先查 |
| 普通交互阻塞 | 选中终端，直接核对原文。接管后按 CLI 的提示操作 | `terminal.keys` 无问题 ID 比较条件。只传用户当下的实际输入，不解析输出构造审批控件，不自动确认或补发 |
| 停止与离开 | 退出详情释放观察和控制。`interrupt` 中断本轮，`kill` 结束获准进程，`rm` 移除已结束记录。标签和窗格直接关闭，影响确认只在显式结束时出现 | 核查后代和 `die_with_parent`。跨权限、影响不全或换代时停止操作。回读失败显示待核对 |

## 协作架构选择

只读 Core 能还原有依据的派生树，无法表明同一终端的多次返工和验收。独立编排服务与可写关系库需要在每次发单、CLI 自派和重启时同步两份决定，还会把四套工作方法固化在后端。

建议采用 **Core 加共享主题**。终端事实来自已有事件与快照，协作事实来自[文件协议](collaboration.md)。三列 TSV 适合单一 Lead 发布当前指针。完整任务、依赖和回执留在对应文件，避免多写者追加和额外事件库。代价是各方须能读到同一份文件，不能保证还原所有裸 CLI 的消息与等待。

工作区传已核实的 Space、主题 ID 和主体读取一次进度。外部 Harness 用 [C2 进度命令](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/spec.md#协作进度查询)取得同一投影的授权子集。禁止任意路径读文件。C2 离线指南说明怎样使用，HC 官方模板决定怎样运行，C1 模式正文决定本次怎样合作。启动时绑定模式 ID、版本或摘要、目标、预算与意图。把本次需共享的规则固定在主题或派发单，不能把操作者私有路径交给远端猜读。

## 问题

当前 Huhu 中与外部 AI/CLI 交互的逻辑出现双重分裂：一方面，`plugins/homecli` 直接承载了工作台终端界面、多机 Space 管理、4 套受控任务驱动和仅限 `automations` 的 `promptSessions`；另一方面，旧知识库（`plugins/notes`）又绕开 HomeCLI 自己维护了 `KnowledgeModel` 与 `packages/kernel/src/model-transport.ts`。同时，`plugins/homecli` 对 `herdr-core` (`hc`) 的封装停留在基础终端桥接与 OSC 7501 监听，面对重度多窗格使用（数十至数百个会话、大体积 JSONL 日志、TUI 粘贴吞回车、关闭面板后重置 200 列、休眠壳内存与 PTY 耗尽、旋转标题 CPU 风暴）缺少工业级抽象。

我们必须遵守的边界约束：
1. `homecli` 是 Huhu 唯一接触 `herdr-core` 与 AI CLI 进程的模块，其他插件严禁直连 `hc`、严禁各自解析 CLI 日志或自建 LLM 客户端。
2. 遵循 `dev-huhu-mode` 纯净接入原则：不为外部 Agent CLI 安装全局 Hook，不随包分发 `hc`，不与 `plugins/ssh` 耦合。
3. 零兼容直接替换现有内部接口（如 `homecli.promptSessions`、旧 `homecli.runs.*` 碎片契约），一步到位。

## 用法（调用者视角）

以下是调用语义示意，省略实际服务注册与解绑的生命周期。授权由服务端核实。

### 用法 1：业务插件执行一次性结构化 AI 提示词（如 `plugins/memory` 提取记忆 / 睡眠综合）

```ts
import type { HomecliAiService } from "@huhu/contracts";
import { z } from "zod";

const ExtractionOutputSchema = z.object({
  operations: z.array(z.object({
    op: z.enum(["add", "delete", "person", "noop"]),
    content: z.string(),
    durability: z.enum(["permanent", "temporary"]).optional(),
    personName: z.string().optional(),
  })),
});

// plugins/memory 内部只声明消费 homecli.ai，完全不感知底层 herdr-core 协议细节
// workingDirectory 固定指向本插件的 Vault 持久化目录 <vault>/.huhu/memory/
// targetOverride 取自「设置 → 长期记忆 → 默认 AI CLI」（未单独指定时自动继承 HomeCLI 全局默认 AI CLI）
async function extractTurn(ai: HomecliAiService) {
  const result = await ai.completeStructured({
    purpose: "memory.extract",
    operationRef: `mem-ext-${sessionId}-${cursorOffset}`, // 幂等键，支持对账不重复执行
    workingDirectory: memoryPersistDir, // 即 <vault>/.huhu/memory/
    targetOverride: memorySettings.defaultAiCli, // 可空：默认继承 HomeCLI 默认配置
    system: MEMORY_EXTRACT_SYSTEM_PROMPT,
    prompt: turnTranscriptChunk,
    schema: ExtractionOutputSchema,
    profile: "utility",          // 按 HomeCLI AI 路由选择轻量/主 AI CLI 档位
    workspaceScope: { readOnly: true },
    timeoutMs: 30_000,
    fallbackToPrimary: true,     // 仅确认未提交且可重试时允许回退
    signal,
  });
  // result = { ok: true, data, provider, model, durationMs, usedFallback }
  //       或 { ok: false, reason: "unavailable" | "timeout" | "schema" | "cancelled" | "provider_error", retryable, message }
  return result;
}
```

### 用法 2：`plugins/tasks` 执行四维多机受控任务、提问作答与实时 Steer

```ts
import type { HomecliExecutionService } from "@huhu/contracts";

async function runTask(exec: HomecliExecutionService) {
  // 1. 查询指定主机的 Space / CLI / 可续接会话 / 原生历史候选
  const targets = await exec.listTargets({ machineId: "gpu-01", spaceId: "sp_huhu" }, signal);
  // 仅在用户选定且目标可用时继续。

  // 2. 启动或续接任务运行（自动固化输入指纹与幂等 dispatchId）
  const run = await exec.dispatch({
    dispatchId: "dsp_01J...",
    target: {
      machineId: "gpu-01",
      spaceId: "sp_huhu",
      provider: "codex",
      model: "gpt-5.4",
      profile: "workspace-write",
      session: { mode: "new", worktreeMode: "new_worktree" },
    },
    prompt: taskPrompt,
    taskMcp: optionalScopedMcpGrant,
  }, signal);

  return run;
}

// 在人实际作答时调用，复核问题和意图后提交。
async function answerQuestion(exec: HomecliExecutionService, dispatchId: string) {
  await exec.respond({
    dispatchId,
    mode: "answer", // "answer" | "steer" | "continue" | "auto"
    text: userReply,
    optionIndex: selectedOption,
    questionId: currentQuestionId, // 回答时必须核实原问题
    operationRef: replyId,
  }, signal);
}
```

### 用法 3：工作台订阅统一的 Herdr 拓扑增量与终端视图

```ts
// 浏览器/桌面/远程移动端通过 /ws/events 接收增量快照（upsert/remove/order + seq），
// 关闭终端面板时自动进入 ParkedHolds 保持列宽，打开时无感接管，零 200 列折行灾难。
```

## 形态

### 总体六层模块化结构

```text
packages/contracts/src/
├── homecli-ai.ts          # HomecliAiService 契约、AiProfile、StructuredResult、失败原因枚举
└── homecli-execution.ts   # HomecliExecutionService、ExecutionTarget 四维模型、SnapshotDelta 协议

packages/herdr-client/src/
├── client.ts              # 升级：官方 hc connect 标准流 + 9B 二进制复用帧 + Credit 流控 + PAINT_END(\x1b[?9001)
├── keys.ts                # 新增：DECCKM 模式探测 + 仅已接管用户的实际按键 + consoleLines(Alt+Enter)
├── aqua-health.ts         # 新增：macOS Aqua GUI 会话校验与退役 holder 检测
└── frames.ts              # 既有二进制帧编解码

plugins/homecli/src/engine/
├── snapshot/
│   ├── core-snapshot.ts   # 统一 Workspace→Tab→Pane 拓扑投影 + hc: 前缀路由 + 15s 离线宽限
│   ├── snapshot-delta.ts  # 列表级 upsert/remove/order + 连续 seq 增量生成器
│   └── spinnerless.ts     # 剥离 Braille/旋转标题符，纯动画变更节流至 1000ms
├── transcript/
│   ├── lines-back.ts      # 2MB 尾向分块倒序扫描 + 32MB 单行跳过 + 256B 指纹防重写增量读 + 8192 LRU 缓存
│   ├── status-arbiter.ts  # 区分根状态、受控问题与辅助观察，不从屏幕推断授权
│   └── prompt-parser.ts   # Claude/Codex/Pi/AGY 屏幕提问/审批/选择器/配额菜单解析
├── delivery/
│   ├── submit.ts          # 保留人工草稿，按原意图核实提交，未知不补敲
│   └── hold-park.ts       # ParkedHolds (LRU 32) 列宽泊车 + ViewHold 移动端软键盘临时借用
├── lifecycle/
│   ├── sleep-manager.ts   # Active → Sleep(keptFlags 白名单清洗) → 60s carry() 无闪空唤醒
│   ├── rest-shell.ts      # 休眠 30m 原地 exec 2MB 驻留脚本 + OSC 7577 恢复钩子（保 PID/PaneID）
│   └── pty-room-guard.ts  # 系统 PTY 余量守卫（预留 max(max/5, 96) / Win 40 上限）+ 独立 reason="room" 归档
├── ai/
│   ├── ai-service.ts      # 实现 HomecliAiService：无头受控单轮执行、超时/熔断、宽容 JSON 解析、主备兜底
│   ├── ai-routing.ts      # 统一 AI 路由设置（utility 轻量目标 + primary 主目标，支持按 Vault 配置）
│   └── json-repair.ts     # 剥离 Markdown 围栏与尾随文本的宽容结构化提取 + Zod 严格校验
├── execution/
│   ├── execution-service.ts # 实现 HomecliExecutionService：整合受控驱动、四维目标、对账、统一 respond
│   ├── remote-mesh.ts     # hc 多机网格 + 纯 POSIX lookScript 进程/锁探测 + 4MB 分片 Transcript 镜像
│   └── multi-worktree.ts  # 单仓 + 多仓父目录协同同名分支 Worktree（1 分钟跳过重复 fetch + STEP 进度）
└── index.ts               # 注册 homecli.ai / homecli.herdr 服务与左轨 Workbench RPC
```

### 核心不变量与接口深度评价

1. **接口职责**。`homecli.ai` 暴露有界的文本、结构化执行与原键核对，路由配置仅供获权管理者。`homecli.herdr` 提供目标、会话、受控派发、答复、停止、定位、对账与主题进度读取，按消费者裁剪。普通插件无权读写原始 PTY 或共享根。历史读取另受来源授权约束。
2. **关键不变量**：
   - **不变量 I1（可靠投递）**。区分已受理、已证未提交和未知。遵守 Core 的草稿与阻塞保护，只能按[场景 2](spec.md#场景-2可靠投递与屏幕弹窗应答submit--ensuresubmitted)的确认条件补敲。
   - **不变量 I2（归档原因隔离，防 PM-511）**：PTY 腾挪归档使用独立原因 `reason: "room"`，绝不复用任何自动重开语义，且状态从 `sleeping` 迁至 `archived` 时在单次原子提交中清理 `sleeping` 集合。
   - **不变量 I3（退避让出队列，防 PM-510）**：休眠扫描与健康巡检队列对**任何类型失败**（不仅是 busy）均施加指数退避，防止个别异常窗格霸占全部扫描名额。
   - **不变量 I4（发送前对账防双发）**：`HomecliAiService` 与 `HomecliExecutionService` 保留 Huhu 现有的幂等 `operationRef`/`dispatchId` 对账机制，网络未知时先 `inspect` 再决定是否重试。
   - **不变量 I5（结构化输出安全）**：`completeStructured` 必须在 Zod Schema 校验通过后才返回 `ok: true`，绝不将未校验文本或模型幻觉字段泄漏给上游存储层；失败时完整透出结构化失败原因与是否可重试，支撑 C3 的零静默失忆保证。

## 综合决策

我们以 **“Alma 六层 Herdr 虚拟化架构 + Huhu 现有受控驱动与纯净接入纪律”** 为融合基础：
- **吸收自 Alma**：二进制帧重绘哨兵 `\x1b[?9001`、2MB 尾向分块倒序扫 `LinesBack`、三层状态仲裁、`submit.ts` + `ensureSubmitted`、三级资源治理（Sleep → 2MB Rest Script → PTY Room）、`keptFlags` 白名单清洗、`60s carry()`、`ParkedHolds`、`spinnerless` 1000ms 节流、列表级 `snapshot_delta`、以及远端 `lookScript` 4MB 分片镜像。
- **保留自 Huhu**：只连接宿主官方 `hc` 不随包分发、4 套隔离受控驱动（不触碰用户全局 `~/.codex`/`~/.claude`）、幂等输入指纹与 `inspect` 对账、以及 `homecli` 与 `ssh` 严格隔离。
- **拒绝自 Alma**：拒绝全局注入 Claude/Codex `PreToolUse` Hook（违背 `dev-huhu-mode` 纯净接入）；拒绝重写 Go 后端（Node 24 + `node:net` + `Buffer` 零拷贝分块扫描已足够满足个人单机/多机场景，保持纯 TypeScript 栈一致性）。

## 接受的权衡

- **单轮 CLI 的冷启动与复用成本需分别实测**。复用目标机已登录的 AI CLI，仅对无状态、只读且上下文隔离可核实的请求允许温热复用。不得因时延引入直连 LLM HTTP 端点。
- **我们接受在 Node 24 中用 TypeScript 实现 `LinesBack` 分块倒序读与进程探测（而非 Go `sysctl` 原生绑定）**，以换取跨 Windows/macOS/Linux 零原生 ABI 编译包袱与单语言可维护性；通过 8192 LRU 缓存、2MB 尾块读取与 30s 休眠窗格降频控制 CPU 占用。
- **我们接受将 `homecli.promptSessions` 直接替换为统一的 `homecli.ai` / `homecli.herdr`**（零兼容），要求同批调整 `plugins/automations` 调用方，换取彻底消除只给单一插件开后门的脆弱设计。

## 考虑过的替代方案

1. **方案 B：在 `packages/kernel` 中保留独立 `ModelService`（HTTP OpenAI/Anthropic 网关），`homecli` 只管交互终端**
   - **拒绝理由**：用户明确要求以 HomeCLI 统一承接所有插件的 AI 提示词调用；独立 `ModelService` 会迫使用户在 Huhu 里重复维护一套 API Key、计费与模型配置，同时割裂了「终端里用的 AI CLI」和「后台任务/记忆用的 AI」，在边界上形成两套并行 AI 基础设施。
2. **方案 C：直接在每个业务插件中自行调用 `herdr-core` 或启动 `claude -p` / `codex exec` 子进程**
   - **拒绝理由**：会导致每个插件各自重复实现二进制发现、PATH 修复、凭证隔离、进程树清理、超时取消与输出解析，一旦某个 CLI 升级参数格式全仓处处爆雷，彻底破坏模块边界。

## 开放问题与风险

1. **轻量高频调用延迟治理（已确认严格走 AI CLI / `herdr-core`）**：用户 2026-12-27 明确要求 `homecli.ai` 严格只走 AI CLI / `herdr-core`，不引入 HTTP LLM 旁路。对于 C3 长期记忆 Query Rewrite 等 `1.5s` 硬预算场景，在 `ai-service.ts` 通过**温热只读 CLI 会话池**与快速 CLI 模型档位压低延迟，并配合调用侧超时即降级原话检索 + 连续 3 次超时休眠 30 分钟熔断，确保绝不拖慢用户检索体验。
2. **Windows PTY 与休眠脚本差异**：Windows ConPTY 不存在 POSIX `exec /bin/sh`，因此 Windows 侧跳过 2MB `rest-shell.sh` 阶段，直接采用「休眠上限 40 个 → 超限触发 `reason: "room"` 归档」策略（与 Alma `ptyroom.go` 一致），需在 Windows 实机验证 ConPTY 回收无句柄泄漏。

## 实施交接

01 统一 Herdr 协议与快照，02 在此基础上提供历史和投递，03 用其状态处理休眠与恢复，05 接多机与会话。04 取得 01 的输入后即可独立交付单轮 AI，无须等待 03。06 沿用 01 的身份与快照读取主题。07 接入启动和模式，08 接工作区、看板和原现场。`packages/contracts/src/homecli-ai.ts` 与 `homecli-execution.ts` 分别归 04、05，核对 C3、C4、C5 的实际消费者。

[本模块计划](plan.md)与[总编排](../2026-12-27-huhu-next-architecture-program/plan.md)给出直接依赖和验证选项。[原型](prototype/index.html)对应的[走查记录](prototype-review.md)列出候选范围。本轮只准备这些材料。
