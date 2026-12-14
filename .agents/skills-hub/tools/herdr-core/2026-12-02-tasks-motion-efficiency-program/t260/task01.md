# Task 01：nx04 — Tasks「接下来」工作区、左树、详情与触屏手势（严格复刻原型 v2）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t260`（`claude-nx-ui`）
- **派发单**：`task01.md`（基于最新 `main@b355660a`，已含全部 `nx01`–`03`/`06-BE`/`07`/`09` 后端能力和全部 `@huhu/ui` 动效原语！）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t260/report01.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/04-next-workspace.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/04-next-workspace.md`

## 强制前置步骤（不可跳过）
1. 阅读并执行 `.agents/skills/zh-modern-web-guidance/SKILL.md`：检索并获取本票涉及的现代 Web 能力（splitter / resize separator keyboard accessibility、IME-safe Enter submit、container queries、dialog focus 等），在 `report01.md` 末尾保留 `### Modern Web Guidance` 章节。
2. **严格按已确认原型 v2（`022fdffd`）和上游 NextTodo（`temp/sources/nexttodo` `6d9f9316`）落地，绝不自创偏离布局**：
   - 完整阅读：
     - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（重点 S1、S3 呈现、S4 全部场景含触屏行手势 Q4）
     - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/design.md`（三栏尺寸、断点 680/980、动效落点、配色与行层次）
     - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype-review.md`
     - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/04-next-workspace.md`
     - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/{index.html,style.css,app.js,actions.js,motion.js}`
     - `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（B1、B2、Q1、Q3、Q4）
     - 上游源码 `/home/wta/projects/huhu/temp/sources/nexttodo/apps/web/src/views/{Desktop.tsx,columns.ts,lists.tsx,rows.tsx,chain.tsx,quick-add.tsx,Detail.tsx}`
   - 检查 `@huhu/ui` 已导出原语：`CrossfadeSwitch`、`MasterDetailPane`、`Dialog`/`FormDialog`、`SwipeActionRow`（已自带 `swipeRight` 供 Q4 方案 A！）、`SortableList`/`useSortable`。
   - 检查 `plugins/tasks/src/shared/` 和 `plugins/tasks/src/engine/` 已有完整能力（`tasks.list(next|completed|all|today)`、`tasks.folders.*`、`tasks.dependencies.*`、`tasks.dispatch.summaries`、`computeNextGroups`、`FOLDER_COLORS`/`FOLDER_ICONS`）。

## 目标与要求
交付 **nx04（从「接下来」快速录入、勾选与回看）**，彻底替换旧 Tasks 三态菜单/三态分组/旧看板，重建完全忠实于已确认原型 v2 的 Tasks 工作台主框架（并为紧随其后的 `nx05` 文件夹轨道/关系图、`nx06` 复制/批量和 `nx08` 月历/提醒留好干净插槽）：

1. **三栏布局、容器断点与可调分隔线（严格按 B1 与 `design.md`）**：
   - 以 Tasks 插件**实际容器宽度**为断点（严禁用视口媒体查询替代容器宽度）：
     - `≥980px`：三栏（左侧导航与分类树，默认 272px、范围 200–400px；中栏至少保留 **320px**；右侧详情栏，默认 400px、范围 320–600px）；
     - `680–979px`：保留左树，中栏通过 `MasterDetailPane` 在列表与详情之间推入/返回切换；
     - `<680px`：单栏（一次显示列表、树或详情之一），列表↔详情通过 `MasterDetailPane` 推入/返回，返回保留来源视图、筛选、滚动与原任务焦点；
   - 支持收起/展开左栏；桌面拖动左右分隔线调整栏宽、双击还原标准宽度、键盘焦点到分隔线按方向键每次调 16px、`Home` 还原标准宽度；
   - 栏宽按设备保存，树折叠和分类筛选按 Vault/设备隔离；长标题行内截断、详情可换行、标签与辅助动作可折行。

2. **左栏导航、搜索与多级分类树**：
   - 左上搜索框（实时过滤标题/正文/分类路径，结果先未完成、后已完成）；
   - 主导航：「接下来」（默认，带可做计数）、「已完成」、「日历」（留出清晰视图入口供 `nx08` 接管完善）；
   - 下面「分类文件夹」可折叠多级树，含「根目录」（虚拟根，不可改名/移动/删除）及全部多级子夹，空夹独立可见，显示分类图标/颜色（来自 `folder-look.ts`）和子树未完成总数；
   - 视图切换（接下来 / 已完成 / 日历 / 文件夹 / 搜索）使用 `@huhu/ui` 的 `CrossfadeSwitch`（200ms 交叉渐变，03）；
   - 支持新建/改名/改外观（14 色 + 自定义色 + 40 图标）/移动文件夹入口（菜单居中弹出 05，调用 `tasks.folders.*`），并为 `nx06` 复制/删除/批量留清晰菜单槽位。

3. **「接下来」首页：页头、筛选、胶囊快速添加、五组列表与任务行**：
   - 页头：上方当地日期行、标题「接下来」、右侧分类/类型（人工/Agent）/标签筛选按钮（点击以居中 `Dialog` 05 弹出；选父夹含子树，未选或选根显示全部；已筛无结果呈现带「看全部」的空态）；
   - 标题下方独立「胶囊形快速添加栏」：可见归属目标选择（根/筛选首夹/当前夹），去首尾空格 1–200 字，空白和中文 IME 合成中的 Enter（`isComposing || keyCode === 229`）不提交；支持 Enter 或发送按钮创建，另提供「详细新建」入口打开居中 `FormDialog`（05，承接人工/Agent 完整表单）；创建失败保留输入、目标与同一意图键可重试，成功清空草稿并插入正确视图；
   - **仅渲染非空的五组**：已逾期（红）、今天（警示色）、7 天内（明天至今天+7）、以后、无截止时间；整行组标题可折叠并显示条数；
   - **任务行（严格复刻原型 v2 `row`、`check`、`chain`）**：
     - 行首完成圆圈与标题独立命中、可分别聚焦（`Space` 勾选、`Enter` 打开详情）；可做实心轮廓圆圈、等待虚线圆圈、已完成打勾划线；
     - 标题单行截断；次行显示可点击分类路径（如 `工作 / 网站改版`，点击直达该文件夹）、截止时间（继承截止写「后续 今天」或「晚于后续」）、等待原因、「解锁 N 项」及 Agent 短摘要（来自 `tasks.dispatch.summaries` 批量读模型，人工任务不显示 Agent 标记）；
     - 行尾展开按钮展示可达未完成后续链（`tasks.dependencies.reachable` 去重，先显示 8 项再「还有 N 项」，给出「完成后可做」「另需…」或时间原因）；
     - **触屏行手势（批次 Q4 方案 A，直接复用 `SwipeActionRow`）**：仅触屏/粗指针生效，桌面鼠标拖动不触发；左滑只揭示带对象名「删除」，点击走 `SystemDeleteDialog` 确认（07），取消不写入；右滑超过 90px 完成该项（通过 `SwipeActionRow` 的 `swipeRight`），与点完成圆圈走同一 5 秒撤销窗口！纵向滚动优先，滑动后不误开详情；不设开关，默认开启！
   - **完成预览与 5 秒撤销**：桌面列表和详情圆圈共用 5 秒撤销窗口，预览期间不写入服务端、不提前解锁，撤销后零事件；到期或正常离开 Tasks flush 提交一次，失败撤回预览并提示原因，冲突重读后可重试；对等待项点击完成先弹 `EarlyTaskCompletionDialog` 说清未完成前置或未来时刻，确认后只完成被选项。

4. **「已完成」历史与右侧详情栏**：
   - 已完成页按工作台全局时区的完成日分组倒序显示，点击圆圈重新打开；
   - 右侧详情栏：点标题进入、再点同一项或关闭/Esc 返回（窄屏返回恢复来源视图/筛选/滚动/焦点）；
     - 顶部勾选圆圈与可编辑标题；
     - 圆角属性区：分类（点击定位左树或编辑）、可做时间 `startAt`、截止 `due`、提醒（保留现有 `TaskReminderPlans` 接入点）；
     - 其后：Markdown 正文编辑与 Vault 双链资源引用、前置与后续关联面板（复用 `TaskDependencyPanel` 并支持点击跳转到关联任务同一稳定 ID）、评论区、创建来源；
     - 仅 `agent` 类型任务显示执行配置、授权、派发摘要与运行历史（保留既有 `TaskDispatchPanel` 完整能力）；
     - 保留版本冲突处理、只读 Vault 禁写提示、加载失败重试、以及工作台全局时区未就绪状态提示（绝不把未知日期归为今日）。
   - 同时保留首页小组件 `HomeWidget.tsx` 与深链定位同一稳定 ID 正常可用，彻底删除旧看板/旧三态冗余 UI 代码与无用 CSS。

5. **测试与 E2E spec**：
   - 编写并运行定向单测（覆盖五组与筛选空态/看全部、行首圆圈与标题独立命中、5 秒撤销与 flush、触屏左滑揭示/右滑完成、IME 回车保护、分隔线键盘 16px/Home 复位与中栏 320px 保底、窄屏返回焦点、只读/加载失败/未知时区反馈、已完成按完成日倒序），每次一个文件用 `flock`；
   - 更新 `tests/e2e/workflows/tasks-layout.spec.ts` 中场景「接下来、快速收集与完成历史」（**只写不跑 E2E**）。

## 硬性约束
- 仅修改 `plugins/tasks/src/ui/*`、`plugins/tasks/test/*` 及 `tests/e2e/workflows/tasks-layout.spec.ts`；不要碰 `packages/ui/*`、`packages/workbench/*`、`plugins/notes|mail|automations|ledger|safe|ssh|homecli|versioning/*`；不要修改 `.agents/dev/changes/` 验收报告。
- 样式严格遵守 `@layer modules` 与 Huhu 主题 token（无裸颜色字面量，通过 `stylelint` 和 5 项 CSS 静态脚本核验）。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后在 `feat/wave-tasks` 分支提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t260/report01.md`，包含身份核对、执行状态、新 Tasks UI 组件结构与给 `nx05`/`nx06`/`nx08` 预留的清晰插槽、已运行单测/静态检查结果、未运行 E2E 用例名及 `### Modern Web Guidance`。
