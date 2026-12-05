# #24 自动化中心原型走查与确认

## 入口与版本

- [打开自动化中心](prototype/index.html#plans)。可直接打开本地 HTML。完整地址为 `file:///home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/prototype/index.html#plans`。
- `prototype/` 含 19 个文件，SHA-256 为 `2bcb489c7590dd9aa84d35b144e68fef1f9fd0e70fc6e6e2a17f45c97f708d3c`。冻结快照和解压步骤见[批次版本](../2026-12-05-program-issues-21-24-25/program.md#原型版本与恢复)。
- 行为依据见 [#24 原始需求](source/issue-24.md#工作台与交互)、[规格](spec.md#工作台与来源视图)、[设计](design.md#默认值覆盖与策略)、[08 工作台票](tasks/08-workbench-ui-and-source-views.md) 与[批次计划](../2026-12-05-program-issues-21-24-25/program.md)。
- 外壳、数据表、筛选、控件和抽屉参照基线 `b391f0a6993dc616db1ba985c9532411cac8a6f2` 的 [AppShell](../../../../packages/workbench/src/shell/AppShell.tsx)、[PlanDirectory](../../../../plugins/automations/src/ui/PlanDirectory.tsx)、[DataTable](../../../../packages/ui/src/components/DataTable.tsx)、[SlideDrawer](../../../../packages/ui/src/components/SlideDrawer.tsx)、[Tasks 提醒](../../../../plugins/tasks/src/ui/TaskReminderPlans.tsx)、[Mail 草稿](../../../../plugins/mail/src/ui/MailComposer.tsx)、[Outbox](../../../../plugins/mail/src/ui/MailOutbox.tsx) 和 [#22 T3 原型](../../archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype/index.html)。本地复用 Vercel 浅深主题、Huhu 尺度 token、按钮样式、Geist 字体、Huhu 标记和 Lucide 路径，以及当前依赖 Croner 11.0.0 的浏览器发行文件。
- 已执行 Modern Web Guidance 的 search/retrieve，应用原生模态及语义表单、焦点和错误反馈、容器断点与文本节点渲染。Web 以 Baseline Widely available 为参考。本项目固定 Electron 44.9.1，其捆绑版本为 Chromium 152.0.7977.167。[Electron 发布记录](https://releases.electronjs.org/release/v44.9.1)

## #27 与 #24 共用的 T2 样例

| 入口 | 直接打开的本地地址 | 可见结果 |
| --- | --- | --- |
| [#24 Tasks 来源提醒](prototype/index.html#tasks/T2/reminders) | `file:///home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/prototype/index.html#tasks/T2/reminders` | T2「核对分类任务卡片」，直属分类 A/a1，标签「待审」，提醒时间 2026-12-05 16:30（Asia/Taipei），初始修订 r1。 |
| [#24 中心计划详情](prototype/index.html#plans/plan-task-t2) | `file:///home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/prototype/index.html#plans/plan-task-t2` | 用户创建的 `plan-task-t2`。按「打开来源任务」进入上方 Tasks 来源，从来源按「在自动化中管理」回到本计划。 |
| [#24 最近触发](prototype/index.html#history/occ-task-t2-01) | `file:///home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/prototype/index.html#history/occ-task-t2-01` | 打开 2026-12-04 16:30 的已发送提醒，效果链接返回 T2。 |

[#27 夹具](../2026-12-05-issue-27-task-tree-and-detail/prototype/model.js) 采用相同的任务 ID、计划 ID、时刻与初始修订。两份演示各自保存数据。#27 的 T2 来源同样支持「快捷改期」，任务正文草稿与计划修订分开。#24 内从来源改期后，中心可看到同一计划和递增的修订。F5 按当前片段定位并恢复初始数据，「原型场景 → 复位样例」则返回默认目录。继续保留[周会材料](prototype/index.html#tasks/task-weekly/reminders)和[复核发布清单](prototype/index.html#tasks/task-release/reminders)。

## 走查场景

每条从默认样例或「原型场景 → 复位样例」开始。CSS 位于 [workbench.css](prototype/workbench.css)，工作台行为位于 [workbench.js](prototype/workbench.js)，表单位于 [editor.js](prototype/editor.js)，共享模拟模型位于 [model.js](prototype/model.js)。

| 体验 | 操作与预期 | DOM、CSS 与行为定位 |
| --- | --- | --- |
| 目录、组合筛选与空态 | 选择「用户创建 → Tasks → 待办提醒」，搜索「核对」，T2 是唯一结果。搜索不存在的词，显示无匹配和清除入口。原型场景选「空 Vault」「读取失败」「Mail 从未启用」，分别看空库、加载失败及重试、从未启用说明。复查正常、只读、停用和失败的页签与筛选间无裸露的空值文字。 | `#plan-filters`、`#plan-master`、`.hu-data-table`、`.empty`，`syncFilters`、`matchesPlan`、`drawPlans`、`retryDirectory`。可选节点由 `domChildren` 过滤，见 `drawCenter` 和 `renderOccurrence`。 |
| 可调内置与全固定 | [默认扫描](prototype/index.html#plans/plan-scan) 从 15 改到 30 分钟，预览并保存。暂停计划，从「更多」恢复默认，确认频率回到 15 且仍暂停；恢复计划后看到下次时间。[知识索引](prototype/index.html#plans/plan-knowledge) 直接显示固定字段和原因。 | `#plan-detail`、`#edit-plan`、`.detail-block`、`.fixed-fields`，`renderPlanDetail`、`fixedField`、`restoreDefault`、`triggerInputs`。 |
| 动作、模板、观察与排期 | 新建选择「巡检资料」，出现对象、检查说明、提示等级。按日历或高级 cron 预览至多三次，先暂停保存，检查目录新行。选择「观察会话状态」时仅有间隔。模板「收件箱整理提醒」带入参数，放弃后列表无新记录。 | `#editor`、`#editor-form`、`#schedule-preview`、`.field-row`、`.preview-box`，`actions`、`chooseAction`、`parameterField`、`validateDraft`、`nextTimes`。 |
| 保存失败、冲突、丢响应 | 原型场景选「失败后可重试」后改 T2 排期，首轮失败保留输入，第二次可保存。选「过期修订」，编辑现有计划，比较原版、当前版和输入后再保存。选「写入后响应丢失」，核对原操作后只出现一次变更。默认扫描选「混入固定字段」时整次拒绝，频率和修订不动。 | `#editor-error`、`#save-plan`、`.conflict-box`、`.banner`，`saveDraft`、`conflictPanel`、`resolveConflict`。 |
| Tasks 双向投影 | 打开上表中的两个 T2 入口。从来源快捷改期，中心显示同一 ID、新时间和新修订，再从中心返回原任务。各自 F5，确认片段仍定位 T2 及其计划。周会材料可以添加提醒并模拟到期。设为任务完成后到期，记录跳过。 | `#source-view`、`#task-reminders`、`.source-card[data-plan-id][data-revision]`，`parseRoute`、`sourceHref`、`drawTask`、`sourceCard`、`sourceObjects`、`simulateDue`。 |
| Mail 投影、停用与版本变更 | [周报草稿](prototype/index.html#mail/draft-weekly) 与[中心发信计划](prototype/index.html#plans/plan-mail-weekly) 双向打开，改期后比对修订。勾选草稿 v8，中心显示原确认 v7 及需处理。模拟到期查看跳过，回 Mail 显式确认 v8，再查中心新修订。Mail 停用后重选「示例 Vault」，查看相同计划与修订，账户同步仍单列。 | `#source-view`、`#confirm-current-version`、`.source-card`、`.banner`，`drawMail`、`reconfirmVersion`、`planStatus`。 |
| 历史与运行 | [触发记录](prototype/index.html#history) 展开发布会话的 3 次无变化，打开明细看时刻与原因。[运行](prototype/index.html#runs) 查看派遣中的原生状态。[目标失败](prototype/index.html#history/occ-scan-failure) 显示无派遣回执。默认扫描确认立即运行后登记手动发生。删除用户计划后仍可通过历史查看冻结记录。 | `#activity-layout`、`#activity-filter`、`#activity-detail`、`.activity-fold`、`.effects`，`drawHistory`、`groupUnchanged`、`renderOccurrence`、`confirmRun`、`deletePlan`。 |
| 邮件受理、部分成功与待核实 | 周报计划立即运行前核对版本、账户和收件人，历史先显示已受理。模拟推进原投递后显示部分成功，确认只重试明确未投递收件人，保留原 `operationId`。[待核实](prototype/index.html#history/occ-mail-unknown) 回原 Outbox，核对后观察待核实原状态。模拟「周报超过发送窗口」可看到错过及无 Outbox 提交。 | `#confirmation`、`.source-card[data-operation-id]`、`.effects`，`addRun`、`advanceOutbox`、`outboxCard`、`retryRecipients`、`demoDueButton`。 |
| 只读、全局暂停与键盘窄屏 | 只读下查询详情、来源和历史，查看写入与运行限制。全局暂停与单计划暂停分别呈现。在 1280px、820px、819px、390px 核对布局。窄屏键盘打开左侧导航，Esc 回触发按钮。筛选 Tasks 后打开 T2，返回或 Esc 时保留行焦点、筛选和滚动。检查浅深模式、默认／紧凑／触摸密度。 | `#workbench`、`#navigation-drawer`、`#plan-layout[data-drill]`、`#back-to-plans`、`@container app-shell (inline-size < 820px)`、`[data-density]`，`rememberList`、`readRoute`、`returnToList`。 |

## 实际反馈与模拟边界

- 2026-12-05，Lead 首轮 Chromium 观察发现目录页页签和筛选之间出现 `nullnull`。已修复页头操作、状态条和发生详情的可选 DOM 写入。已在 Chromium 复查四个断点的默认页与 14 个直达页面，未见该占位文本。
- Lead 已在 Chromium 核对 `#tasks/T2/reminders` 的 T2、A/a1、#待审、16:30，操作「在自动化中管理」进入同一计划，直接刷新后仍定位 `plan-task-t2`。此项记录 Lead 的内部走查。
- worker 对 5 个 JS 文件执行 `node --check`，用项目 PostCSS 解析 5 个 CSS 文件，核对 16 个本地 HTML/CSS 资源引用、30 个唯一静态 ID、图标引用、T2 路由指向和目录指纹。
- 原型时钟固定在 2026-12-05 16:00（Asia/Taipei）。编辑、预览、计划及发生都使用内存夹具。真实 PlanService、权限、动作注册和停用、持久化和重启、时区/DST、领域幂等、SQLite 规模、通知、派遣和投递仍按 04、05、08、09 的产品验证入口核对。外观确认候选采用 Vercel 浅深模式。

**Lead 浏览器走查。** Chromium 158.0.8127.18 直接打开本地 HTML，覆盖筛选及空态、内置计划改为 30 分钟和暂停/恢复、新建计划及预览、T2 来源快捷改期后中心同步更新、Mail 从 v7 到 v8 重新确认、来源停用与只读、390px 抽屉和键盘返回。另在 360、819、820、1440 像素宽度检查首屏，并对确认记录中的 14 个片段逐个打开及刷新。脚本 `lead24.cjs`、`lead24-write.cjs`、`routes24.cjs` 和截图 `24-desktop.png`、`24-mobile.png` 均在 `temp/dev/issue27-batch-preview/`。

## 用户确认

2026-12-06，用户在四项批次的 Lead 会话中确认全部原型的设计与需求。已确认自动化中心、锁定字段、发生历史、Tasks 和 Mail 来源视图及宽窄屏操作。08 依此版本核对页面与导航。 [批次确认与指纹](../2026-12-05-program-issues-21-24-25/program.md#用户确认记录)
