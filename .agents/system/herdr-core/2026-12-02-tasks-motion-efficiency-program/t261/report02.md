# Task 02 · nx04 Tasks 工作台固定提交审查

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端 — `t261`（`codex-review-p1b`）
- 派发单与回执 — `t261/task02.md`、`t261/report02.md`
- 执行结果 — `done`。建议修复后再合入。
- 审查工作区 — `/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`
- 固定范围 — `b355660ae1cc5c434ef3710a56b41db90bde48d2..cee8bc12d8c6c66047e38e834cc1d822bcb6cefe`。以下产品代码位置均取自目标提交。
- 行为依据 — S1、S3、S4、S7 和批次 B1、B2、Q1、Q3、Q4。重新计算九个原型文件的指纹，与用户确认的 v2 `022fdffd2baf0d07a1817063aa99077914c6a9d1db04e93ef019894ea4886c02` 一致。[规格](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md) · [设计](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/design.md) · [原型确认](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype-review.md) · [nx04](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/04-next-workspace.md) · [同名验收记录](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/04-next-workspace.md)

## 规格轴 · 必须修复

2 项 P1、6 项 P2。下列行为由固定代码推导，运行验证另列。

1. **P1 · S4/S7 · 行内改标题会静默覆盖编辑期间到达的外部改名。** 先打开详情标题输入，再从另一窗口改同一标题，等列表事件刷新后提交本地草稿。详情按任务 ID 保持挂载，草稿仍是编辑中的旧输入，提交却带刷新后的 `task.version` 和 `task.editHash`。Engine 将其当作基于新版本的编辑，普通冲突检查不会拦截覆盖。写入失败也把草稿重置到当前标题。应像完整编辑器一样固定打开时的原始版本与编辑摘要，冲突后保留本地输入并让用户决定。见 `plugins/tasks/src/ui/TaskDetail.tsx:45`、`:66`、`:79`、`:108`，`plugins/tasks/src/ui/TasksModule.tsx:392`，`plugins/tasks/src/ui/TaskEditor.tsx:124`，`plugins/tasks/src/engine/service.ts:452`。

2. **P1 · S4 · 快速添加切换视图后会丢失原写意图，延迟成功也能清掉下一条草稿。** 请求在 Engine 已落盘但响应中断时，标题留在父组件，意图键和错误却只保存在快速添加组件。切到已完成、日历、搜索或其他文件夹，离场结束后该组件被卸载。回来提交同一标题会生成新键，原请求已成功时可能创建第二项。正常导航还清空已手选的归属覆盖。另一条可独立观察的路径是在发送甲之后、响应返回前继续输入乙，输入仍可改，甲成功时无条件清空同一输入。应让页面级草稿同时持有目标、提交身份和结果，并把清空绑定到已经提交的草稿。见 `plugins/tasks/src/ui/TaskQuickAdd.tsx:53`、`:66`、`:75`、`:106`，`plugins/tasks/src/ui/TasksModule.tsx:79`、`:160`、`:204`、`:389`，`packages/ui/src/components/CrossfadeSwitch.tsx:26`。

3. **P2 · S1/S7 · 状态写入一行后，依赖投影和冲突重试仍可使用旧列表。** 成功回执只替换目标行，依赖的可做条件、解锁数等留在旧快照，接下来会先移走已完成前置，随后才展示被解锁项。重开场景也会先用旧投影保留已经不再可做的后续。失败路径先移除预览和写入中标记，再异步请求新版本。列表读取受延迟时，用户已经可以再次提交旧版本。应在权威快照就绪后统一切换受影响投影，并在版本冲突读回期间暂停该项重试。见 `plugins/tasks/src/ui/useTaskStatusChanges.ts:37`、`:39`、`:42`、`:46`，`plugins/tasks/src/ui/task-lists.ts:45`，`plugins/tasks/src/ui/TasksModule.tsx:117`。

4. **P2 · S1/B1 · 普通离开 Tasks 的提交依赖动画最终卸载，失败时也无反馈。** 从 Tasks 切换至同级模块，旧实例作为离场层保留。如果在 200ms 渐变内返回，原 key 的任务面仍可复用，卸载回调不会发生，已经离开过 Tasks 的预览仍可撤销。正常离场后才卸载的情况下，清理把 `mounted` 置为 false，后台 flush 出错也不会显示保存失败。应从工作台的模块离开生命周期提交，保留单次写入保护，并让离场失败通过仍可见的反馈渠道返回。见 `packages/workbench/src/shell/AppShell.tsx:208`、`:226`、`:467`，`packages/ui/src/components/CrossfadeSwitch.tsx:126`、`:135`，`plugins/tasks/src/ui/useTaskStatusChanges.ts:42`、`:57`。

