# Task 04 ｜ 第二轮视觉 P0/P1

七项修改已交付到共享工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，由 Lead 提交。以下路径相对该工作树，审查文件、并排图与采集状态位于 `temp/dev/stage1-visual/`。

## 改动与依据

1. **`tasks-new-agent`（P0）**。新建表单采用 8px 字段间距、32px 控件基准和更紧凑的标签输入。富文本框初始 78px，可纵向调整，执行目标接在正文之后。采集选择实际本机 Space 和 Codex，最小幅度滚到 CLI，断言执行目标标题、Space 和 CLI 完整入镜及选值正确。依据 `reviews-r2/b1.md:18`、Tasks v2 的 `prototype/actions.js:136–150` 和 `prototype/style.css:723–736`。实现见 `plugins/tasks/src/ui/tasks.css:162–225`、`plugins/tasks/src/ui/TaskEditor.tsx:387–395`、`tests/e2e/visual-stage1.spec.ts:291–324`。
2. **分类树彩色图标**。采集通过已有分类创建能力写入外观，根分类和「待整理」使用默认外观。侧栏图标采用原型的 18px 尺寸、1.7 描边和 76% 色彩混合。原型 SVG 用 `fill="none"`，彩色来自描边，见 `prototype/icons.js:41,67`、`prototype/style.css:275–278`。夹具依据 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/model.js:36–42`，产品预设见 `plugins/tasks/src/shared/folder-look.ts:4–36`。实现见 `tests/e2e/visual-stage1.spec.ts:130–142`、`plugins/tasks/src/ui/TasksNav.tsx:121`、`plugins/tasks/src/ui/tasks.css:668–678`。审查依据见 `reviews-r2/b1.md:7–10,13,15` 与 `reviews-r2/b2.md:7,10`。

   | 分类 | 原型外观 | 产品预设 |
   | --- | --- | --- |
   | 工作 | Briefcase / blue | `briefcase` / `blue` |
   | 网站改版 | Laptop / green | `laptop` / `green` |
   | 周报 | FileText / blue | `file` / `blue` |
   | 学习 | BookOpen / purple | `book` / `purple` |
   | 生活 | Coffee / amber | `coffee` / `amber` |
   | 灵感 | Lightbulb / amber | `lightbulb` / `amber` |

3. **`tasks-empty`、`tasks-rails`**。桌面行操作在指针悬停、键盘可见焦点或排序拾起时显示。按钮保留在 Tab 顺序内，无悬停能力的设备可直接点击。为 `tasks-folder-more` 定义 24px 目标按钮样式。两张采集均将指针移到分类外，并要求选中行的操作组透明。依据 `reviews-r2/b1.md:9`、`reviews-r2/b2.md:10`。实现见 `plugins/tasks/src/ui/TasksNav.tsx:124–129`、`plugins/tasks/src/ui/tasks.css:642–664`、`tests/e2e/visual-stage1.spec.ts:217–224,363–369`。
4. **`tasks-calendar`**。选中日并入快速添加输入框 placeholder，读屏说明关联输入框，创建请求继续带该日 `due`。依据 `reviews-r2/b1.md:13` 和 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:41,44`。实现见 `plugins/tasks/src/ui/TaskQuickAdd.tsx:119–164`、`tests/e2e/visual-stage1.spec.ts:258–262`。回归断言核对输入提示、可访问说明和实际写入，见 `plugins/tasks/test/tasks-module.test.tsx:921–934`。
5. **`tasks-reminder`**。日期段有键盘可见焦点时，整个日期输入框用主题焦点色描边。采集填写次日 09:30，确认「保存提醒」可用，再将焦点放回年份段，停在未保存表单。依据 `reviews-r2/b1.md:14`、`states.md:18`。实现见 `plugins/tasks/src/ui/tasks.css:248–261`、`tests/e2e/visual-stage1.spec.ts:263–271`。
6. **`tasks-new-personal`**。Tasks S4 规定时间编辑和工作台时区解释。新建表单的最早可做时间为空且正常时隐藏时区说明，有值或有状态说明时与标签同一行。时区解析沿用工作台现有逻辑。个人表单采用紧凑字段和 78px 正文框，采集要求正文框整体入镜。依据 `reviews-r2/b1.md:17`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:39–44,69`、`prototype/actions.js:136–139`。实现见 `plugins/tasks/src/ui/TaskEditor.tsx:373–391`、`plugins/tasks/src/ui/tasks.css:162–225`、`tests/e2e/visual-stage1.spec.ts:319–324`。
7. **`motion-ledger-import`**。来源步骤用项目 `hu-btn` 样式显示「选择文件」。透明原生 file input 覆盖按钮，绑定「账单文件」标签，保留 Tab、焦点描边和系统选择器。选定后显示文件名，长文件名可折行。空账本采集停在尚未选择文件的来源步骤。依据 `reviews-r2/b4.md:6`、`states.md:55`。实现见 `plugins/ledger/src/ui/ImportWizard.tsx:198–212`、`plugins/ledger/src/ui/ledger.css:14–38`、`tests/e2e/visual-stage1.spec.ts:689–704`。单测检查原生标签、Tab 可达性、中文触发文案和文件名，见 `plugins/ledger/test/motion-adoption.test.tsx:168–186`。

## 已运行的验证

逐文件通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>` 串行验证，共 **82 项通过**。

