# 01 知识库多行标签页顶栏布局修复

- **优先级**：P1（布局阻塞）
- **所属规格**：[spec.md §S1](../spec.md#s1-知识库多行标签页顶栏布局修复) · [design.md §2.1](../design.md#21-s1--知识库多行标签页顶栏布局)
- **来源**：[image-13.jpg](../source/image-13.jpg)、[image-14.jpg](../source/image-14.jpg)
- **直接依赖**：无（纯布局缺陷修复，不依赖 UI 原型确认，可立即开工）
- **写入边界**：
  - `packages/workbench/src/shell/AppShell.tsx`
  - `packages/workbench/src/shell/shell.css`（注意：与 02、03 涉及同包样式时由 Lead 统一整合）
  - 对应 Vitest 单测与 Playwright spec

## 背景与根因

`AppShell.tsx` 中 `compactHeader` 条件写死了 `s.tabLayout === "single"`。开启多行标签页（`s.tabLayout === "multi"`）后，`data-inline-status` 被移除，导致 `.hu-breadcrumb-bar` 从顶栏第 1 行第 2 列（`grid-area: 1 / 2`）掉落到独立的第 2 行，在主工作台标签栏下方凭空多出一整条空白栏，并将专注模式、`+`、主题切换按钮全部下移。

## 目标行为

1. 移除 `compactHeader` 对 `s.tabLayout === "single"` 的错误限定，使宽屏桌面模式无论单行还是多行标签页均保持紧凑单行顶栏（`data-inline-status`）。
2. 在 `shell.css` 核实 `.shell-module-area[data-inline-status] > .hu-breadcrumb-bar` 具备 `align-self: start` 与稳定高度，避免模块标签本身换行或宽度边界时出现错位跳动。
3. 多行标签页仅让知识库文档标签条（`DocumentTabs`）向下自然折行；窄屏（`<= 820px`）与触摸模式行为不变。

## 验收标准

- **AC1.1**：桌面宽屏下开启多行标签页并打开 6+ 篇知识库文档，主工作台标签栏与文档标签栏之间无多余空白行，专注模式、`+`、主题切换按钮留在顶栏右侧（与单行模式纵坐标一致）。
- **AC1.2**：在单行与多行标签页之间来回切换，顶栏高度和右侧工具栏位置保持稳定，无布局跳动；窄屏下拉入口与焦点正常。
- **验证入口**：
  - 实施者运行定向 Vitest 单测（检查 `compactHeader` / `data-inline-status` 在 `single` 与 `multi` 下均生效）；
  - 编写 Playwright E2E spec 覆盖多行标签页布局断言，报告 spec 路径和用例名交 Lead 执行。