5. **P2 · Q3/B1 · 筛选和详细新建能居中进入，退出时跳过共享离场，也没有恢复详细新建草稿的路径。** 取消、应用或保存直接清空外层状态并卸载 `Dialog` 或 `FormDialog`。共享组件明确把这种卸载处理为直接关闭，只有挂载期间从 open 切到关闭才播放退出。详细新建改过字段后会要求放弃；关闭并重开只带胶囊标题和归属，原详细字段消失。应沿用 mo05 的受控离场和新建草稿恢复，筛选仍只在应用时生效。见 `plugins/tasks/src/ui/TasksModule.tsx:431`、`:438`、`:491`，`plugins/tasks/src/ui/TaskFilterDialog.tsx:47`，`plugins/tasks/src/ui/TaskEditor.tsx:124`、`:163`、`:239`，`packages/ui/src/components/Dialog.tsx:98`、`:130`。[工作台动效规格 05](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md)

6. **P2 · S4 · 窄屏关闭导航时焦点会留在被隐藏的控制区，详情的兜底也会选隐藏的行。** 在单栏打开导航使搜索框获得焦点，未输入时按 Esc，或按搜索表单的 Enter 回列表。两条路径只关闭导航，没有把焦点交回页面标题或导航按钮。详情打开后若原行消失，兜底从整个工作区找第一条任务标题，可能取得折叠组中的隐藏行；共享组件仅以连接状态、inert 和 disabled 判定可用，调用 focus 后没有再试可见标题。应在切换时交接焦点，并优先选原行或可见的相邻行，最后回到页面标题。见 `plugins/tasks/src/ui/TasksModule.tsx:199`、`:266`、`:322`、`:347`、`:366`，`plugins/tasks/src/ui/TasksNav.tsx:110`，`plugins/tasks/src/ui/TaskRows.tsx:241`，`packages/ui/src/components/MasterDetailPane.tsx:44`、`:125`，原型 `actions.js:717`。

7. **P2 · B2/动效 13 · 删除事件先于调用结果抵达时，成功的行会跳过收缩。** Engine 在返回删除操作前发出 `entity.changed`，工作台立即使 Tasks 列表缓存失效。若新列表在删除调用结果前到达，任务行已不在列表，之后 `onRemoved` 才设置 `removing`，没有旧行供 `SwipeActionRow` 播放。600ms 回退也只发起重读。应保留这次主动删除的行快照直到取得回执并完成收缩；取消和失败无删除动画。见 `plugins/tasks/src/engine/task-deletion.ts:339`，`packages/workbench/src/engine-client/query.ts:7`、`:185`，`packages/workbench/src/resources/SystemDeleteDialog.tsx:57`，`plugins/tasks/src/ui/TaskPages.tsx:148`，`plugins/tasks/src/ui/TasksModule.tsx:449`，`packages/ui/src/components/SwipeActionRow.tsx:183`。

8. **P2 · Q4/S4 · 右滑刚好 90px 也会排入完成。** 共享行原语在 `pulled < threshold` 时才退出，Tasks 沿用默认 90。刚好等于阈值时触发，与已确认的「超过 90px」不符。定向断言覆盖 60 和 100，缺等号边界。应由共享手势组件或其显式配置实现严格阈值，并同时检查点击吞没、取消、纵向滚动和 5 秒撤销仍正常。见 `packages/ui/src/components/SwipeActionRow.tsx:41`、`:162`、`:170`，`plugins/tasks/src/ui/TaskRows.tsx:208`，`plugins/tasks/test/task-rows.test.tsx:166`。

## 项目规范轴

- 新工作台样式声明既有层序，实际规则在 `@layer modules` 内。按固定提交及颜色守护匹配式核对，新增界面源码未见硬编码颜色。分类图标颜色通过已登记的数据色板进入 CSS 变量。旧 `TaskViews`、看板切换、旧视图存储读取与三态交互已移除。见 `plugins/tasks/src/ui/tasks.css:1`，`plugins/tasks/src/ui/FolderGlyph.tsx:50`，`scripts/check-ui-colors.mjs:14`。
- B1 的交叉渐变、推入和手势均复用共享原语。筛选和详情新建退出路径的偏差见规格项 5。B2 的系统删除对话框继续由共享组件持有，Tasks 调用现有接口。
- `git diff --check b355660a..cee8bc12` 报告两处文件末尾多余空行。位置为 `plugins/tasks/src/ui/TaskPages.tsx:266`、`plugins/tasks/test/task-rows.test.tsx:224`。