| 文件 | 通过 |
| --- | --- |
| `plugins/tasks/test/tasks-module.test.tsx` | 49/49 |
| `plugins/tasks/test/task-quick-add.test.tsx` | 9/9 |
| `plugins/tasks/test/task-reminder-plans.test.tsx` | 13/13 |
| `plugins/ledger/test/motion-adoption.test.tsx` | 11/11 |

`node scripts/check-css-classes.mjs` 退出码 0，**0 问题**，扫描 1559 个项目 CSS 类，报告 54 个已登记历史例外。改动文件的 `git diff --check` 通过。首轮单测发现分类菜单测试依赖原类名，账本测试的列表断言只取到了紧凑分步条的当前标签。已保留类名并补样式，账本测试改从完整步骤列表读取标签，复测均通过。日志位于 `temp/dev/stage1-visual/t27v-task04/`。

## Lead 复验与重采

- **未运行** E2E、视觉截图、构建、全仓 lint、knip。首屏高度、正文下边界和截图对齐待真实 Electron 复验。
- `tests/e2e/workflows/tasks-layout.spec.ts` 的「U04 1280×800 100%／125% 个人待办和 Agent 单栏键盘创建」「U04 创建写入失败保留表单，重试只创建一次」「多级分类与任务移动」。分类行复核鼠标悬停、Tab 聚焦及键盘打开菜单。
- `tests/e2e/workflows/automation-center.spec.ts` 的「任务月历选日创建和统一提醒」。第 990 行仍期望旧的「● 截止」「✓ 完成」。当前 `plugins/tasks/src/ui/TaskCalendar.tsx:95–96` 已显示「截止」「完成」，Lead 验收前需同步该断言。
- `tests/e2e/workflows/ledger.spec.ts` 的「L3 独立 Web 导入四种账单、保留真实重复消费并导出筛选结果」和「P02 两本账切区跨月与导入来源」。来源步骤复核 Tab 到文件控件、按键打开系统选择器和选定文件名。
- 用 `tests/e2e/visual-stage1.spec.ts` 重采 `tasks-new-agent`、`tasks-new-personal`、`tasks-rails`、`tasks-empty`、`tasks-calendar`、`tasks-reminder`、`motion-ledger-import`，并刷新其他显示分类树的 Tasks 图像。Agent 图检查标题及 Space／CLI 选值同屏；提醒图检查焦点描边及主按钮可用态；个人图核对正文底边和初始滚动。

### Modern Web Guidance

- **`accessibility`** 我用 `:focus-visible` 显示日期和原生文件控件的焦点，并用 `for` 和 `id` 关联账单文件标签。依据 “Use `:focus-visible` when styling focus indicators” 和 “Explicitly associate `<label>` with its control via `for`/`id`”。
- **`natural-interactions`** 我让分类行在悬停或键盘焦点时显示操作，无悬停设备默认显示。依据 “must also appear on keyboard focus and be visible by default on devices without hover”。
- **`browser-ui-theming`** 我保留原生文件输入的键盘与系统选择行为，并让正文框可纵向调整。依据 “most notably losing accessible semantics, keyboard handling” 和 “use `resize: vertical` to disable horizontal resizing”。
- **`css-layout`** 我让正文在内容超出时才出现滚动条。依据 “Use `overflow: auto` so scrollbars appear only when content actually overflows”。
