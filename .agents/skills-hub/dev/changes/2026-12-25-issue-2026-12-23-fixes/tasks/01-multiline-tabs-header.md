# 01 知识库多行标签页顶栏布局修复

无前置任务。界面对应[走查记录](../prototype-review.md)中的 S1，确认后再实现可见变化。

AppShell.tsx 仍含 section-nav-button。多行标签撑高时工具保持首行，切回单行无空行，宽屏收放归 11。

扩展已有定向入口 `pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

- **优先级**：P1（布局阻塞）
- **所属规格**：[spec.md §S1](../spec.md#s1-知识库多行标签页顶栏布局修复) · [design.md §2.1](../design.md#21-s1--知识库多行标签页顶栏布局)
- **来源**：[image-13.jpg](../source/image-13.jpg)、[image-14.jpg](../source/image-14.jpg)

## 当前分支与改动范围

`packages/workbench/src/shell/{AppShell,WindowTitleBar,ShellTabs}.tsx`、`window-title-bar.css`、`module-navigation.css` 与 `plugins/notes/src/ui/{NotesModuleHeader.tsx,tabs/TabStrip.tsx}`。主栏用 `WindowTitleBar` 装配 `ShellTabs`、通知、资料库与全局动作。知识库另有文档标签。旧截图空行需在当前分支复现。先用同一窗口、缩放、标签与密度复核，不依赖历史选择器。

1. 固定主模块和状态控件，打开 6 篇以上文档，记录标题栏、工作区和文档条的上下边界，再双向切换单行与多行。比较右侧操作高度、首行纵坐标和新增标签行高。
2. 分开复核 12 个工作台标签的溢出、多行、激活和重开。维持全局快捷操作、窗口拖动、窄屏入口与键盘路径。
3. 如果能复现，按空白来自的容器最小范围修正。主栏看 `window-title-bar.css` 与 `module-navigation.css`，文档区看 `NotesModuleHeader` 与其子组件。不更改用户的标签偏好或文件。若当前布局已满足，留下回归断言和观察证据。

## 验收

- [ ] AC1.1 宽屏仅新增实际折行高度，无额外空行或遮挡。AC1.2 反复切换、窄屏展开与键盘焦点可用。
- [ ] 组件断言检查结构、按钮和可访问名称。真实几何按需由 Lead 在本环境定向复核 `tests/e2e/knowledge/layout-tab-menu.spec.ts` 的「U01 工作台 12 个标签单行溢出、多行稳定与重开保留」，在同文件补知识库 6 篇对照用例。未实测不能宣称问题已复现或已消除。
