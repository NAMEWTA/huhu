# 03 唯一自适应 Toast、可打断模态/抽屉/切换与锚定浮层原语

规格：[spec.md](../spec.md#s02--唯一自适应-toast可打断模态与锚定浮层原语)、[design.md](../design.md#三共享控件与反馈统一规范)、[decisions.md](../decisions.md)（D01、D02、D03、D11）
共享上下文：[reuse.md](../reuse.md)（`animate-to-from-top-layer`、`viewport-aware-dropdowns`、`persistent-toast-notifications`、`natural-interactions`）、[guide.md](../guide.md#四现代前端与-apple-级动效编码实战红线)
交付：在 `packages/ui` 收束并交付全仓唯一的自适应深浅色 `WorkbenchToaster`、可打断的 `Dialog`、带触屏跟手手势的 `SlideDrawer` 与 `MasterDetailPane`、全新统一的 `AnchoredPopover`/`ContextMenu` 原语、精修的 `CrossfadeSwitch`/`StepFlow`/`CopyFeedbackButton`/`Combobox`/`DateFields`/`TabStrip`，并彻底删除孤立的 `MotionDialog`/`MotionSurface`/`ActionButton`/`IconActionButton`。
直接依赖：[02 统一 Apple 物理动效令牌](02-motion-tokens-and-reduced-motion-engine.md) 交付的 `tokens.css`、`MOTION_TOKENS` 与精细化减少动效规则。
边界：独占写入 `packages/ui/src/components/{Dialog.tsx,SlideDrawer.tsx,MasterDetailPane.tsx,CrossfadeSwitch.tsx,StepFlow.tsx,feedback.tsx,ui.tsx,controls.tsx,Combobox.tsx,DateFields.tsx,TabStrip.tsx,clipboard.tsx,motion.tsx}`（及拟新增 `AnchoredPopover.tsx` / `ContextMenu.tsx`）、`packages/ui/src/styles/vendor-overrides.css`、`packages/ui/src/styles/components/{overlays.css,feedback.css,step-flow.css}` 与 `packages/ui/src/index.ts`、`packages/ui/test/**`。
当前代码指针（`main@b2b1352b`）：
- `packages/ui/src/components/feedback.tsx:10-162`（`WorkbenchToaster` 默认 `mode="light"`；`CopyFeedbackButton` 硬切图标）
- `packages/ui/src/styles/vendor-overrides.css:26-76` 与 `packages/ui/src/styles/components/overlays.css:59-82,104-162,406-423`（`.toast` 冲突与 `height` 过渡、硬编码 backdrop easing）
- `packages/ui/src/components/motion.tsx:72-229`（删除 0 使用的 `MotionSurface`、`MotionDialog`）
- `packages/ui/src/components/controls.tsx:58-84`（删除 0 使用的 `ActionButton`、`IconActionButton`，让 `IconButton` 统一按需承接 `<Hint>`）
- `packages/ui/src/components/Dialog.tsx:90-171`（200ms 退场偏慢、重入不采样当前计算态）
- `packages/ui/src/components/CrossfadeSwitch.tsx:111-148`（`scale(0.055)` 失真、`linear` peer 曲线、重入不承接当前 opacity）
- `packages/ui/src/components/SlideDrawer.tsx` & `MasterDetailPane.tsx`（补触屏跟手滑动关闭 / 左缘右滑返回手势 + `safe-area`）
- `packages/ui/src/components/{TabStrip.tsx,Combobox.tsx,DateFields.tsx,clipboard.tsx}`（条件卸载弹窗与无动画弹出层；`Combobox` 获焦误开）

## 实施要点
1. **唯一自适应 `WorkbenchToaster`（D01）**：让 `WorkbenchToaster` 默认订阅 `appearanceController()` 解析出的实时 `light`/`dark` 模式，叠加 `env(safe-area-inset-bottom)` 手机偏移，提供标准 5 秒 `action`（撤销）样式；删除 `overlays.css:59-82` 冲突的 `.toast` keyframe，清理 `vendor-overrides.css` 中的硬编码 bezier 与 `height` 动画。
2. **清理双轨与强化 `Dialog`（D02）**：删除未使用的 `MotionDialog`、`MotionSurface`、`ActionButton`、`IconActionButton`（核对全仓导出引用确保零残留）。`Dialog` 入场用 `MOTION_TOKENS.enter (180ms)` + `--ease-spring-snappy`，退场用 `MOTION_TOKENS.exit (140ms)` + `--ease-exit`，打断重入时采样当前计算 `opacity`/`transform` 平滑反向；修复 `TabStrip.tsx:535` 与 `clipboard.tsx:67` 的条件卸载弹窗。
3. **全新统一 `AnchoredPopover` 与 `ContextMenu`（D02）**：
   - 采用原生 `[popover]` + CSS Anchor Positioning（`@supports (position-area: block-end)` 包裹 `inset: auto; margin: 0;` 与 `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline`）+ 不支持浏览器 JS 边界翻转回退；
   - 依据实际贴合边动态设定 `transform-origin`，实现从触发角 `scale(0.94) → 1` + `opacity` 展开与 `140ms` 退场（`@starting-style` + 独立 `transition-behavior: allow-discrete` + `overlay`，以及 `data-closing` 回退）；
   - 完整键盘导航（方向键、Home/End、Enter/Space、Esc 归还焦点）；第一时间接入 `TabStrip`、`Combobox`（同时修复被动 `onFocus` 误开）、`DateFields`；清理孤立的 `[data-huhu-popover]` 死样式。
4. **精修 `CrossfadeSwitch`、`StepFlow`、`CopyFeedbackButton` 与触屏手势（D03、D11）**：
   - `CrossfadeSwitch`：`zoom` 收敛为 `scale(0.96 → 1)`，`peer` 改为 `--ease-out` + 轻度纵移（可配），中断切页承接当前计算 `opacity`；
   - `SlideDrawer` 补触摸拖拽跟手滑出关闭，`MasterDetailPane` `stack` 模式补左缘 24px 跟手右滑返回（均使用 `touch-action: pan-y`、速度/位移阈值判断、拖动期间 0ms 跟手、`pointercancel` 安全回位）；
   - `StepFlow` 增加步骤切换容器高度平滑衔接与进度条色值过渡；
   - `CopyFeedbackButton` 在固定图槽内为 `Copy ↔ Check` 加微缩放交替及 `pending` 加载微反馈。

## 验收
- [ ] 全仓检索确认 `MotionDialog`、`MotionSurface`、`ActionButton`、`IconActionButton` 为 0；`WorkbenchToaster` 切换深浅色主题时实时同步暗/亮样式，无 `.toast` 重复动画竞争。
- [ ] 连续快速开关 `Dialog`、`SlideDrawer`、`AnchoredPopover`、`CrossfadeSwitch` 5 次（中途 80ms 反向）：无闪跳、无内容闪空、无焦点丢失、无残留 `inert` 或遮罩。
- [ ] 靠视口底/右边缘打开 `AnchoredPopover`/`ContextMenu`/`DateFields` 自动翻转且展开原点随翻转角变化；`Combobox` 被 Tab 经过不误弹出，点击/输入/方向键正常打开。
- [ ] 触屏仿真下 `MasterDetailPane`（stack）左缘右滑实时联动主从两层并能松手返回或弹回；`SlideDrawer` 向所属边拖拽跟手关闭或弹回，不影响内容竖向滚动。
- [ ] 定向单测逐文件通过；新增原语与中断行为的单元测试及 Playwright spec 清单供 Lead 验收。

## 验证入口
- 实施者定向单测：`pnpm exec vitest run packages/ui/test/<对应单测>`。
- Lead 后续整合验：桌面 + Web/H5（390px 触屏仿真）打断与翻转实测 + `pnpm lint`。
