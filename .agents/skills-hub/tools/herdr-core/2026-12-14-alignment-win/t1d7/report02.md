# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d7
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\report02.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\05-tasks.md（同名报告尚未建立，由 Lead 维护）
- 执行结果 — done（U05 实施交回，待 Lead 验收）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui
- 分支 — alignment/ui
- 派工基准 — 88a325f675b2e1e4b2792272fe112e66bbd129f6（U03 保留）
- 实际父提交 — 9ba8deaa934435fd0d2a2022e75190d693694d5d（共享分支在实施期间有其他提交）
- 本次提交 — dec2140225f694db4b942df912fc0a4daed8f47b，按文件名使用 git commit --only 提交。仅下列 23 个文件，未改首页卡片、homecli 或业务报告。
- 本机 Core 终端与本回执交回，未生成附件或运行时取证。已读主树 05-tasks.md、规格 J06、B04/B05、设计与 M02–M04、七项补验及性能记录。已按主树 zh-modern-web-guidance 执行 search 与 retrieve，保留现有 React Flow 和 ELK，未引入实验性浏览器特性。
- P7 按源码查阅场景、组件、样式及交互，覆盖 tasks、tasks-filter、tasks-folder-new、tasks-create、tasks-detail、tasks-completed、tasks-calendar、tasks-target、tasks-undo、tasks-folder、tasks-folder-menu、tasks-graph、tasks-empty、tasks-collapse、web-tasks、phone-tasks、phone-task-detail。未运行浏览器对照。

### 实施内容

- 加号与快速录入保留按范围草稿和提交意图，提交后归焦，拦截中文合成期间的 Enter 和按键重复。长标题换行，完成区、打开行与尾部控件分开，保留虚拟行、分组和快捷键。
- 详细新建增加可选前置任务与提醒。详情排序、计划日期纳入草稿、冲突处理和差量写入。日期变更联动日历定位，支持跨月方向键和同日排序。
- 列表完成沿用五秒撤销窗口，预览同步未完成计数，撤销恢复。保留依赖提前完成确认和详情立即完成逻辑。勾选动画限定于目标与成功反馈，支持减少动态效果。共享状态钩子需联验 U03。
- 关系图保留异步布局、平移和缩放。补充节点空格键、详情退出归焦、视口变化时越界选中对象的定位，复用拓扑和高亮索引，避免构造相邻列表时反复复制数组。新增 4,000 条边的星形图用例，尚无性能实测。
- tasks-layout.spec.ts 新增「U05 中文长标题、独立完成命中、撤销计数和日历定位」「U05 详细新建带前置和提醒，提醒结果不明只核对原提醒」，扩充「分类轨道与关系图共用依赖」的几何、空格打开与 Esc 归焦断言。

### 提交文件

- plugins/tasks/src/ui/TaskCalendar.tsx
- plugins/tasks/src/ui/TaskDependencyPanel.tsx
- plugins/tasks/src/ui/TaskDetail.tsx
- plugins/tasks/src/ui/TaskEditor.tsx
- plugins/tasks/src/ui/TaskGraphView.tsx
- plugins/tasks/src/ui/TaskPages.tsx
- plugins/tasks/src/ui/TaskQuickAdd.tsx
- plugins/tasks/src/ui/TaskReminderPlans.tsx
- plugins/tasks/src/ui/TaskRows.tsx
- plugins/tasks/src/ui/TasksModule.tsx
- plugins/tasks/src/ui/TasksNav.tsx
- plugins/tasks/src/ui/detail-draft.ts
- plugins/tasks/src/ui/graph-scene.ts
- plugins/tasks/src/ui/i18n.ts
- plugins/tasks/src/ui/tasks.css
- plugins/tasks/src/ui/useTaskStatusChanges.ts
- plugins/tasks/test/task-graph-scene.test.ts
- plugins/tasks/test/task-graph-view.test.tsx
- plugins/tasks/test/task-quick-add.test.tsx
- plugins/tasks/test/task-rows.test.tsx
- plugins/tasks/test/task-status-changes.test.tsx
- plugins/tasks/test/tasks-module.test.tsx
- tests/e2e/workflows/tasks-layout.spec.ts

## 阻碍与接续

无实施阻碍。以下实现边界和验收缺口请 Lead 复核。

- 当前 TaskDto 没有独立优先级字段。详情采用可写的 order 作为「排序优先级」，同有效截止时间、同分类时较小值在前。批量移动也可能调整该值，未扩展数据协议。
- 详细新建支持一个前置任务和一条未来提醒，其余从详情继续添加。提醒依赖创建成功返回的任务 ID，分两次写入。提醒失败时保留已建任务，结果不明时沿用原意图核对，避免重复创建。
- 待实测两行分组与前插身份、输入法和快速点击、筛选和收起、焦点与命中区、依赖确认、立即完成与五秒撤销、日历时区及关系图定位。按 J18–J20 在 Electron、Web 和触摸窄屏对齐 P7 视口、主题、字号、密度、键盘与可访问名称。
- 请复测七项补验的深色 task detail-close-2，从按键到首次反馈和完整退场分别记录，保留慢帧及非 GC 指标。对照性能 04/05 和星形图高扇出场景，尚不能判定性能是否回归。

### 未运行的验证

Lead 独占验证额度。本轮未运行单测、Playwright、类型检查、lint、构建、打包、安装或截图取证，未做任何运行时或性能验证。以下仅为待执行命令。

### 待 Lead 串行执行

在上列工作目录按主树资源门槛与单一验证名额逐条执行，按整合验收安排合并重复覆盖。

    $env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
    $env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
    pnpm exec vitest run plugins/tasks/test/task-graph-scene.test.ts
    pnpm exec vitest run plugins/tasks/test/task-graph-view.test.tsx
    pnpm exec vitest run plugins/tasks/test/task-quick-add.test.tsx
    pnpm exec vitest run plugins/tasks/test/task-rows.test.tsx
    pnpm exec vitest run plugins/tasks/test/task-status-changes.test.tsx
    pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx
    pnpm exec vitest run plugins/tasks/test/task-reminder-plans.test.tsx
    pnpm exec vitest run plugins/tasks/test/home-widget.test.tsx
    pnpm exec vitest run plugins/tasks/test/task-folder-views.test.tsx
    pnpm exec vitest run plugins/tasks/test/task-lists.test.ts
    pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/tasks-ux06.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/tasks-motion-combo.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/tasks-long-list.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '完成与重开独立于 Agent 回执' --workers=1
    pnpm e2e tests/e2e/workflows/u03-home.spec.ts -g '新库经快捷操作打开任务表单' --workers=1
    pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Electron baseline|task completion and five-second departure|UX12 Web 1280|UX12 H5 390' --workers=1

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/05-tasks.md)。
