# 11 全工作台统一左侧二级导航栏收起/展开按钮位置与规范

直接依赖为 [C0.01](../../2026-12-25-issue-2026-12-23-fixes/tasks/01-multiline-tabs-header.md)、[C0.10](../../2026-12-25-issue-2026-12-23-fixes/tasks/10-ssh-sidebar-ui-redesign.md)。界面对应[走查记录](../prototype-review.md)中的 S11，确认后再实现可见变化。

接收 01 顶栏与 10 树头。壳层、8 个自管入口逐个回焦。C3 与 C4 在新模块使用同一插槽，不二次修改旧 TaskPages。

扩展已有定向入口 `pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

- **优先级**：P1
- **所属规格**：[spec.md §S11](../spec.md#s11-全工作台统一左侧二级导航栏收起展开位置与规范) · [design.md §2.10](../design.md#210-s11--全工作台统一左侧二级导航收起展开位置与规范) · [decisions.md D9](../decisions.md#d9-全工作台统一左侧二级导航收起展开按钮空间对应规范s11)
- **来源**：[image-23-global-nav-collapse.png](../source/image-23-global-nav-collapse.png)
- **交互原型依据**：[prototype/index.html](../prototype/index.html)（全模块左侧栏头部与展开入口，含“S11 缺陷对照”开关），须经 [prototype-review.md](../prototype-review.md) `v5` 确认后开工
- **写入边界**：
  - `packages/ui/src/components/`（新增共享 `<SidebarToggleButton>`，更新 `PageLayout.tsx` 感知展开插槽）与 `packages/ui/src/index.ts`
  - `packages/workbench/src/shell/{AppShell,ModuleSidebar}.tsx`、`module-navigation.css`、`section-navigation.css` 与 `packages/ui/src/components/PageLayout.tsx`，复用现有侧栏状态。共享位置传递按需增加 `ShellSidebarContext`。
  - 8 个自管左侧二级栏模块：
    - `plugins/notes/src/ui/NoteExplorer.tsx`、`NotesModule.tsx`
    - `plugins/ssh/src/ui/HostSidebar.tsx`、`SshModule.tsx`
    - `plugins/homecli/src/ui/HomecliModule.tsx`
    - `plugins/tasks/src/ui/TasksModule.tsx`、`TaskPages.tsx`
    - `plugins/automations/src/ui/AutomationsModule.tsx`
    - `plugins/mail/src/ui/MailModule.tsx`
    - `plugins/versioning/src/ui/VersioningModule.tsx`
    - `packages/workbench/src/plugins/PluginCenterModule.tsx`
  - 对应定向单测（`packages/workbench/test/app-shell-motion.test.tsx` 等）与 Playwright spec

## 实证根因

1. 现版 `section-nav-button` 在 `.shell-module-row` 内，与 `ModuleSidebar` 同级。`.hu-nav-heading` 由侧栏组件渲染。旧截图标注的是左侧栏标题行末端的目标位置。
2. 8 个自管左侧栏模块缺乏统一规范：`notes` / `automations` / `mail` / `versioning` / `plugins` 宽屏无收起能力，`ssh` 仅活跃会话态可收起，`homecli` / `tasks` 按钮落在主区工具栏而非左侧栏标题行右上角。

## 目标行为

1. **共享侧栏开关原语（`@huhu/ui`）**：
   - 新增并导出 `<SidebarToggleButton>`（基于 `IconButton`，`collapsed: boolean`、`side?: "left" | "right"`，左侧展开态 `PanelLeftClose`、左侧收起态 `PanelLeftOpen`，统一 `controlSize="compact"`、`aria-expanded={!collapsed}` 与按压反馈）。
2. **壳层托管二级导航统一归位（`账本`、`设置`、`健康中心`）**：
   - 宽屏迁移 `.shell-module-row` 直系入口，与 `ModuleSidebar` 的标题同排，并调整仅命中旧位置的样式。窄屏保留 `section-nav-button` 与原 `SlideDrawer`。
   - 宽屏侧栏展开态：将 `data-testid="section-nav-button"`（`ref={sectionNavButtonRef}`，`PanelLeftClose`，`label="收起导航"`）渲染在 `.hu-primary-nav > .hu-nav-heading` 最右端（黄框位置）。
   - 宽屏侧栏收起态：经 `ShellSidebarContext` 将同一 `data-testid="section-nav-button"`（`ref={sectionNavButtonRef}`，`PanelLeftOpen`，`label="展开导航"`）注入 `PageLayout` 页头最左端（同行对齐账本选择器或页面标题、零遮挡）；未用 `PageLayout` 的页面由 `AppShell` 在 `.hu-main-shell` 左上角提供兜底停靠槽位。
   - 保持 `restoreSectionFocus` 及焦点在收起/展开按钮间的无断点移交；确保既有 `[data-testid="section-nav-button"]` 单测与 E2E 零断裂。
3. **8 个自管左侧二级栏模块全量统一**：
   - `知识库`、`远程连接`、`HomeCLI`、`任务`、`自动化`、`邮件`、`版本历史`、`插件中心` 全部在宽屏支持左侧二级栏收起与展开：
     - 展开态：`<SidebarToggleButton collapsed={false} />` 统一放在各模块左侧栏顶部标题行**最右端**（紧贴侧栏右边界）；
     - 收起态：`<SidebarToggleButton collapsed={true} />` 统一放在各模块主内容区首行**最左端**（如知识库文档标签条最左端、SSH 主区首行最左端、HomeCLI 空间顶栏最左端等），收起后隐藏侧栏并移交焦点。
   - 明确守卫右侧面板边界：知识库检视器、HomeCLI 工作区工具、SSH SFTP/监控面板继续保留在右侧并使用 `PanelRight` / `PanelRightClose`。

## 验收标准

- **AC11.1**：宽屏下 `账本`、`设置`、`健康中心` 顶栏最右侧无左侧导航收起按钮；展开态 `PanelLeftClose` 位于左侧二级栏标题行最右端，收起态 `PanelLeftOpen` 位于主内容区首行最左端，焦点归还正确。
- **AC11.2**：8 个自管左侧栏模块全部符合同一“左头最右收起、主区首行最左展开”空间契约，右侧面板开关全部保持在右侧。
- **AC11.3**：`packages/workbench/test/app-shell-motion.test.tsx` 等定向单测通过；窄屏抽屉与既有 `section-nav-button` E2E 回归全部绿灯；视觉效果与确认原型 `v5` 一致并通过 `node scripts/check-ui-authors.mjs`。
