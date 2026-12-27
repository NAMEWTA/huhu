# 需求简报：`plugins/tasks` 从零彻底重构——双向事务中枢（Work Hub / Omni-Inbox）× Issue × Todo × HomeCLI 四维多机指挥台（C4）

## 用户目标

遵循零历史兼容原则，将 `plugins/tasks` 从当前的“NextTodo 二值打卡壳 + 14 个碎裂 `dispatch*.ts` + 假评论框”彻底推倒重来，构建为 Huhu 工作台的 **双向插件事务总入口与人机指挥台（Bidirectional Work Hub）**：
1. **双向事务总入口（Bidirectional Work Hub / Omni-Inbox）**：不仅“谁都可以往这里推”（人类快捷记录、Mail、Memory、Automations、Versioning、External-MCP、HomeCLI、Notes、Webhook/MCP 外部系统），而且**用户在总入口卡片上直接点按钮或回复时，总入口能通过统一的 `TaskHubBridge` 反向驱动对应插件执行真实动作**（如发回邮件草稿、接纳/恢复记忆、批准定时终端命令、回答多机 Agent 提问、打开 Git 冲突），并支持其他插件反向订阅任务结案与交互事件！
2. **纯 Markdown 单一真相源 + 可重建 SQLite 派生缓存**：彻底解决“Markdown 与 SQLite 谁是真相源”的分裂问题——每条任务是一个自包含目录 `.huhu/tasks/items/<taskId>/`（`task.md` 规格正文 + 不可变纯追加 `thread/<uuidv7>-<kind>.md` 每条消息/提问/交付/回执都是独立 `.md` + 轻量 `inbox.json` 收件态），100% 人类可读、天然可 Git 无冲突合并；SQLite（`.huhu/cache/tasks/index.sqlite`）**严格降级为可随时删除重建的派生查询索引**，仅提供毫秒级查询、零 Cron 查询期 Snooze 与 DAG 索引。
3. **Todo × Issue × Inbox 三轴正交融合 + HomeCLI 四维多机指挥台**：轻任务 1 秒起手如 Todo List（含 `计划日`、`截止日` 与零 Cron `Snooze`）；复杂任务原地展开为完整 Issue（6 态、优先级、依赖 DAG、统一对话时间线、结构化提问卡与交付确认卡；Agent 永不替人关单）；深度对接 C1 `homecli.herdr`（常用预设胶囊一键直发 + 四级级联选择器 + 底栏唯一 `SmartComposer` 经 `tasks.respond`）。

## 来源与已有决定

| 来源 | 版本 / 时间 | 相关事实或用户决定 |
| --- | --- | --- |
| 用户 2026-12-27 需求与补充 | 2026-12-27 | 融合 Multica Issue/Inbox 理念彻底零兼容重构；明确「Markdown 作为唯一真相源、每条 Issue/消息/交付即独立 `.md` + SQLite 仅作可重建派生索引」以及「Tasks 作为工作台双向插件事务总入口（推送入站 + 卡片反向执行动作 + 事件订阅）」。 |
| 学习档案 `multica-issue-inbox-design` | `000001-2026-12-26-背景.md`、`000002-2026-12-26-问答.md`、`000003-2026-12-27-问答.md` | 深度拆解 Multica Issue×Inbox 架构（Turn Settlement、零 Cron 查询期 Snooze、`settled_at` 结清、`workflow_step` 防旧 Run 覆写、8s 撤销 `suppress_run`）、诊断 Huhu 旧 `plugins/tasks` 7 大病灶，并给出四位一体 Clean-Slate 完整构造蓝图。 |
| Multica 参考源码 | `D:\Document\code\multica` (`main` @ `62f5ebd49`) | `server/internal/{issuestatus,issueworkflow,inbox,inboxread}`、`notification_turn_settlement.go`、`packages/core/*`、`packages/views/inbox/*`。 |
| Huhu 规范 | `AGENTS.md` + `design-system.md` | 零兼容直接替换；Node 24 原生 `node:sqlite STRICT`；零私有业务周期定时器（过 `oxlint` `huhu-scheduling`）；严守 CSS `@layer` 与具名控件规范。 |

正式行为规格：[spec.md](spec.md) · 架构设计：[design.md](design.md) · 实施计划：[plan.md](plan.md)

## 当前事实（观察于 `integrate/workbench-completion-20261226` @ `8a90cb28b`，2026-12-27）

