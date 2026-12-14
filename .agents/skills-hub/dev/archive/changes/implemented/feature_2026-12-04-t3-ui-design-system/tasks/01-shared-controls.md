# 01 共享控件尺寸、状态与反馈

**写者与检出** · A / W1，`wave-t3-ui`，`t3/ui`。直接依赖无。02、03、04、05、06 使用 [共享接口](../plan.md#接口约定)。基线为 `main` 的 `28868215`。

**交付** · 同一工具组中的按钮、图标按钮、下拉和搜索框对齐。表单、标签、反馈与浮层在键盘、触摸及减少动态下行为一致。承接 D2、D6 的尺寸与命中层、D7 共享空态，以及 [A01](../spec.md#a01)、[A02](../spec.md#a02)、[A04](../spec.md#a04)、[A05](../spec.md#a05)、[A06](../spec.md#a06)、[A07](../spec.md#a07)、[A08](../spec.md#a08)。场景为组件样板、工作台和会话标签、设置工具与窗口内浮层。

## 写入与清理

- 独占 `packages/ui/src/styles/{tokens,base}.css`、`styles/components/{btn,icon-etc,tabs,feedback,overlays}.css` 的相关规则、`components/{ui,controls,TabStrip,Segmented,feedback,Dialog,motion}.tsx`。在既有导出模块提供 API。主题参数确需修改时由本票维护 `packages/ui/src/themes/`、`scripts/gen-themes.ts` 及 `pnpm gen:themes` 产物。测试只改本票文件，样式入口按 [所有权](../plan.md#文件归属与交接) 交接。
- 02 独占设置组件与外观字段，03 独占 DataTable 与 `data.css`，04 独占 SlideDrawer 与外壳。沿用 `core.css` 已有的 `--control-h` 字段渲染路径及搜索盒扣除两条边框的规则。需要跨文件清理时按计划交接。
- 同批删除被替换的按钮覆盖、通用按压选择器、游离在标签底色外的关闭位和重复反馈分支。现有 Dialog 提交、取消、嵌套日期浮层、文件预览与仍有调用的 ChoiceSwitch 继续使用。动画状态沿用 MotionProvider。

## 原型与代码起点

[用户确认的 task05](../prototype-review.md#用户确认结论)。[组件样板](../prototype/views.js) 的 `componentView`、`.demo-matrix`、`.empty-pair`，[样式](../prototype/workbench.css) 的 `.tab-item`、`.tab-close`、`@container toolbar`，[反馈与浮层](../prototype/app.js) 的 `copyPath`、`showFloating`、`openSampleDialog`，[圆角](../prototype/scenes.css) 的 `.round-example`。

- 现有 [尺寸 token](../../../../../../../../packages/ui/src/styles/tokens.css#L32)、[按压规则](../../../../../../../../packages/ui/src/styles/components/btn.css#L45)、[Button 与输入](../../../../../../../../packages/ui/src/components/ui.tsx#L11)、[Hint 与分段](../../../../../../../../packages/ui/src/components/controls.tsx#L19)、[搜索框盒](../../../../../../../../packages/ui/src/styles/components/core.css#L234)。
- [TabStrip](../../../../../../../../packages/ui/src/components/TabStrip.tsx#L75) 管选择、菜单、关闭与回焦，[tabs.css](../../../../../../../../packages/ui/src/styles/components/tabs.css#L58) 管选中色及关闭位。[feedback](../../../../../../../../packages/ui/src/components/feedback.tsx#L8)、[EmptyState](../../../../../../../../packages/ui/src/components/ui.tsx#L94)、[Dialog](../../../../../../../../packages/ui/src/components/Dialog.tsx#L37) 为共享起点。没有本 Change 的通用 Copy→Check 同槽反馈，复用反馈模块承接异步结果，由模块负责真实剪贴板写入。

## 验收

- [ ] 固定窗口，在 819／820px 工具容器内测普通控件分别 36／32px、图 18／16px，边框计高。28／14 仅用于紧凑行内工具，20／12 用于微型反馈与徽标。触摸档普通 44／18，粗指针默认密度仍能点中可见盒外、44×44 命中盒内的角落，相邻盒不重叠。
- [ ] 默认、hover、focus-visible、pressed、selected/open、disabled、loading、成功与失败可区别。普通按压 0.97，带 `aria-haspopup` 的盒稳定。键盘控件保留 2px 内圈，程序化标题获得焦点而无描边。组合共边一条缝，内角扣减实际内缩，焦点完整。
- [ ] 标签关闭位在选中底色内，悬停前后标签几何不变，触摸可见。390px 选中项完整滚入，成功关闭聚焦下一可用标签，取消回原入口，快速切换保留草稿。
- [ ] 复制真实成功后同槽出现 Check 约 1000ms，失败可重试。局部空态图标、一句说明、最多一个动作。整页变体适用于首次使用或工作区零内容。锚定菜单和 Tooltip 不被父级裁切。对话框 200ms、.98→1，Esc 和取消回焦，系统减少动态时保留状态文字并立即呈现终态。

## 验证入口与风险

- 实施者逐个加锁跑 `pnpm exec vitest run packages/ui/test/dialog-motion.test.tsx`、`packages/ui/test/shared-layout.test.tsx`。拟新增 `packages/ui/test/control-feedback.test.tsx` 复核回执失败、复位计时、卸载后迟到结果。E2E 只写。
- Lead 跑拟新增 `tests/e2e/workflows/t3-ui-01-controls.spec.ts`，用例「T3 共享控件容器断点、焦点与粗指针命中」「T3 标签关闭槽、390px 滚入与取消归焦」。回归 [layout-tab-menu.spec.ts](../../../../../../../../tests/e2e/knowledge/layout-tab-menu.spec.ts#L134) 的「U01 工作台 12 个标签单行溢出、多行稳定与重开保留」。真实剪贴板由 05、06 联验。
- 防止全局选择器波及富文本编辑器、焦点被压住及浮层误关闭。覆盖四主题明暗与字号上下限。[验证职责](../plan.md#验证与发布)
