# t27v 任务 01 执行回执

- 共享根 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端 `t27v`，任务 `task01.md`
- [任务文件](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/task01.md)
- 执行状态 `done`。Lead 的 E2E 和实机并排验收待进行。
- 共享工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，底提交 `58fcab16c41c1c77f9c1cf7bed2fefe1d0919cb6`。Lead 统一提交。
- 实施依据为指纹 `022fdffd…` 的 v2 和 S2、S4、S6 行为约定。[用户确认](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype-review.md:53) · [规格](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:18)

## 逐状态结果

| 状态 | 修前问题 | 实际修改 | 原型依据 | 定向单测 |
| --- | --- | --- | --- | --- |
| `tasks-new-personal` | 宽双栏，日期在右栏，正文紧接标题，背景有模糊。 | 425px 上限的单列表单。按标题、分类、类型、标签、最早可做时间、截止日期、Markdown 描述排列。滚动正文和固定底栏沿用 `FormDialog`，取消/保存维持原有草稿和冲突处理。遮罩使用主题颜色，移除模糊。[TaskEditor.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskEditor.tsx:298) · [tasks.css](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:132) | [actions.js 的 edit](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/actions.js:117) · [style.css 的模态框](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/style.css:737) | 字段顺序、取消恢复草稿、保存后再次打开通过。[tasks-module.test.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/test/tasks-module.test.tsx:851) |
| `tasks-new-agent` | 工作目录、会话和模型在右栏，部分配置藏于「高级」。 | 通用字段后接「Agent 执行目标」分组，依次为 Space、会话目标、适用的 CLI 与模型、最早派遣时间。Agent 的本地目录选择、推理强度、Fast 是产品实际执行字段，放在同组末尾并保留原有可用条件。正文保留 Markdown 与 Vault 引用能力，时间沿用工作台时区控件。[TaskEditor.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskEditor.tsx:393) · [同组附加字段](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskEditor.tsx:480) · [S4/S5](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:42) | [actions.js 的 Agent 字段](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/actions.js:141) | 切换 Agent 后执行组在正文之后，最早派遣字段位于组内，个人状态不显示该组。[tasks-module.test.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/test/tasks-module.test.tsx:851) |
| `tasks-reminder` | 宽双栏，左栏重复任务名，时区在日期控件下方。 | 紧凑单栏，时区跟在「提醒时间」标签同一行；普通新建打开即聚焦首个时间分段。结果未知的重开焦点落到取消，供用户核对原意图。选定时刻后仍显示真实计划摘要和 UTC，错误、重试及工作台时区读取状态仍可见。[TaskReminderPlans.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskReminderPlans.tsx:115) · [tasks.css](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:210) · [S6](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:69) | [actions.js 的 editReminder](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/actions.js:508) | 13 项通过，覆盖时区、初始焦点、未来时刻、重开和未知回执。[task-reminder-plans.test.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/test/task-reminder-plans.test.tsx:120) |
| `tasks-calendar` | 月份靠左，每个日期有圆角边框，选日下方是平铺列表。 | 月份居中，前后箭头各在一侧，「今天」为轻量按钮；日期无逐格边框，选中日有边界，截止/完成为原型的两色小圆点。日期的无障碍名称保留两类语义。日任务复用可折叠分组，同任务同日保留一行。[TaskCalendar.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskCalendar.tsx:20) · [选日任务](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskCalendar.tsx:73) · [tasks.css](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:236) | [app.js 的 calendarPage](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:397) · [style.css 的月历](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/style.css:922) | 跨月、换时区、选日预填、同日双标去重和选日折叠通过。[tasks-module.test.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/test/tasks-module.test.tsx:796) |
| `tasks-next` | 分类行常驻操作，普通文件夹看起来同色，展开组额外显示计数。 | 左树按 v2 间距、缩进和图标混色，图标读取真实文件夹外观。支持悬停的设备只在悬停、焦点位于行内或拖动时露出排序及菜单，空闲行的计数靠右。展开分组仅显示标题和折叠箭头，折叠后在标题旁显示项目数。[TasksNav.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksNav.tsx:126) · [树样式](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:604) · [分组计数](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:789) | [app.js 的 folderMark](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:55) · [app.js 的 group](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:236) · [style.css 的树](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/style.css:239) | 分类图标和颜色值、同级拖动、方向键、移动按钮与跨父拖动通过。[tasks-module.test.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/test/tasks-module.test.tsx:762) |
| `tasks-copy` | 副本行被常驻操作挤短，示例无自定义外观。 | 副本行沿用分类树的可用标题宽度、悬停/聚焦操作和保存的外观；所选副本保留高亮和子树计数。[TasksNav.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksNav.tsx:112) · [树样式](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:604) | [app.js 的树](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:95) · [S2 复制契约](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:22) | 分类复制与移动校验通过，归入 `tasks-module.test.tsx`。 |
| `tasks-empty` | 空夹行仍常驻排序图标。 | 复用同一树行布局，空夹显示默认文件夹图标和 0，进入焦点/悬停时露出操作。纯触屏保留原语入口以支持直接长按与触控操作。[TasksNav.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksNav.tsx:112) · [树样式](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:604) | [app.js 的树](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:95) · [actions.js 的新建默认外观](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/actions.js:362) | 分类操作用例通过，归入 `tasks-module.test.tsx`。 |