- `plugins/tasks` 现有 151 源文件、65 项能力，存在 7 大结构病灶：
  1. 二值 `open | completed` 缺乏优先级与人机协作态，倒逼出 10 个 `dispatch*.ts`（~4,400 LOC）与 7 套互相翻译的重叠状态枚举；
  2. `receipt-inbox.ts` 只是内部传输缓冲而非用户收件箱，`tasks.attention` 为死代码，列表对所有运行态均显示灰色万金油 `已派发`，原生提问不写入 `task.comments` 导致列表红点为 0，顶部灵动岛 `openNotification` 对 `module === "tasks"` 无法深链；
  3. 详情页被 912 行 `TaskEditor.tsx` 霸屏、CLI 下拉画在工作目录上方却先被禁用、所有运行卡默认折叠、底部 `CommentComposer` 仅记本地笔记不触发 Agent；
  4. 回答与续跑脑裂为 `native-replies.ts` vs `dispatch-continuations.ts` 两套存储；
  5. `<comments>` XML 内联写进任务 `.md` 导致编辑冲突、O(N) 磁盘扫描与 1,076 行 `task-deletion*.ts` 崩溃恢复状态机；
  6. 硬编码 `github-sources.ts`（568 行）与 `result-delivery.ts`（377 行），且生产代码中混有 `HUHU_E2E_TASK_RECEIPT_ACK_GATE` 测试钩子与废弃契约 `KINDS["task-run"]`。

## 范围与非目标

- **在范围内**：
  1. 彻底删除旧 schema 3 读写、内联 `<comments>` XML、10 个 `dispatch*.ts`、`native-replies.ts`、`receipt-inbox.ts`、1,076 行 `task-deletion*.ts`、`journal-index.ts`、`github-sources.ts`、`result-delivery.ts`、死契约 `KINDS["task-run"]`、912 行 `TaskEditor.tsx` 与断联 `CommentComposer`。
  2. 落地 **纯文本 Markdown 单一真相源**（`.huhu/tasks/items/<taskId>/{task.md, thread/<uuidv7>-<kind>.md, inbox.json}`）+ **可随时删掉重建的 SQLite 派生缓存**（`.huhu/cache/tasks/index.sqlite`，Node 24 `node:sqlite STRICT`）+ 单机在途运行态（`.huhu/runtime/<machineId>/tasks/runtime.sqlite`）。
  3. 落地 **双向插件事务总线 `TaskHubBridge`**（`tasks.hub.ingest` 推入带交互动作按钮的卡片 + `tasks.hub.registerActionHandler` 卡片点按/回复反向回调目标插件执行并沉淀回执 `.md` + `tasks.hub.subscribe` 结案事件广播）、融合 Inbox 引擎（Turn Settlement、零 Cron 查询期 Snooze、`actedAt` 结清/归档）与精简 6 态 `RunCoordinator` + 唯一 `tasks.respond`（对接 C1 `homecli.herdr`）。
  4. 落地 Outcome-First 指挥台 UI（`OmniCaptureBar`、4 入口左栏、展开式时间线、`SmartComposer`、四级 `TargetPicker` + 常用预设胶囊、5 列 `TaskBoardView`、键盘分诊 `J/K/D/H/E/U/Z` + 8s 撤销），打通 `ModuleRail.badge`、顶部灵动岛深链、`HomeWidget` 以及 C2 `Agent Surface` 与 `huhu tasks` CLI。
- **不在范围内**：
  - 不在 `plugins/tasks` 内核保留任何 GitHub 专用同步代码（抽离为 `TaskHubBridge` 双向扩展总线，由 `plugins/mail`、`plugins/notes`、`plugins/memory` 或独立渠道插件按需接入）。
  - 不写旧 schema 3 任务文件自动迁移器。

## 成功条件

- `plugins/tasks` 当前声明 65 项能力，预计重组为约 42 个核心文件和约 22 个入口。以保留行为和调用方逐项验收；删除与断依赖可从中断恢复，重建后无孤儿。
- 删掉 `.huhu/cache/tasks/index.sqlite` 后重启 Engine，100% 从 `.huhu/tasks/` 纯文本 Markdown 确定性无损重建；两台机器通过 Git 同步各自追加的 `thread/*.md` 零冲突合并。
- 从快捷键建 Todo、各插件经 `TaskHubBridge` 推送带动作卡片进总入口、在卡片上直接触发目标插件执行动作、四维选机派发多机 Agent、到按 `D` 确认完成触发下游 `memory` 订阅沉淀经验，全闭环在一屏零割裂完成。

## 待决问题

- `TaskHubBridge` 首批随本 Change 直接接入 `plugins/mail`（邮件推入 + 卡片一键回邮/存草稿）、`plugins/notes`（笔记行动项转待办）与 `plugins/memory`（订阅 `task.completed` 沉淀长期记忆 + 推送提取故障/睡眠冲突卡片）；原有 GitHub 同步和结果交付在本批由独立适配器按同一 `TaskHubBridge` 接入，不混入 `plugins/tasks` 内核。
