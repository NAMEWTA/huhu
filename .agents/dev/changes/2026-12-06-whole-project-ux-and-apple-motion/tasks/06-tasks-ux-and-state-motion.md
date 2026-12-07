# 06 任务模块（Tasks）UX 深修与细腻状态变化动效

规格：[spec.md](../spec.md#s05--任务tasks流畅闭环与零抖动列表)、[design.md](../design.md)、[decisions.md](../decisions.md)（D02、D07、D08）
共享上下文：[research.md](../research.md)（Tasks 审计清单）、[guide.md](../guide.md)
交付：打通任务模块的撤销闭环、可搜索依赖选择、就地弹层编辑与零抖动导航，并在已签任务界面上采用共享完成、提交与展开控件。
直接依赖：[02 统一动效令牌](02-motion-tokens-and-reduced-motion-engine.md)、[03 唯一 Toast / 浮层原语](03-overlays-popovers-and-interruptible-primitives.md)。 同时接 UI02 公开接口与#24 08 → #27 05 → #21 09 的任务详情、提醒和会话过期保护；与 UI03 按目录共用同一写者、提交和证据。
边界：独占写入 `plugins/tasks/src/ui/**` 与 `plugins/tasks/test/**`。
当前代码指针（`main@b2b1352b`）：
- `plugins/tasks/src/ui/TaskDetail.tsx:249,267-284,338,361-397,453-486`（`CommentComposer` 绕过撤销、空内容可点、点日期开大弹窗、条件删除弹窗、人工任务标签与裸路径）
- `plugins/tasks/src/ui/TaskDependencyPanel.tsx:133-142`（无搜索平铺 `<Select>`）
- `plugins/tasks/src/ui/TaskQuickAdd.tsx:162-200`（改目录开全屏模态框）
- `plugins/tasks/src/ui/TaskFolderMenu.tsx:30-52`、`TasksNav.tsx:44-75`（模态文件夹菜单、悬停改变 `inline-size` 引起整行抖动）
- `plugins/tasks/src/ui/TaskOrganization.tsx:49-66,234-238,368-378`（原始 UUID、`全选 / 全不选` 死文案、冲突强退）
- `plugins/tasks/src/ui/EarlyTaskCompletionDialog.tsx:25-29`（未格式化 `waitingReasons`、条件挂载）
- `plugins/tasks/src/ui/{TasksModule.tsx,TaskRows.tsx,TaskCalendar.tsx,TaskPages.tsx,TaskGraphView.tsx,TaskFilterDialog.tsx,i18n.ts}`
- `plugins/tasks/src/ui/{tasks.css,task-graph.css}`（0 条 transition、`tasks-fresh 1.3s` 硬编码、`0.2s` 硬编码、`PAN_MS = 300`）

## 实施要点
1. **核心 UX 修复（P0/P1）**：
   - `CommentComposer` 的「发表评论并关闭完成」统一走 `onStatus(updated, "completed")` 接入 5 秒撤销窗；空内容禁用提交按钮。
   - `TaskDependencyPanel` 换用按文件夹分组的可搜索 `<Combobox>`；无依赖时收敛为单行 `+ 添加前后置关系`。
   - `TaskQuickAdd` 切换目录、`TaskDetail` 修改可做/截止时间均改为就地 `AnchoredPopover`；`TaskFolderMenu`（右键与 `...`）改为 `ContextMenu`。
   - 移除 `TasksModule` 独立 `<WorkbenchToaster>`（复用壳层唯一实例）；筛选头完整展示所有已启筛选面（文件夹/类型/标签）可一键移除胶囊；`EarlyTaskCompletionDialog` 使用 `readableReason(reason, zone)`；`BatchHeader` 动态渲染「全选 / 全不选」；批量版本冲突支持「按最新列表继续」；统一「文件夹/分类」词表，清除 `operationId` UUID 与无用「人工任务」徽标，无 Agent CLI 时折叠 Agent 专属表单项，raw 路径/Markdown 原文收入「更多信息」。
2. **按状态变化注入 Apple 级动效**：
   - **勾选完成 & 离场**：沿用 #27 圆形快速提交按钮与圆形完成控件，二者有独立可访问名称；完成后圆圈即时着色 + 对勾弹簧弹现（`--motion-fast` `--ease-spring-settle`）+ 标题柔淡划线；5 秒确认窗结束后通过 `CollapsibleRow` 平滑折叠离场，彻底消除列表硬跳。
   - **彻底修复 `TasksNav` 悬停抖动**：`.tasks-folder-actions` 改为固定槽位或定位覆盖 + `opacity` `--motion-fast` 过渡，绝不改动 `inline-size` 推挤文字和计数。
   - **展开与折角**：任务分组、文件夹树、子链展开统一使用单颗 Chevron 旋转（`rotate` `--motion-fast` `--ease-spring-snappy`）配合共享展开原语平滑显露。
   - **宽屏详情与导航切换**：宽屏点击任务打开详情平滑显现、切换任务详情轻柔淡入；窄屏侧栏接入 `SlideDrawer`；日历切月/选日与依赖图选中状态接入统一 `--motion-*` token（取代 `1.3s`/`0.2s`/`300` 硬编码）；计数变化轻脉冲；骨架屏接入共享 `.hu-skeleton`；修复全部 3 处条件挂载弹窗实现完整退场。

## 验收
- [ ] 在任务详情点击「发表评论并关闭完成」，立刻弹出 5 秒撤销 Toast，点撤销可完整恢复未完成态；5 秒不撤销则任务在列表平滑折叠离场无硬跳。
- [ ] 悬停侧栏文件夹行，操作按钮柔和显现且文件夹名与数字计数零横向像素位移。
- [ ] 在含 50+ 任务的夹具中可通过 `Combobox` 键入关键词秒选前后置依赖；快速新建改目录与详情改日期均在触发点就地弹出并可 Esc 回焦。
- [ ] 全模块 `tasks.css` / `task-graph.css` 零硬编码时长，同时兼容 `data-motion="reduced"` 与系统 `prefers-reduced-motion: reduce`。
- [ ] 定向单测逐文件通过，补写任务撤销、悬停稳态与弹层交互 Playwright spec 清单交 Lead。

## 验证入口
- 实施者定向单测：`pnpm exec vitest run plugins/tasks/test/<受影响测试>`。
- Lead 后续整合验：1,000 条任务夹具下勾选/折叠/滚动性能 trace 与 E2E。