## 已核对路径与验证缺口

- **布局与视图。** 容器宽度决定 680/980 断点。宽态计算先保留 320px 中栏，分隔线实现指针拖动、双击、方向键 16px 与 Home。五组首页用可做任务的有效截止分组和树序，空组省略；搜索按未完成在前、历史按全局时区的完成日从新到旧。横向真实尺寸与滚动仍待浏览器，静态宽度计算已核对。见 `plugins/tasks/src/ui/columns.ts:5`、`:39`、`:110`，`plugins/tasks/src/ui/ColumnSeparator.tsx:30`、`:67`，`plugins/tasks/src/ui/task-lists.ts:45`、`:69`、`:82`。
- **状态与输入。** 行首、标题、分类路径和后续箭头各有独立命中；普通完成和等待确认进入同一 5 秒预览，撤销只清本地计时。快捷添加有 1–200 校验、合成 Enter 保护和同页同输入的意图重交。时区首次未知会显示重试，已知时区后台失败时保留工作台。待补的异步路径见规格项 1–4。见 `plugins/tasks/src/ui/TaskRows.tsx:183`，`plugins/tasks/src/ui/useTaskStatusChanges.ts:72`、`:89`、`:101`，`plugins/tasks/src/ui/TaskQuickAdd.tsx:13`、`:113`，`plugins/tasks/src/ui/TasksModule.tsx:37`。
- **测试脚本需同步新默认视图。** `P03 键盘完成与只读行` 在已证实任务完成后，最后仍尝试从默认「接下来」点击同一行。新默认页会将该任务移除。标题断言须放在完成前，或切到「已完成」后查同一 ID。跨渐变的 `task-page-title` 与 `task-list` 定位也宜限定到活跃层，避免短时选到两个层。见 `tests/e2e/workflows/tasks-layout.spec.ts:65`、`:275`、`:289`，`plugins/tasks/src/ui/TasksModule.tsx:69`，`plugins/tasks/src/ui/task-lists.ts:50`。
- **交付边界。** 本次审查覆盖 nx04 主框架。关系图/轨道、批量交互和日历选日带截止分别由 nx05、nx06 和 nx08 在既有槽位继续验收。当前月历入口只有月切换及自身截止展示，未将它计作 nx08 完成。见 `plugins/tasks/src/ui/TaskPages.tsx:200`、`:257`，`plugins/tasks/src/ui/TaskCalendar.tsx:8`。

## 非阻塞建议

- 没有独立优化建议。

## 待真实浏览器与截图验证

- 在固定候选的 Electron 与独立 Web 上按 Tasks **实际容器**核对 679/680、979/980、1024 与 1440px。明暗各取画面，覆盖两个分隔线的拖动、双击、键盘、窄到宽、隐藏导航及真实中栏尺寸。和 v2 采用同内容、同选中状态对照。
- 从列表、子链和深链进详情，验证 200ms 切换、窄屏推入/返回、原任务焦点及滚动、窄屏关闭导航、减少动效中途切换、筛选和详细新建退出焦点。左滑确认取消、右滑 90/91px、竖向滚动和桌面鼠标分别验证。人为让删除事件先到、回执后到，观察收缩、计数和焦点。
- 运行 `tests/e2e/workflows/tasks-layout.spec.ts` 的「接下来、快速收集与完成历史」以及上述更新后的 P03。补慢响应后继续输入、已落盘但响应中断后切页重试、双窗口标题冲突、外部改边和状态回执后慢刷新的路径。记录写入次数、原意图键和最后可见的草稿。

## 执行范围

已核对原型文件指纹与固定 diff，并读取代码、既有用例和共享组件。未运行单测、E2E、真实浏览器、截图、构建、类型检查或 lint。报告是本轮唯一产物。

## Lead 验收

- **Lead 处理决定（2026-12-02 16:24）**：全部接受（2 P1 + 6 P2 + 2 处末尾空行 + `tasks-layout.spec.ts` P03 选择器调整），排入 `nx05` 完成后的 `wave-tasks` 下一轮集中修复（一并修复 `t261/report01.md` 第 8 项 `useTaskToday.ts` 浏览器时钟偏快问题）。
- 后续安排：继续在 `t261` 派发 `task03.md` 只读审查 `mo08`（`7d525c2f`）与 `mo09`（`56a8373f`）。
