# 批次决定

2026-12-02 审查首批三个 Change 时作出的跨 Change 决定；2026-12-03 按用户要求将第四个 Change（`2026-12-03-homecli-persistent-spaces`）编排为阶段三并补充对应决定。B 系列由 Lead 按已授权范围决定，Q 系列是用户的决定或待决项。成员文档只链接这里，不另存一份。[批次计划](program.md)

## 已决定

原 B3、B4、B6 安排的是效率 Change 与另两个 Change 交错开工时的先后。Q2 答复把效率 Change 整体移到最后，这三条失去前提，已删除。

<a id="b1"></a>
### B1　Tasks 的布局归 Tasks，动效原语归动效 Change

宽窄断点、栏数和列表业务排序以 tasks-nexttodo 为准：≥980 三栏，680–979 左树加列表/详情切换，<680 单栏。820px 只用于 Inbox。Tasks 按[全工作台适用规则](../feature_2026-12-02-workbench-interaction-motion/spec.md#全工作台适用规则)采用动效，调用动效 Change 交付的 `packages/ui` 原语，不另写一套。落点见 [Tasks 界面映射](../feature_2026-12-02-tasks-nexttodo/design.md#动效)，演示见 Tasks 原型 v2。

<a id="b2"></a>
### B2　删除确认组件只有一个写者

SystemDeleteDialog 的呈现、焦点和二次确认由 mo03 修改。tasks-nexttodo 06 的分类删除和批量删除只调用它的现有接口，逐项结果仍按系统删除回执处理。两者可以并行，整合时用 nx06 的场景回归。

<a id="b5"></a>
### B5　效率优化不能改变转场

效率 Change 引入模块懒激活等优化时，图标展开等转场照常播放，不等待 `import()`，模块代码未就绪时显示加载态，首次反馈仍守住 P95 ≤ 100ms。这是 [ef D12](../refactor_2026-12-01-whole-project-efficiency/decisions.md) 的一个具体情形，由 ef08 和 ef21 验证。

<a id="b7"></a>
### B7　在阶段一提交上重做清点与证明差集

tasks-nexttodo 新增 `tasks.folders.*`、`tasks.dependencies.*` 和批量写入口。ef01 的清单与 ef20 的差集要在阶段一提交上重跑 `inventory.mjs`，作为新分母。不变量登记表新增两项，由 ef20 出证据：

- **T2**：同一 Vault 中 A→B 与 B→A 并发至多一个提交，任何时刻依赖图无环、无孤儿边（来源 nx S3/S7）；
- **T3**：一份执行输入在前置重开、`startAt` 未到或配置失效时不会首发；同一 `dispatchId` 至多投递一次（来源 nx S5、ef T1）。

<a id="b8"></a>
### B8　关系图沿用上游的 React Flow 与 ELK

NextTodo 固定提交 `6d9f9316` 的关系图依赖 `@xyflow/react` 12.12.0 和 `elkjs` 0.12.1，ELK 在 worker 中排版。按仓库复用顺序直接移植，不自写布局，也不另引入其他图库。两者只在打开关系图时按需加载。它们属于效率 Change 的基线内容，不得移除或换成降级渲染（ef D12）。

<a id="b9"></a>
### B9　阶段三在阶段二基线上独立推进，承接已有原语与优化，不重算阶段二结算

`2026-12-03-homecli-persistent-spaces`（阶段三）必须等阶段二候选验收通过（X4）后再以该提交为基线启动，避免与阶段一 `mo10`（`HomecliModule.tsx`、SSH、Versioning 交互接入）和阶段二 `ef12`／`ef16`（`sessions.ts`、`terminal-bridge.ts`、`managed-history.ts`）并行修改同一批文件产生冲突。

- **承接而不回退：** 阶段三实施 `hc01–hc10` 时，直接复用阶段一交付的 `packages/ui` 交互原语与终端保活，保留阶段二已验证的引擎点查与释放优化；`hc09`／`hc10` 接入 Notes、SSH、Versioning 时按未发布阶段规则一次替换旧平铺实现，同时保全各插件专有业务操作。
- **不组合、不重算结算：** 按用户 [Q5](#q5) 指示，阶段三不与前两阶段交叉开发，不额外编排跨 Change 组合业务场景，也不要求在阶段三完成后重跑阶段二 `whole-project-efficiency` 的基准采样与倍率结算。阶段一、二原有验收与效率结算保持有效；阶段三以自身整合票 `hc08`（A1–A18，含 A8 既有入口核对）和最终候选全量套件确认零回归。

## 用户答复

<a id="q2"></a>
### Q2　效率 Change 怎样结算功能成本 —— 已答复

> 效率这个change的基线可以最后开始实现，当另外两个change实现完成之后，就以这两个change实现完成之后的作为基线进行实施。关系图和动效都不能砍掉。效率change的目标是以不破坏系统项目的UI UX 布局 交互 逻辑 功能这些为前提的情况下进行的效率优化。如果改动了砍掉了动画 关系图 渲染 动效，那是绝对不允许的，请你调整优化 效率change

**结果。** 效率 Change 排到阶段二，正式基线取阶段一提交（[ef D10](../refactor_2026-12-01-whole-project-efficiency/decisions.md)）。之前的诊断和 `d210277e` 的四处优化保留为前期证据，它们的收益已包含在新基线中，不计入总倍数。动画、动效、关系图、渲染和任何可见交互都不能删减或削弱（[ef D12](../refactor_2026-12-01-whole-project-efficiency/decisions.md)），最终候选要重放另两个 Change 的视觉与动效验收作为等价证据。审查时推荐的「分账」方案被这一答复替代。

<a id="q3"></a>
### Q3　新建和筛选的弹出方式与动效范围 —— 已答复

> Q3 动效是针对所有的，但是注意，新增和筛选我更加倾向于中间弹出，而不是底部抽屉。

**结果。** 动效 Change 的 05 由底部抽屉改为居中弹窗，取消下拖关闭。16 项按[全工作台适用规则](../feature_2026-12-02-workbench-interaction-motion/spec.md#全工作台适用规则)覆盖全部模块，并新增接入票 08–10，整合票改号为 11。Tasks 由 tasks-nexttodo 采用。两份原型均已更新到 v2。

<a id="q1"></a>
### Q1　两份原型 v2 是否确认 —— 已答复

> 两份 V2 确认；Q4 按你的推荐

**结果。** 2026-12-02 确认 [Tasks 原型 v2](../feature_2026-12-02-tasks-nexttodo/prototype/index.html)（指纹 `022fdffd…`）和[动效原型 v2](../feature_2026-12-02-workbench-interaction-motion/prototype/index.html)（指纹 `05a7806c…`），原话已记入两份走查记录（[Tasks](../feature_2026-12-02-tasks-nexttodo/prototype-review.md)、[动效](../feature_2026-12-02-workbench-interaction-motion/prototype-review.md)）。tasks-nexttodo 的界面票与动效 01–10 解除阻塞，以这两个版本为可见行为依据。

<a id="q4"></a>
### Q4　Tasks 任务行的触屏滑动怎样做 —— 已答复，方案 A

> 两份 V2 确认；Q4 按你的推荐

**冲突。** NextTodo 原件的任务行只在触屏上滑动，左、右两侧可以各自设为「完成」或「删除」，默认都不设；滑过 90px 直接执行，删除可以撤销（[rows.tsx](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/views/rows.tsx)、[ListSettings.tsx](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/views/ListSettings.tsx)）。动效规格 13 则要求左滑只揭示删除，删除必须经过居中确认，因为 Huhu 的删除进入系统回收站。

| 方案 | 做法 | 代价 |
| --- | --- | --- |
| **A（推荐，原型 v2 已按此实现）** | 左滑只揭示删除，再确认（与全部模块一致）；右滑超过 90px 完成，带完成圆圈同样的 5 秒撤销；不设开关，默认开启 | 和原件相比少了「每台设备自选左右动作」的设置项 |
| B 照搬原件 | 左右动作可在设置中选，默认都不设，滑过即执行 | 删除会绕开确认，和其他模块的 13 不一致 |
| C 只做 13 | 只有左滑揭示删除，不做右滑完成 | 丢掉原件的快速完成手势 |

**结果。** 采用 A：左滑只揭示删除，经 SystemDeleteDialog 确认；右滑超过 90px 完成，5 秒内可撤销；只在触屏或粗指针下生效，不设开关。写入 [Tasks 规格 S4「触屏行手势」](../feature_2026-12-02-tasks-nexttodo/spec.md)，由 [nx04](../feature_2026-12-02-tasks-nexttodo/tasks/04-next-workspace.md) 实现与验收。

<a id="q5"></a>
### Q5　纳入 Home CLI 持久 Space 作为最后一个 Change（无需组合） —— 已答复

> 将 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces` 作为 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program` 的最后一个 change，无需组合，排在已有的 change 和开发之后编排进去。

**结果。** 2026-12-03 将 [homecli-persistent-spaces](../feature_2026-12-03-homecli-persistent-spaces/plan.md)（`hc01–hc10`，其中 `hc08` 为本 Change 整合验收）增补为批次**阶段三**，严格排在阶段一（`nx`、`mo`）与阶段二（`ef`）及两者在途开发与验收全部完成之后执行（X4，见 [批次计划](program.md) 与 [B9](#b9)）。不改动前两阶段的顺序、基线与效率结算，不增设跨 Change 组合验收场景。

<a id="q6"></a>
### Q6　Home CLI 持久 Space 原型 v5 是否确认 —— 已答复

> 原型确认

**结果。** 2026-12-03 确认 [Home CLI 持久 Space 原型 v5](../feature_2026-12-03-homecli-persistent-spaces/prototype/index.html)（全部 13 个本地文件，目录 SHA-256 `fd8aa7a87fe9d71480f00c10b0bf49c6f592b3a4deacf0af00b65ad19aa07c6a`），原话已记入[走查记录](../feature_2026-12-03-homecli-persistent-spaces/prototype-review.md#用户确认)。`hc01–hc10` 的界面实现与 Linux 视觉对照验收均以该版本为可见行为依据，实现与原型不一致时先改实现；阶段三现仅等待代码基线 X4（阶段二 `ef21` 验收签收）。

## 待用户决定

当前没有。
