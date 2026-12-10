# 插件中心桌面页首动作裁切

修复提交 `61fc81754cfa62ddd96654327f9a174996818c1a`，包含插件中心局部组件、CSS 和一份定向 Playwright 用例。

## 原因与改动

Lead 的 1360×840 实拍显示左侧目录与详情正常占位，三个动作沿详情右缘纵向溢出。签收原型在同一尺寸下可读出右侧按钮文字。真实组件中，`PageHead` 让标题占剩余空间，右侧动作由内容决定宽度；原动作子容器的 `data-control-toolbar` 建立了 inline-size 包含，导致按钮无法为父级贡献自然宽度。详情容器的 overflow 随后裁掉越界文字。

`PluginCenterModule.tsx` 将工具栏查询容器移至随详情列伸展的页首外层，三个按钮直接由 PageHead 动作组排版。`plugin-center.css` 为该页首开启换行，动作组以详情列可用宽度为上限。修改只在插件中心生效。布局选择参考了 Modern Web Guidance 对内联尺寸包含和响应式换行的说明。

## 验证

已核对签收原型与 Lead 的修复前实拍、PageHead 的实际 DOM 结构、工具栏查询容器和滚动父级。提交通过定向 `git diff --check`。

新增 `tests/e2e/workflows/plugin-center-layout.spec.ts`，用例「插件中心页首动作在桌面完整同行，窄屏换行后仍可命中」。它在 Claude 明暗与三档密度下检查 1360×840 桌面的按钮边界、文字范围、同排行及左右两端与文字的真实命中，并覆盖四个系统页签、390px 插件列表抽屉及发现页往返。

## 未运行

按任务分工，实施者未运行 E2E、构建或重新取图。Lead 的定向命令为 `pnpm e2e tests/e2e/workflows/plugin-center-layout.spec.ts --workers=1`。修复后的实际几何、明暗三密度截图及最终验收以 Lead 对该提交的复验为准。
