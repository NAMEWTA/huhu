# 架构设计：`plugins/tasks` 双向事务中枢（Work Hub / Omni-Inbox）× Issue × Todo × HomeCLI 四维多机指挥台（C4）

[总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

本轮仅规划。页面与状态定位以走查记录为准，未确认的界面不进入实施。

## 问题

现有 `plugins/tasks` 将分布式 Agent 派发硬塞进 NextTodo 二值勾选壳，导致状态机爆炸（7 套重叠状态）、收件反馈全链路失明（列表恒显 `已派发`、提问 0 红点、灵动岛不深链）、详情页表单霸屏与假评论框陷阱、回答与续跑双表脑裂、内联 `<comments>` 触发 O(N) 磁盘扫描与 1,076 行删除状态机。

个人优先的 Huhu 工作台需要把「万物入站（Omni-Inbox）」、「Todo 时间排期」、「Issue 协作工单」与「HomeCLI 多机派发」融为**单一领域实体 `Task` 及其三条正交轴**，同时严格遵守：
1. 所有多机与 Agent CLI 操作统一委托给 C1 `homecli.herdr`（`HomecliExecutionService`）；
2. 零私有业务周期定时器（靠查询期表达式索引实现零 Cron Snooze，靠 `plugins/automations` 承接提醒与周期任务）；
3. 零外部渠道硬编码（靠 `TaskHubBridge` 双向事务总线扩展点解耦）；
4. 零历史兼容直接替换，使用 Node 24 原生 `node:sqlite STRICT`。

## 用法（调用者视角）

### 用法 1：任意插件通过双向总线 `TaskHubBridge` 推入带交互动作的卡片，并承接用户反向执行回调

```ts
import type { TaskHubBridge } from "@huhu/contracts";

api.useService<TaskHubBridge>("tasks.hub", (hub) => {
  // 1. 双向回调注册：用户在 Tasks 总入口卡片点按钮或回复时，反向驱动本插件执行真实动作
  hub.registerActionHandler("mail", async (ctx, req) => {
    // req = { taskId, eventId, actionId: "reply_draft" | "reply_send", inputText?, externalRef, intentKey }
    const receipt = await mailService.createReplyDraft(req.externalRef, req.inputText ?? "", req.intentKey);
    return {
      ok: true,
      summary: `已生成回复草稿（收件人：${receipt.to}）`,
      settleInbox: true, // 自动结清该条收件待办
      openLink: { module: "mail", id: receipt.draftId },
    };
  });

  // 2. 推入总入口（可附带声明式交互按钮，用户不用跳离 Tasks 就能直接处置！）
  await hub.ingest({
    op: "capture",
    dedupeKey: `mail:${accountId}:${messageId}`,
    title: `回复邮件：${subject}`,
    body: excerptWithLinks,
    origin: { kind: "plugin:mail", ref: messageId, label: `来自邮件 · ${sender}` },
    actions: [
      { actionId: "reply_draft", pluginId: "mail", label: "生成回邮草稿", requiresInput: true },
      { actionId: "open_source", pluginId: "mail", label: "打开原邮件 ↗", style: "secondary" },
    ],
  });
});

// 3. 反向订阅总入口事件：例如 plugins/memory 订阅任务结案，自动沉淀长期记忆
api.useService<TaskHubBridge>("tasks.hub", (hub) => {
  hub.subscribe((event) => {
    if (event.type === "task.completed") void memoryFormation.enqueueTaskOutcome(event.taskId);
  });
});
```

### 用法 2：人类或 Agent 通过唯一入口 `tasks.respond` 互动（彻底消灭假评论框与回答脑裂）

```ts
// 前端底栏 SmartComposer 与 CLI `huhu tasks respond` 调同一个接口：
await tasks.respond({
  taskId: "tsk_019b...",
  intent: "auto", // "auto" | "answer" | "steer" | "continue" | "new_session" | "note_only"
  body: "采用方案 2，仅软归档保留审计，并顺便补一条单测",
  optionIndex: 2, // 回答结构化提问卡时携带
  targetOverride: optionalFourDimTarget,
  intentKey: "ik_resp_01",
});
// 后端自动：
// 1. 记录 actedAt（派发前时间戳）；
// 2. 按任务上下文经 C1 homecli.herdr.respond 自动路由（native_deferred 问答 / running Steer / 续接会话）；
// 3. 写入统一 task_events，按 actedAt 自动结清(settled_at)或归档旧 task_inbox 项（保护未答提问）；
// 4. 任务从 Needs me 丝滑切入 Working！
```

### 用法 3：各领域插件统一接入场景矩阵（全工作台一个总入口）

| 来源插件 | 推入总入口的典型事项（Inbound） | 用户在 Tasks 卡片上直接执行的反向动作（Action Callback） | 反向订阅（Outbound） |
| --- | --- | --- | --- |
| **`mail`** | 重要/待回复邮件转入 | 直接输入回复点「存草稿 / 发送」、一键跳转原邮件 | 接收交付结果生成回邮草稿 |
| **`memory`** | 长期记忆提取故障、睡眠冲突确认、重要候选事实 | 一键「接纳记忆 / 恢复睡眠归档 / 重试提取」 | 订阅 `task.completed` 沉淀长期记忆 |
| **`homecli`** | 多机 Agent 提问卡、阶段交付、运行失败 | 选方案 `1–9` 回答、底部直接 Steer 追问、一键跳终端 | 同步终端手动接管状态 |
| **`automations`** | 固定终端命令待审批、计划执行失败 | 桌面端一键「批准终端命令 / 立即重试」 | 订阅任务状态驱动下游计划 |
| **`versioning`** | Git 同步冲突或推送受阻 | 一键「打开冲突解决 ↗ / 重试推送」 | — |
| **`notes`** | 笔记行动项 / 批注转办 | 一键跳回原笔记与锚点 | — |

## 形态

### 三轴正交模型

1. **轴 1 · 6 态任务生命周期（Issue）**：`triage`（外来待分诊）→ `todo` → `in_progress` → `in_review`（待我确认）→ `done`（**铁律：仅人可关，Agent 永不标 `done`**）| `cancelled`（留档不物理删）。
2. **轴 2 · 3 维时间语义（Todo）**：`scheduledDate`（计划哪天做，进今日清单）、`dueDate`（硬截止日 + 依赖链 `effectiveDue` 反向推导）、`snoozedUntil`（收件延后唤醒，纯查询期零 Cron）。
3. **轴 3 · 融合注意力分区（Inbox）**：`Needs me`（未归档未休眠收件项 + 今日/逾期个人待办）· `Working`（多机排队/运行中 Agent）· `Snoozed`（延后项）· `Archived`（保留已读态与评论锚点）。

### 存储架构：Markdown 单一真相源 + 可重建 SQLite 派生缓存（彻底解决“MD 与 SQLite 兼容”问题）

**核心设计原则（对齐 Huhu Vault 基因与 `packages/vault/src/index/search.ts` 同款模式）**：
> **所有持久化业务事实 = 100% 人类可读纯文本 Markdown/JSON（位于 `<vault>/.huhu/tasks/`）；SQLite（位于 `<vault>/.huhu/cache/tasks/index.sqlite`）严格只是“可随时删掉、100% 确定性重建的派生查询索引”！** 两者不存在双写分裂或谁覆盖谁的兼容矛盾——**写入先落盘 Markdown 文件，再同步投影进派生索引；若外部（Git Pull / 编辑器）改了 Markdown 文件，增量同步器按 `(path, mtime/hash)` 自动刷入索引；哪怕把 `index.sqlite` 整个删了，重启 Engine 也能从 `.huhu/tasks/` 毫发无损重建！**

```text
<vault>/.huhu/tasks/                           # 【唯一持久化真相源 · 100% 纯文本 · 天然可 Git 无冲突同步】
├── folders.json                               # 分类目录树（稳定 folderId + 层级 + 色位）
├── presets.json                               # 常用多机执行预设（本机·huhu·Codex 等）
└── items/
    └── <taskId>/                              # 每条 Task 独立自包含目录（删任务 = 删一个目录，告别千行删除状态机！）
        ├── task.md                            # 规格正文 + 核心 Frontmatter（schema:4、6态、priority、assignee、scheduledDate、dueDate、prerequisiteIds、origin、dedupeKey）
        ├── inbox.json                         # 该任务轻量收件关注态（readAt/settledAt/archivedAt/snoozedUntil/returnedAt；点已读/延后绝不脏污 task.md！）
        └── thread/                            # 【每条消息/提问/交付/外部推送/动作回执 = 一个不可变纯追加 .md 文件！】
            ├── 019b...-comment.md             # YAML frontmatter(kind/actor/parentId/createdAt) + Markdown 正文
            ├── 019b...-question.md            # 结构化提问卡（frontmatter 含 options/requestId/mode）+ 问题正文
            ├── 019b...-answer.md              # 人类回答（parentId 指向上条 question）
            ├── 019b...-result.md              # Agent 最终交付摘要 + [[产物双链]] + 快捷动作 actions
            └── 019b...-action_receipt.md      # 反向回调 mail/memory/automations 执行动作后的真实回执

<vault>/.huhu/cache/tasks/index.sqlite         # 【纯派生只读查询缓存 · Node 24 node:sqlite STRICT · 不进 Git · 删掉可全量重建】
                                               # 投影表：tasks_index · task_edges · task_events_index · task_inbox_index · tasks_fts
                                               # 作用：毫秒级 Needs me/Working/Snoozed/Archived 过滤排序、零 Cron Snooze 表达式索引、DAG 环检测与 effectiveDue、dedupeKey 查重与 FTS5！

<vault>/.huhu/runtime/<machineId>/tasks/
└── runtime.sqlite                             # 【单机瞬时运行态 · 不进 Git】
                                               # 仅存本机正在执行中的 task_runs（6态、bound_status、dispatchId 幂等对账、中间 progress 与心跳），
                                               # 运行到达真实里程碑（question/result/failed）后才沉淀为不可变 thread/<uuidv7>-<kind>.md！
```

**为什么这是比“纯扫 MD 文件”和“SQLite 做主库”都更优的架构？**
1. **为什么不能“连缓存都不要、只扫纯 MD 文件”？** 当积累到 1,000 条任务 + 10,000 条 `thread/*.md` 时，每次渲染 `Needs me` 列表、算 `ModuleRail` 红点、执行零 Cron `snoozed_until <= now()`、查 `dedupeKey` 重入或算全图 DAG `effectiveDue` 都现场扫 11,000 个小文件（尤其在 Windows NTFS 上）会飙到数百毫秒乃至秒级卡顿；加上可重建的 `index.sqlite` 缓存后全部降回 **< 2ms**，体验瞬间丝滑。
2. **为什么不能“把讨论/结果/Inbox 主存塞进二进制 SQLite”？** 二进制 SQLite 无法在 Git 同步中自动合并，跨 Mac/Windows 同步会丢讨论或冲突；拆成“每条消息一个不可变 `thread/<uuidv7>-<kind>.md`”后，两台电脑或两个 Agent 并发追加不同消息 **Git 合并 0 冲突**，且外部 AI CLI 直接用 `cat`/`grep` 就能读到每条任务的完整来龙去脉！
3. **编辑冲突彻底归零**：`task.md`（规格）、`thread/*.md`（不可变追加消息）、`inbox.json`（轻量阅读/休眠态）三者物理分文件，你正在改 `task.md` 时 Agent 写回 `thread/019b...-result.md` 或你点「标为已读/延后」改 `inbox.json`，**三方互不覆盖、彻底消灭旧版 912 行三路合并编辑器！**

### 精简目标目录结构（151 文件 / 65 能力 → ~42 文件 / ~22 能力）

```text
plugins/tasks/src/
├── shared/{types,dag,snooze,undo-stack}.ts
├── engine/
│   ├── index.ts              # 装配 ~22 项左轨能力 + 导出 tasks.hub (TaskHubBridge) 双向服务
│   ├── task-files.ts         # .huhu/tasks/items/<id>/{task.md, thread/*.md, inbox.json} 纯文本真相读写器
│   ├── index-cache.ts        # .huhu/cache/tasks/index.sqlite（可随时删除重建的增量派生索引 + FTS5 + 零 Cron Snooze 索引）
│   ├── runtime-store.ts      # .huhu/runtime/<machineId>/tasks/runtime.sqlite（本机在途 task_runs、bound_status 与幂等对账）
│   ├── task-service.ts       # CRUD / 6 态流转 / willStartRun / 批量与相对邻居拖拽排序
│   ├── hub-bridge.ts         # 双向事务总线 TaskHubBridge（ingest 推入 / registerActionHandler 反向动作执行 / subscribe 事件广播）
│   ├── inbox-engine.ts       # Turn Settlement、零 Cron 查询期 Snooze、actedAt 结清/归档、Needs me 统计
│   ├── run-coordinator.ts    # 对接 C1 homecli.herdr 的单一 6 态协调器与 bound_status 守卫
│   ├── respond-service.ts    # 唯一续跑入口 tasks.respond
│   ├── folders-deps.ts       # 分类树与依赖 DAG（写真相 + 同步缓存）
│   ├── presets.ts            # 多机常用预设胶囊
│   └── automations-bridge.ts # 对接 plugins/automations 提醒与定时计划
└── ui/                       # OmniCaptureBar / TasksNav(4入口) / InboxWorkbench / TaskBoardView /
                              # TaskListView / TaskGraphView / TaskCalendar / TaskDetailConsole /
                              # TimelineStream(含可交互插件动作卡) / SmartComposer / TargetPicker(4级) /
                              # SnoozePopover / TaskPropertiesDrawer / HomeWidget
```

## 综合决策

- **为何合并 Todo + Issue + Inbox 为单一对象 `Task`，而不是像 Multica 拆成两个独立一级模块？**
  - Huhu 是以个人为中心的本地工作台，个人待办与 Agent 踢回来的确认项本质是同一张事务卡在不同阶段的角色切换；合一后通过「收件台（默认）+ 任务板（List/Board/Graph）+ 日历 + 分类空间」4 入口一屏闭环，既消除跨模块横跳又保持轻 Todo 1 秒录入体验。
- **为何用「常用预设胶囊 + 四级级联 `TargetPicker`」处理 HomeCLI 多机派发？**
  - 纯 4 级下拉每次派发点 4 下太慢；纯静态抽象 Agent 名片又隐藏了多机物理路径与现有会话续接能力。双轨设计让 80% 场景 1 键直发，20% 精细场景精确掌控 `主机 × Space/Worktree × CLI/模型 × 会话`。

## 接受的权衡

- **我们接受一次性废弃旧 schema 3 任务文件与 `<comments>` 内联 XML（零兼容）**，换取彻底删除 912 行冲突合并编辑器、1,076 行删除恢复状态机与 3 套 `fs.watch` 磁盘扫描。
- 现有 GitHub 11 项和邮件 2 项随 `TaskHubBridge` 切换，按[渠道与能力清单](capabilities.md)接续来源、回复、核实及回读。来源端负责业务权限。
- **我们接受每条持久化消息/提问/交付单独落盘为不可变 `.md` 文件（`.huhu/tasks/items/<taskId>/thread/<uuidv7>-<kind>.md`），并用 `.huhu/cache/tasks/index.sqlite` 做纯派生加速缓存**，放弃把讨论主存塞进二进制 SQLite，换取 100% 本地开放文件夹真相源、Git 多机零冲突合并、外部 AI CLI 原生可读与零数据库损坏风险。
- **我们接受在 `TaskHubBridge` 中由目标插件自行持有业务执行逻辑，Tasks 仅做路由、幂等键透传与回执沉淀**，换取彻底零硬编码且支持任意内置/外部插件双向接入总入口。

## 考虑过的替代方案

1. **纯扫 Markdown 文件、完全不用 SQLite 缓存**
   - **拒绝理由**：当 Vault 累积上千条任务与上万条 `thread/*.md` 消息时，无派生索引会在 Windows NTFS 上引发数百毫秒到秒级的列表/红点/Snooze 扫描卡顿；加入可随时删掉重建的 `.huhu/cache/tasks/index.sqlite` 既 100% 守住纯 Markdown 真相源，又换回 `< 2ms` 查询速度。
2. **以二进制 SQLite 作为讨论与收件主库（Markdown 仅存规格）**
   - **拒绝理由**：破坏 Huhu 的纯文本开放文件夹原则，在多端 Git 同步时会导致讨论历史与 Agent 交付结果丢失或二进制冲突。
3. **保留旧 Markdown 内联 `<comments>`，仅在上面加一层只读内存索引和 Inbox 视图**
   - **拒绝理由**：Agent 每次写结果/提问都会改写主 `.md` 触发文件修订冲突，无法根治 912 行编辑器冲突合并、1,076 行删除恢复机和回答脑裂。
4. **照搬 Multica 另建独立的 `plugins/inbox` 全局收件箱插件**
   - **拒绝理由**：用户明确要打造一个统一的双向事务总入口；把融合收件台作为 `plugins/tasks` 默认首页并通过 `TaskHubBridge` 双向连接全部插件，最贴合个人工作台直觉。

## 开放问题与风险

- **前端 UI 体量与原型对齐**：C4 包含重设计的收件台、Outcome-First 指挥台、四级 `TargetPicker` 与 5 列看板，T04 依赖对应的界面确认，见[走查记录](prototype-review.md)。
- **多机离线排队语义**：当选定的远端主机暂时离线且 `autoStart=true` 时，任务进入 `queued`（显示“等待主机 `<name>` 上线”）并在主机重连事件触发时经 `willStartRun` 自动领单，需在 T02 与 C1 `homecli.herdr` 联调验证防重复派发。

## 实施交接

01 建立文件与索引，02 等 C1.05 的会话接口，03 接收件和派发回执，04 等 C0.11 侧栏位置。05 另取 C2.05 与 C3.04，在同一整合差异中接入深链、渠道和领域命令。[能力对照](capabilities.md)列出 65 项现有行为与调用方。

[本模块计划](plan.md)与[总编排](../2026-12-27-huhu-next-architecture-program/plan.md)给出直接依赖和验证选项。[原型](prototype/index.html)对应的[走查记录](prototype-review.md)列出候选范围。本轮只准备这些材料。

## HomeCLI 运行关联

沿用 C1.05 的受控执行和 `inspect`，C4.02 维护原运行、问题与停止的身份。C4.03 以问题发生标识对齐收件事件，原生答复尚未核实时保留“待核对”。即使两个入口的 `intentKey` 不同，也必须由同一原问题的写入方检查是否仍未解决，已在途者先返回原状态。C4.04 保留可定位的运行卡。C4.05 仅在接入 C1.07 后把[显式协作选项](spec.md#一次业务运行关联一个协作主题)接到受控新会话，测试样本与其他模式分开。

`topicId` 是定位信息，引用失效后仍可读业务时间线。禁止 Tasks 读共享根、写 manifest 或按树形推断参与权限。由 HomeCLI 维护实际终端与派发，Tasks 保持业务决策和已核实的结果。C3 不反向查询 worker 目录。
