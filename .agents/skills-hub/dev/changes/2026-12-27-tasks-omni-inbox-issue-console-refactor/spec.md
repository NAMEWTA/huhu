# `plugins/tasks` 彻底重构规格：双向事务中枢（Work Hub / Omni-Inbox）× Issue × Todo × HomeCLI 四维多机指挥台（C4）

[现有 65 项能力与渠道切换](capabilities.md)明确本票的保留行为、调用方和定向验收范围。

[总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

## 本批交接与行为边界

状态共六种。看板五列为待分诊、待办、执行中、待确认、完成，取消在归档筛选中保留。J/K 移动，D 人工确认，H 延后，E 仅归档通知，U 标为未读，Z 在 8 秒内撤销。开放问题不能被归档吞掉。完成与撤销发关联事件，订阅者按事件去重并处理撤销，记忆待撤销窗口结束再沉淀。外部 Agent 不得自行完成。推入、执行动作、读取和订阅各自验权。文件提交按对象修订比较、操作记录及崩溃恢复处理，并发修改同一字段可冲突，禁止静默覆盖。现用 GitHub 来源与结果交付的渠道细节移出任务内核。

## 问题

现有 `plugins/tasks` 存在 7 项结构性缺陷：二值 `open|completed` 逼出 7 套重叠状态机；Agent 提问与交付结果在列表、红点与灵动岛全链路失明；详情页表单霸屏且底部评论框无法触发 Agent；问答与续跑双表脑裂；内联 `<comments>` 带来 O(N) 磁盘扫描与千行删除状态机；多机派发缺少清晰的主机/Space/CLI/会话四维表达；当前描述符声明 65 项能力，其中 GitHub 11 项、邮件 2 项。

## 目标体验

- **1 秒记 Todo，原地长成 Issue 指挥台**：顶栏输入一句话回车即记个人待办；点一下常用多机胶囊（如 `⚡ 本机 · huhu · Codex`）回车即建单并自动开工。
- **所有插件双向汇入一处，过程噪音静默折叠**：Mail、Memory、Automations、Versioning、External-MCP、HomeCLI、Notes 与外部 Webhook/MCP 通过统一的双向总线 **`TaskHubBridge`** 推入事务与带交互动作按钮的卡片（外来默认进 `triage` 不误烧 Token）；**用户直接在总入口卡片上点击动作按钮或提交回复即可反向驱动原插件执行动作并沉淀不可变 Markdown 回执**，同时支持其他插件订阅任务结案事件；Agent 运行中日志折叠在 `Working`，只在「等你回答」「交付待确认」「失败」「阻塞解除」「到期/休眠回归」时置顶推入 **`收件台 · 待我处理（Needs me）`**。
- **100% Markdown 纯文本真相源 + 毫秒级可重建 SQLite 缓存**：每条任务以 `.huhu/tasks/items/<taskId>/{task.md, thread/<uuidv7>-<kind>.md, inbox.json}` 纯文本落盘，每条消息/提问/交付/动作回执都是独立不可变 `.md`（独立事件可并入，同对象并发改动检测修订冲突）；`.huhu/cache/tasks/index.sqlite` 仅作可随时删除重建的派生查询索引，提供 `< 2ms` 响应与零 Cron 查询期 Snooze。
- **零割裂确认与续跑**：点开任务直接看到展开的交付卡与提问卡；底部唯一 `SmartComposer` 按语境智能默认「回答提问 / 追加 Steer / 回复并续跑 / 仅记笔记」；按 `D` 一键确认完成（8 秒内 `Z` 可安全撤销不误启 Agent）、按 `H` 零 Cron 延后提醒、按 `E` 归档通知。

## 来源与约束

- 用户 2026-12-27 需求：吸收 Multica Issue 与 Inbox 设计精华并结合 Huhu HomeCLI 多机能力彻底重构，零历史兼容。
- 学习档案：`multica-issue-inbox-design`（`000001`、`000002`、`000003`）。
- 参考源码（固定提交）：Multica `62f5ebd49`（`server/internal/{issuestatus,issueworkflow,inbox,inboxread}`、`notification_turn_settlement.go`、`packages/views/inbox/*`）。
- 上游依赖：C1（`HomecliExecutionService` `homecli.herdr`）、C2（`AgentToolRegistry`、`packages/agent-surface`、`apps/cli` 与 `huhu skills`）。
- 项目规范：根 `AGENTS.md` 零兼容直接替换；Node 24 `node:sqlite STRICT`；零私有业务定时器（过 `oxlint` `huhu-scheduling`）；UI 严格遵循 `design-system.md`、`zh-modern-web-guidance` 与 `dev-prototype` 原型确认门禁。

## 影响关系

- **彻底删除旧实现**：10 个 `dispatch*.ts`、`native-replies.ts`、`receipt-inbox.ts`（含生产测试钩子 `HUHU_E2E_TASK_RECEIPT_ACK_GATE`）、1,076 行 `task-deletion*.ts` / `task-recovery.ts`、`journal-index.ts`、`folder-tree.json` 读写、`github-sources.ts`、`result-delivery.ts`、死契约 `KINDS["task-run"]`、无用 `tasks.attention`/`taskActivity`/`taskRunAttention`、912 行 `TaskEditor.tsx`、`NextTaskPage.tsx`、`TaskDispatchPanel.tsx`、`TaskFollowUp.tsx`、`NewTaskRoundDialog.tsx` 与旧 `CommentComposer`。
- **联动宿主与插件**：
  - `packages/contracts/src/events.ts`（`notification.created` 补可选 `task: { taskId, eventId? }`）；
  - `packages/workbench-app/src/workbench.tsx`（`openNotification` 补齐 `module === "tasks"` 深链跳转）；
  - `plugins/mail`、`plugins/notes` 与 `plugins/memory` 首批双向接入 `TaskHubBridge`（`tasks.hub`）；
  - `packages/agent-surface/src/tools/tasks.ts`、`apps/cli/src/commands/agent/tasks.ts`、`skills/huhu-tasks/`。

## 场景与行为契约

### 场景 1：纯 Markdown 单一真相源、可重建 SQLite 缓存与原子删除
- 条件：创建、编辑、追加时间线消息、建立前置依赖或删除任务与分类文件夹；或外部通过 Git Pull 拉入新的 `thread/*.md`；或直接删除 `.huhu/cache/tasks/index.sqlite`。
- 行为：执行上述写操作、删除索引缓存后重启 Engine、以及删除被其他任务依赖的任务。
- 结果：
  1. 任务规格保存在 `.huhu/tasks/items/<taskId>/task.md`（`schema: 4`，不含 `<comments>` XML，改标题不重命名路径）；每条评论、Agent 提问、人类回答、交付结果、外部动态与插件动作回执各自落盘为独立不可变 `.huhu/tasks/items/<taskId>/thread/<uuidv7>-<kind>.md`；轻量阅读/延后态存在同目录 `inbox.json`，独立事件可并入，同对象并发改动检测修订冲突；
  2. `.huhu/cache/tasks/index.sqlite` 增量同步提供毫秒级查询、循环依赖拦截与 `effectiveDue` 反向推导；**手动删除 `index.sqlite` 后重启 Engine 能从 `.huhu/tasks/` 100% 确定性无损重建**；
  3. 仅单机瞬时运行状态（在途 `task_runs` 心跳与中间 progress）留在 `.huhu/runtime/<machineId>/tasks/runtime.sqlite` 不污染 Git；删除任务删除整个 `<taskId>/` 目录并借助索引精准清理下游 `prerequisiteIds`，零孤儿残留。

### 场景 2：双向插件事务总线（`TaskHubBridge`）——全源推入、卡片反向执行与事件订阅
- 条件：Mail / Memory / Automations / Notes / Versioning 或外部 Webhook 通过 `tasks.hub.ingest` 投递事项（携带声明式交互 `actions`）；同时 `plugins/memory` 等插件订阅 `tasks.hub.subscribe`。
- 行为：以相同 `dedupeKey` 连续投递两次；分别由人类与外部 Webhook 投递；用户在总入口卡片直接点击插件动作按钮或输入回复提交；用户确认完成（`D`）一条任务。
- 结果：
  1. 人类建单默认 `status = 'todo'`；外部/非信任来源投递的新单强制 `status = 'triage'` 且 `autoStart = false`，并写入 `triage_incoming` 置顶进 `Needs me`，绝不自动启动本地 Agent；活跃任务命中相同 `dedupeKey` 自动折叠追加新的 `thread/*.md` 而不重复建单；
  2. 用户点击卡片动作按钮（如 Mail 的「生成回邮草稿」、Memory 的「接纳记忆 / 恢复睡眠归档」、Automations 的「批准终端命令」）时，Tasks 携带稳定 `intentKey` 回调目标插件通过 `registerActionHandler` 注册的处理器；目标插件执行完后，Tasks 自动落盘一条不可变 `thread/<uuidv7>-action_receipt.md` 并按返回结果结清收件项；
  3. 任务状态流转与确认完成（`done`）实时向 `tasks.hub.subscribe` 订阅者广播（例如触发 `plugins/memory` 异步沉淀已结案任务经验），插件停用时回调优雅提示目标插件不可用且不破坏任务本身。

### 场景 3：HomeCLI 四维多机派发与统一 `tasks.respond`
- 条件：用户在任务中通过常用预设胶囊或四级 `TargetPicker` 选定 `主机 × Space/Worktree × AI CLI/模型 × 会话策略（new / existing / resume）`，或在详情页底部 `SmartComposer` 提交回复。
- 行为：启动任务运行；在运行中发出补充指令（Steer）；在弹出提问卡时按键提交答案；在交付后继续追问。
- 结果：
  1. 选定四维目标且由获权的人明确选择 `autoStart = true` 时建单即自动入队执行（`todo → in_progress`），固化 `dispatchId` 与输入指纹，经 C1 `homecli.herdr` 执行并支持 `inspect` 对账防双发；
  2. `TargetPicker` 严格按「主机 → Space/Worktree → AI CLI/模型 → 会话策略」四级联动，彻底解决旧版先见禁用 CLI 下拉的倒置问题；
  3. 同一任务同时只允许 1 条 `queued` 运行；`task_runs.bound_status` 防止慢半拍的旧 Run 覆盖用户已手工改完的 `done`/`cancelled` 状态；
  4. `tasks.respond` 统一路由 `answer`（屏蔽 `native_deferred` 与 `normal` 底层差异）、`steer`、`continue`、`new_session` 与 `note_only`，彻底消灭“发评论没触发 Agent”的陷阱；运行卡支持一键 `在 HomeCLI 打开 ↗`。

### 一次业务运行关联一个协作主题

[HomeCLI 监督模式走读](../2026-12-27-homecli-unified-ai-herdr-substrate/walkthrough.md#监督模式完整走读)中的一组执行、审查和返工，落到 Tasks 仍是一项业务任务的一次根运行。Tasks 的五列看板排业务状态，HomeCLI 看板解释进程和协作关系。

- 四级目标与常用预设保持原义。**建议**只在人工选择新会话且驱动声明支持受控协作时，允许展开本次模式选项。默认单人。既有或恢复会话保持原绑定，不重注入。外来推入、自动化、普通快捷创建和 Agent 工具不得隐式开启协作或递归。目标不支持时展示限制，不能降级成无管控的交互终端。
- 根运行保留 `taskId / runId / dispatchId` 与可选 `topicId`、模式版本及根会话引用。指纹覆盖本次选择。同键异参拒绝，重连只查原运行。模式内的 `taskNN.md` 与 Tasks 的 `task.md` 各自归原负责人维护。子节点不自动建单、不单独计入业务并发运行数，也不豁免实际进程限额。
- 运行卡只显示获权摘要和“在 HomeCLI 打开”。跨库、外部未接管、撤权或插件停用时保持任务可用，说明现场限制。子节点换代不把旧问题转给新进程。停止先核对影响，复用同一运行的原停止回执。停止不能代替完成。

| HomeCLI 观察 | Tasks 处理 | 不能产生的副作用 |
| --- | --- | --- |
| 工作中、worker 回执、Lead 验收、某个子进程退出或返工 | 只更新可用的现场摘要，保留原运行。临时状态按既有策略留本机 | 不写逐节点评论，不重复推送，不因退出或 TSV 的 done 结案 |
| 普通终端权限、登录或未知阻塞 | 仅在 HomeCLI 的“需要你处理”显示，若已有运行卡可定位现场 | 不造业务问题，不存审批正文，不开放 `tasks.respond` 代按键 |
| 受控运行中可作答的问题 | 将 `dispatchId + 问题发生标识` 映射到唯一 `taskId + eventId`。提醒、灵动岛及手机共指该事件。原问题回执可核对后才结清 | 不凭同文案或 turn 合并两次追问。无明确目标且有多个未答问题时要求选择，不盲答第一条 |
| 根运行正式交付或明确失败 | 只处理匹配当前绑定的最终事件。交付进 `in_review`，由人确认。失败按原状态守卫处理 | 不让迟到消息覆盖人工决定。撤销窗内不向 C3 沉淀。撤销后不重新派发 |

**组合验收**。同一次监督任务含两轮返工、两次同文追问。一次问答从桌面与手机同时响应，验证驱动只接受一个有效答复，另一端返回已处理。下一问仍可处理。根交付前没有业务结果卡，交付后只有一项待确认。重启与撤销后核对记录仍可回读，C3 收不到已撤销摘要。

### 场景 4：融合 Inbox 抗噪音引擎（Turn Settlement + 零 Cron Snooze + 结清）
- 条件：Agent 运行期间持续输出工具进度、重试、随后抛出提问或交付结果；用户使用 `H` 延后、`D` 确认完成、`E` 归档、`Z` 撤销。
- 行为：观察运行全程、处理后状态及延后到期回归。
- 结果：
  1. **Turn Settlement**：运行中 `progress` 与瞬态自动重试全部标 `is_intermediate = 1` 折叠在时间线里，绝不写入 `task_inbox`；仅在 `agent_question`、`agent_result`（自动切 `in_review`，**绝不自动 `done`**）或终态 `run_failed`（回退 `todo`）时写 1 条收件项进 `Needs me`，同一任务合并占 1 行并按最高优信号展示；
  2. **零 Cron 查询期 Snooze**：按 `H` 写 `snoozed_until_ms`、`snoozed_at_ms` 并在最新行写 `returned_at_ms = snoozed_until_ms`；查询条件过滤未到期项，当 `now >= snoozed_until_ms` 时零后台定时任务自动置顶回 `Needs me` 并显示休眠期间累计新动态数；休眠期间若到达 `agent_question` / `run_failed` / `blockers_done` 强事件则立刻提前唤醒；
  3. **处理即结清与防误杀**：用户回答提问或发追问让 Agent 续跑前先记录 `actedAt`，仅自动归档/结清（`settled_at_ms = actedAt`）早于 `actedAt` 的旧收件项，且绝不归档未答提问卡；任务滑回 `Working`；
  4. **一键确认与安全撤销**：按 `D` 置 `done` 并归档收件项，弹出 8 秒撤销条；按 `Z` 恢复原状态且强制 `suppress_run = true`，不误重跑 Agent；按 `E` 归档通知但保持 `Task.status` 不变。

### 场景 5：Outcome-First 指挥台 UI、看板与工作台全链路联动
- 条件：用户在工作台任意模块或 Tasks 首页操作。
- 行为：查看 `ModuleRail` 红点、点击顶部通知灵动岛、使用键盘 `J/K/D/H/E/U/Z` 分诊、切换列表/看板/依赖图/日历视图。
- 结果：
  1. 左侧功能栏 `tasks` 图标实时展示 `Needs me` 数量角标；点击顶部灵动岛中的任务通知直接打开对应 `taskId` 并滚动高亮定位到触发的 `eventId`（提问卡或交付卡）；
  2. 详情页默认展开活跃运行与最新提问/交付卡，`<TaskDetailConsole key={taskId}>` 原地补丁新事件不丢底栏草稿，属性面板收纳进可折叠右侧抽屉；
  3. 「全部任务」与「分类空间」支持 5 状态列 `TaskBoardView` 拖拽排序（发相对邻居锚点），保留 ELK 依赖图与月历（叠加计划日/截止日/Snooze 圆点）。

## 验收

- [ ] 全仓检索旧 `receipt-inbox`、`native-replies`、`dispatch-continuations`、`task-deletion-steps`、`github-sources`、`result-delivery`、`HUHU_E2E_TASK_RECEIPT_ACK_GATE`、`KINDS["task-run"]`、`tasks.attention` 结果全部为 0。以[能力与调用方清单](capabilities.md)逐项核对保留行为，目标数量仅用于估算。
- [ ] 真相源与缓存重建验收：编辑 `task.md` 与并发写入 `thread/*.md` / `inbox.json` 零冲突；手动删除 `.huhu/cache/tasks/index.sqlite` 重启后，全部任务、时间线、依赖 `effectiveDue`、收件与 Snooze 状态 100% 从 `.huhu/tasks/` 无损重建；单机 `runtime.sqlite` 强制守住 `idx_task_runs_one_queued` 与 `bound_status`。
- [ ] `TaskHubBridge` 与 `inbox-engine` 单测验证：`dedupeKey` 幂等折叠、外来强制 `triage` 且 `autoStart=false`、卡片动作按钮经 `registerActionHandler` 反向驱动目标插件并落盘 `thread/*-action_receipt.md`（带 `intentKey` 防重复执行）、`subscribe` 结案广播、Turn Settlement 零中间噪音、零 Cron 查询期 Snooze 到期自醒与强事件提前唤醒、`actedAt` 结清不误删开放提问卡、以及 `Z` 撤销 `suppress_run=true`。
- [ ] `run-coordinator` + `respond-service` 联调 C1 `homecli.herdr` 验证四维多机派发、离线排队、统一 `respond` 屏蔽 `native_deferred`/`normal`/`steer` 差异与 `inspect` 对账。
- [ ] 工作台 UI 与 Playwright E2E 验证：左栏角标更新、灵动岛深链直达 `taskId + eventId`、键盘 `J/K/D/H/E/U/Z` 分诊零丢草稿、四级 `TargetPicker` 与预设胶囊、5 列看板拖拽排序，通过 `check-ui-authors`、`oxlint`（零私有定时器）与本次变更涉及的主题、密度和宽窄布局对照。
- [ ] 右轨 Agent Surface（`tasks_list` / `tasks_upsert` / `tasks_respond` / `tasks_dispatch`）与 `huhu tasks` CLI / `huhu skills get huhu-tasks` 全部端到端通过。

## 实现决定

- 在 `packages/contracts/src/kinds/task.ts` 直接升级 `TaskFrontmatterSchema` 至 `schema: 4`（零兼容，删除 `schema: 3` 与 `KINDS["task-run"]`）。
- 提醒计划与周期重复任务继续由 `plugins/automations` 统一调度，不在 `plugins/tasks` 内写私有周期定时器。
- 看板拖拽使用浮点 `sort_order` + 网络层相对邻居 `{ beforeId, afterId }` 锚点提交。

## 验证决定

- 真实入口：`plugins/tasks` 引擎单测、与 C1 `homecli.herdr` 契约集成测试、工作台组件测试、CLI/Agent Surface 单测与 Playwright E2E。
- 重要回归风险：删除旧 65 项能力中部分被其他插件或 E2E 测试引用的旧接口（如 `plugins/automations` 的任务扫描计划、`plugins/homecli` 的回执接口），需同批迁移全部消费者并运行相关回归。

## UI（适用时）

- [可操作原型](prototype/index.html)及[走查范围](prototype-review.md)已列出，涉及界面按用户确认的对应版本落地。

## 范围之外

- 不在 `plugins/tasks` 内重新实现 GitHub Issue 双向同步（现用渠道在本批由独立适配器接续，新增渠道另议）。
- 不实现多人团队 RBAC / 多租户工作区权限（Huhu 为个人 Vault 工作台）。

## 待决问题

- 请用户审核确认：① 首批双向接入 `TaskHubBridge` 的模块定为 `mail` + `notes` + `memory`，原 GitHub 同步从 `tasks` 内核彻底剥离；② `收件台` 默认同时显示「需你拍板（Agent 提问/交付/失败/插件动作卡/外来分诊）」与「今日与逾期个人 Todo」两个分组。

## 现状证据

- `plugins/tasks/huhu-plugin.json`：当前 65 项能力；`packages/contracts/src/kinds/task.ts`：当前 `TaskStatusSchema = open | completed` 与 `schema: 3`；观察于 `8a90cb28b`（2026-12-27）。
- `packages/workbench-app/src/workbench.tsx`（L216–L241 `openNotification`）：仅对 `automations` 与 `mail` 做深链，未处理 `tasks`；观察于 `8a90cb28b`（2026-12-27）。
- `packages/workbench/src/shell/ModuleRail.tsx`：已支持 `module.badge`；观察于 `8a90cb28b`（2026-12-27）。
