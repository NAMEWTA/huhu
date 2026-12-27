# HomeCLI 统一 Herdr 底座与跨插件 AI 执行接口规格（C1）

[总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

## 本批交接与行为边界

契约分成三项。T02 交付只读历史投影，T04 交付单轮 AI 执行，T05 交付交互式会话。C3 取历史和单轮服务，C4 和 C5 取授权会话。执行取消通过调用者 AbortSignal 传递，超时结果未知先 inspect。自动化单轮走 T04，交互动作走 T05。人工草稿先提示并保留，自动清理只限本次受控输入。工作目录只决定文件位置，权限和工具限制须独立落实。

## 问题

Huhu 当前的 `plugins/homecli` 与 `packages/herdr-client` 主要面向“交互式终端面板 + Tasks 受控派发”，在两个层面存在核心缺口：
1. **缺少跨插件统一 AI 执行抽象**：业务插件（如旧知识库）被迫各自维护 HTTP 模型客户端，而 `homecli.promptSessions` 又硬编码只服务 `automations`，没有一套清晰、统一的内部 AI 调用面让长期记忆、知识、任务、自动化统一复用本机/远端 AI CLI。
2. **Herdr 运行时封装深度不足**：面对长会话大日志（数十 MB JSONL）、高并发窗格、TUI 粘贴吞回车、关闭面板后列宽回弹 200 列、休眠壳内存/PTY 耗尽、旋转标题刷屏与多机无头机器监控等真实生产痛点，缺少 Alma 已验证的六层虚拟化与治理机制。

## 目标体验

- **对业务插件开发者**：长期记忆、笔记、任务、自动化等任何插件需要 AI 能力时，只依赖 `homecli.ai`（提示词/结构化 JSON 执行）或 `homecli.herdr`（多机交互与受控会话），完全不碰 `herdr-core`、PTY、CLI 二进制路径或 LLM HTTP 细节。
- **对终端与工作台用户**：在本地或多台远端机器上并发运行 Claude Code / Codex / Pi / AGY 时，消息发送绝不静默丢失、面板开关不破坏手机/桌面排版、闲置窗格自动无感休眠并在系统内存或 PTY 吃紧时安全可逆释放、大日志会话秒开且低 CPU 常驻。

## 来源与约束

- 用户 2026-12-27 要求：全面学习 Alma 对 `herdr-core` 的统一抽象与接口，重新设计 HomeCLI 架构，统一承载全仓所有插件的 AI 提示词调用，严守插件边界，零历史兼容。
- 参考源码（固定提交）：
  - Alma `df7b74cbd`：`electron/herdr/{core-client,core-snapshot,core-status,submit,sleep,restart,hold-park,snapshotDelta,core-machine,worktree}.ts`、`server-go/internal/herdrtranscript/linesback.go`、`server-go/internal/herdr/{corerest,ptyroom,corelost}.go`。
- 项目硬约束：
  - 根 `AGENTS.md`：零兼容直接替换；开发期只跑定向单测。
  - `dev-huhu-mode`：只连宿主官方 `hc`（不随包分发）；与 `plugins/ssh` 严格独立；**不为外部 Agent CLI 写入全局配置或安装 Hook**。
  - `oxlint` `huhu-scheduling/no-private-periodic-timer`：定期治理动作统一复用受控调度入口或明确豁免的连接/租约心拍。

## 影响关系

- **直接消费者**：
  - C3 `plugins/memory`：消费 `homecli.ai`（记忆提取、两阶段去重、睡眠综合、Wiki 蒸馏、Query Rewrite）与 `homecli` 历史读取。
  - C4 `plugins/tasks`：消费 `homecli.herdr`（四维多机目标列表、受控派发、统一 `respond`、停止与对账）。
  - `plugins/automations`：从旧 `homecli.promptSessions` 迁移至 `homecli.ai` / `homecli.herdr`。
  - C2 `packages/agent-surface`：通过 `homecli.herdr` 提供精简 `sessions_list` / `sessions_interact` 右轨工具。
- **受影响文档与验证**：`.agents/skills-hub/dev/notes/context/agent-launch.md`、`plugins/homecli/test/*`、`packages/herdr-client/test/*`。

## 场景与行为契约

### 场景 1：插件通过 `homecli.ai` 执行结构化提示词
- 条件：Vault 已启用 `homecli` 且配置了至少一个可用 AI CLI 目标（各插件设置页可按与 HomeCLI 统一的选项指定默认 AI CLI，未指定时继承 HomeCLI 默认配置）；调用方（如 `plugins/memory`）传入 `workingDirectory`（本插件的 Vault 持久化目录，如 `<vault>/.huhu/memory/`）、可选 `targetOverride`、`system`、`prompt`、Zod `schema`、`operationRef`、`timeoutMs` 与 `signal`。
- 行为：调用 `homecli.ai.completeStructured(req)`。
- 结果：
  1. HomeCLI 按「调用方 `targetOverride` → HomeCLI `profile` 路由 → HomeCLI 默认 AI CLI」解析目标，以 `workingDirectory`（严格限制在 `<vault>/.huhu/<plugin-id>/` 边界内）作为工作目录，经 AI CLI + `herdr-core` 在隔离无头受控上下文中执行，返回经宽容 JSON 解析 + Zod 校验的强类型对象，并记录 `provider`、`model`、`durationMs`、`usedFallback`；
  2. 以相同 `operationRef` 重复调用且原结果有效时直接复用原回执，不重复执行。
- 重要边界：
  - `signal` 中止或超过 `timeoutMs` 时，立即终止底层子进程/会话并返回 `{ ok: false, reason: "timeout" | "cancelled", retryable: true }`；
  - 输出无法满足 Schema 或包含敏感凭据回显时返回 `{ ok: false, reason: "schema", retryable: false }`；
  - 未配置可用目标或 `homecli` 离线时返回 `{ ok: false, reason: "unavailable" }`，绝不静默伪造空结果。

### 场景 2：可靠投递与屏幕弹窗应答（`submit` + `ensureSubmitted`）
- 条件：用户或插件通过 `homecli.herdr` 向在线交互式 Agent 窗格发送普通文本、多行内容或 `/slash` 斜杠命令。
- 行为：执行投递协议。
- 结果：
  1. 发送前自动探测屏幕：若存在选择器或恢复目标弹窗则显式避让/拒绝误触；若有用户草稿则暂停并保留。仅清理本操作拥有的残留输入时发送 `\x15\x0b`（严禁发 `Esc`/`Ctrl+C` 打断运行）清理；
  2. 单行 `/slash` 命令逐字敲入并间隔 `200ms` 后按 Enter（绝不走 Bracketed Paste）；Windows ConPTY 特定多行代理转 `Alt+Enter (\x1b\r)`；
  3. 投递后在 `1500ms` 观察窗内轮询输入框；若正文或 `[Pasted text #N]` 占位仍滞留框内，最多自动补敲 **3 次 Enter**（每次观察 `1200ms`）；
  4. 确认消息已提交则返回成功；若 3 次补敲仍滞留，抛出 `not_submitted` 错误并将原文本完整保留给调用方。
- 重要边界：若窗格处于 `sleeping` 或 `resting` 态，投递前自动同步执行唤醒流程并在 `60s carry()` 保护窗内保持标题与历史不闪空。

### 场景 3：60 MB 大日志倒序扫描与三层状态仲裁
- 条件：某 Agent 窗格的原生 JSONL 会话文件体积达到数十 MB 且包含大段 Base64 工具输出；窗格当前在屏幕弹出交互审批菜单。
- 行为：状态同步器评估该窗格状态。
- 结果：
  1. `LinesBack` 以 2 MB 分块从文件尾部倒扫，自动跳过单行超 32 MB 的巨型行，命中最新有效步态行即停；增量读取记录字节偏移与前 256 字节指纹防重写，结果缓存上限 8192 条；
  2. 三层仲裁严格按优先级判定：**屏幕实时提问/审批/配额弹窗（先屏蔽引用的他机文本 `blankHcNotes`） → 强制 `blocked`** > **Transcript 尾行显示工具待返/进行中 → `working`** > **Core Daemon 状态**；
  3. 旋转光标标题变更经 `spinnerless` 剥离比对，纯动画刷新节流至 `1000ms` 并经列表增量 Diff（`upsert/remove/order + seq`）推送工作台。
- 重要边界：单次 Core 超时闪断在 `15s` 宽限期内沿用 `lastRead` 快照，绝不清空用户正在查看的窗格与聊天记录。

### 场景 4：三级资源治理（Active → Sleep → 2MB Rest → PTY Room Archive）
- 条件：用户长期累积了大量闲置 Agent 窗格。
- 行为：资源治理器按闲置时间与系统 PTY 水位执行迁移。
- 结果：
  1. 闲置超阈值（默认 30m）且经进程树核验无后台任务（排除 `git fsmonitor--daemon` 等白名单守护进程）时，记录经 `keptFlags` 白名单清洗的重启参数，退出 Agent 进程进入 `sleeping`（保留 Tab 与历史视图）；
  2. macOS/Linux 上休眠满 30 分钟后，原地 `exec /bin/sh` 轻量 2MB 驻留脚本并通过 OSC 7577 写入恢复命令，不改变 PID/Pane ID；
  3. 当系统剩余 PTY 低于 `max(max/5, 96)`（或 Windows 休眠数超过 40）时，按最久未用顺序将休眠窗格归档为独立原因 `reason: "room"` 并**同一原子步骤移出 `sleeping` 集合**；
  4. 用户发消息或点击重开时，按清洗后的 `keptFlags` + 对应 `resume` 参数无损恢复原会话（绝不出现 `resume resume` 或重复 `--worktree`）。
- 重要边界：任意扫描失败项均进入退避队列让出扫描名额；macOS 检测到 `herdr-core` 运行于非 `Aqua` 会话时自动提示/重建迁入 `Aqua`，防止钥匙串拒绝登录。

### 场景 5：终端列宽泊车（`ParkedHolds`）与多机/多仓 Worktree
- 条件：桌面关闭某个 90 列 Agent 面板后，移动端或远程桌面再次查看该窗格；或用户在包含多个子 Git 仓的父目录创建 Worktree。
- 行为：关闭视图并触发 Worktree 创建。
- 结果：
  1. 关闭桌面视图时将终端尺寸 hold 泊车进 `ParkedHolds`（LRU 上限 32），阻止 `herdr-core` 回弹至 `200×120`；移动端仅在软键盘弹起打字时临时借用尺寸，收起后精确归还；
  2. 多仓父目录创建 Worktree 时为所有子仓拉出同名分支并复制协作引导文件，1 分钟内复用 `FETCH_HEAD` 跳过重复 `git fetch`，每步推送 `STEP` 进度；新 Worktree 自动折叠回父项目工作区。

## 验收

- [ ] `packages/herdr-client` 通过二进制帧流控（> 256 KiB 长历史零截断）、`\x1b[?9001` 重绘哨兵、DECCKM 光标模式按键与 macOS `Aqua` 检测单测。
- [ ] `LinesBack` 对 60 MB 夹具（含 >32 MB 巨行与截断重写场景）倒序解析耗时 `< 50ms`，增量追加耗时 `< 5ms`，8192 缓存无震荡驱逐。
- [ ] `submit` + `ensureSubmitted` 夹具测试覆盖草稿清理、`/slash` 逐字敲入、弹窗避让、长粘贴补敲 Enter 1–3 次成功以及持续滞留返回 `not_submitted`。
- [ ] 三级资源治理单测覆盖 `Active → Sleep → Rest → room 归档 → Wake` 完整状态机，证明无 PM-511 复活死循环、无 PM-510 名额饿死、`keptFlags` 不产生重复 `resume`/`--worktree`、`60s carry()` 唤醒不闪空。
- [ ] `HomecliAiService` 契约测试证明：① 结构化输出经 Zod 校验返回强类型；② 同一 `operationRef` 重试复用原回执；③ 主/备路由兜底生效；④ `AbortSignal` 与超时可靠中止子进程；⑤ `plugins/automations` 迁移调用新服务并通过原定时提示词测试。
- [ ] `HomecliExecutionService` 契约测试覆盖四维目标查询、派发、统一 `respond`（屏蔽 `native_deferred` / `normal` / `steer` 差异）、`inspect` 对账与多机远端 `lookScript` 4MB 分片镜像。
- [ ] 全仓确认零外部 Agent Hook 注入，与 `plugins/ssh` 零配置耦合，且 `plugins/homecli` 的内部 UI RPC 与对外服务边界清晰。

## 实现决定

- 契约文件放置于 `packages/contracts/src/homecli-ai.ts` 与 `homecli-execution.ts`，供 C2/C3/C4/Automations 仅依赖 `@huhu/contracts` 消费，避免插件间产生直接包依赖循环。
- **已确认执行红线（2026-12-27）**：`homecli.ai` 所有档位（`fast` / `utility` / `primary`）**严格仅经由 AI CLI + `herdr-core` 执行**，严禁引入直连 LLM HTTP API 旁路；低延迟场景采用温热隔离只读会话复用与快速模型档位。
- 彻底删除旧 `homecli.promptSessions` 私有接口，统一由 `homecli.ai` 与 `homecli.herdr` 承接。
- 列表状态推送统一引入 `snapshot_delta`（`upsert/remove/order + seq`），失步时客户端自动全量重载快照。
- `homecli` 左轨 UI 能力与服务层解耦，右轨只由 C2 `packages/agent-surface` 暴露 `sessions_list` 与 `sessions_interact`（配合安全审批防线）。

## 验证决定

- 真实入口：`packages/herdr-client` 协议测试、`plugins/homecli` 引擎单测、隔离临时 `herdr-core` 集成测试及 `plugins/automations` 迁移回归测试。
- 按[计划](plan.md)选择改动直接影响的单文件测试，必要时由 Lead 在当前环境补对应 E2E。
- 重要回归风险：Windows Named Pipe 与 ConPTY 行为差异、macOS `Aqua` 探测在非 macOS 平台的条件编译、隔离受控目录与用户全局 `~/.codex`/`~/.claude` 冲突校验。
- 环境限制：macOS `Aqua` 实机与远端裸机 SSH Mesh 完整实测受本机 Windows 环境限制，本机用严格契约夹具验证协议与状态机，实机核验留待对应平台 CI/验收主机。

## 范围之外

- 不在 C1 内删除 `plugins/notes` 里的 `KnowledgeModel` 或 `packages/kernel/src/model-transport.ts`（归属 C3 一次性清除）。
- 不实现任何直连外部 LLM HTTP API 的旁路客户端。
- 不实现 Alma 的 Legion/Swarm/Boards 独立产品页面（相关人机任务编排由 C4 `plugins/tasks` 承接）。
- 不引入任何外部 Agent 全局 `PreToolUse` Hook。

## 现状证据

- `packages/herdr-client/src/client.ts`：`HerdrClient`、`attachTerminal`、`subscribeEvents`；观察于 `8a90cb28b`（2026-12-27）。
- `plugins/homecli/src/engine/index.ts`：`apply`、`homecli.promptSessions`（L379–L423）、`registerControlledProviders`；观察于 `8a90cb28b`（2026-12-27）。
- `plugins/homecli/src/engine/controlled-provider.ts`：`ControlledProviderDriver`、`overlapsGlobalAgentConfig`；观察于 `8a90cb28b`（2026-12-27）。
- `plugins/homecli/huhu-plugin.json`：当前 113 项注册能力与 `defaultEnabled: false`；观察于 `8a90cb28b`（2026-12-27）。