## 已运行验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx` 在共享工作树的最后一轮通过 47/47。[日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/t27v/tasks-module.log)
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/task-reminder-plans.test.tsx` 通过 13/13。[日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/t27v/task-reminder-plans.log)
- `node --check tests/e2e/workflows/tasks-layout.spec.ts` 和 `git diff --check` 均通过。

## 未运行验证与 Lead 接续

- E2E 待 Lead 执行。只读窗口结束后更新了 `tasks-layout.spec.ts` 的「U04 1280×800 100%/125% 个人待办和 Agent 单栏键盘创建」，检验窄单栏、字段滚动可达和固定保存栏。「多级分类与任务移动」补齐悬停与键盘聚焦后操作入口的断言。[U04](/home/wta/projects/huhu-program-work/tests/e2e/workflows/tasks-layout.spec.ts:336) · [分类](/home/wta/projects/huhu-program-work/tests/e2e/workflows/tasks-layout.spec.ts:527)
- 现有「任务月历选日创建和统一提醒」可验证真实提醒计划。另有超出本次可写范围的 `layout-tab-menu.spec.ts` U01 仍查询旧 `.hu-form-aside` 并要求 125% 双栏，Lead 可将它改为单栏后再纳入验收。[月历与提醒](/home/wta/projects/huhu-program-work/tests/e2e/workflows/automation-center.spec.ts:961) · [旧断言](/home/wta/projects/huhu-program-work/tests/e2e/knowledge/layout-tab-menu.spec.ts:250)
- 实机截图待重采 `tasks-new-personal`、`tasks-new-agent`、`tasks-reminder`、`tasks-calendar`、`tasks-next`、`tasks-copy`、`tasks-empty`。采集分类图时将指针停在树外，以观察空闲行。
- 实机截图样本的文件夹创建调用只传名称和父级。要与 v2 比对颜色和图标，Lead 可在 `seedTasks` 传对应 `icon` / `color`。工作 `briefcase/blue`，网站改版 `laptop/green`，周报 `file/blue`，学习 `book/purple`，生活 `coffee/amber`，灵感 `lightbulb/amber`。副本应继承网站改版外观，空夹使用默认外观。[实机夹具](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:129) · [v2 夹具](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/model.js:36)
- 构建、lint、knip 和视觉重采由 Lead 执行。本 worker 的验证进程已退出。

## Modern Web Guidance

- `dialog` 把焦点交给可编辑的提醒时刻，沿用共享原生对话框的焦点归还与退出行为。依据 “put `autofocus` on the primary control or first field”。
- `forms` 按原型顺序直接排列 DOM，使阅读、视觉和 Tab 顺序一致。依据 “use single-column layouts for scanning”。
- `accessibility` 用成对的 `htmlFor` 与 `id` 连接任务类型和标签的可见名称与控件。依据 “Explicitly associate `<label>` with its control via `for`/`id`”。
- `css-layout` 用对称弹性轨道把月份固定在标题栏中央，同时给紧凑提醒的时区文本留出可缩空间。依据 “Use `fr` for proportional track distribution and `minmax(min, max)` for flexible-but-bounded tracks”。
- `natural-interactions` 分类动作随悬停和聚焦显现。无悬停的设备保持入口可触控。依据 “must also appear on keyboard focus and be visible by default on devices without hover”。
- `drag-and-drop` 保留共享原语的独立排序手柄与键盘和按钮操作，分类名称继续用于打开分类。依据 “provide a dedicated drag handle”。

## Lead 验收
