# 02 统一 Apple 物理动效令牌、精细化减少动效与零重排基础组件

规格：[spec.md](../spec.md#s01--统一物理动效引擎精细化减少动效与零重排基础)、[design.md](../design.md#二统一-motion-token-与物理曲线规范tokenscss--motion_tokens)、[decisions.md](../decisions.md)（D03、D04、D05）
共享上下文：[reuse.md](../reuse.md)（`motion`、`physics-based-easing`、`individual-transform-properties`、`animate-to-intrinsic-sizes`）、[guide.md](../guide.md#四现代前端与-apple-级动效编码实战红线)
交付：在 `packages/ui` 建立全仓唯一的 Apple 物理曲线与语义动效令牌，彻底修复 `base.css` 减少动效冻死 Spinner 与扼杀 80ms 淡变的系统性缺陷，清理所有重复/僵尸 keyframes，并将 5 处触发布局重排或全树重绘的共享组件改造为纯合成层实现。
直接依赖：[01 原型校准与 Gemini 顾问评审](01-prototype-alignment-and-gemini-advisory.md) 中 `decisions.md`（D03）锁定的 `linear()` 物理弹簧曲线精确参数与 `prototype-review.md` 确认记录。
边界：独占写入 `packages/ui/src/styles/{tokens.css,base.css}`、`packages/ui/src/styles/components/{btn.css,core.css,global.css,toggle.css,collapsible-header.css,data.css,tabs.css,swipe-categories.css,sortable.css,swipe-row.css,master-detail.css}` 及对应组件 `packages/ui/src/components/{motion.tsx,controls.tsx,CollapsibleRow.tsx,MasterDetailPane.tsx,SwipeActionRow.tsx,SortableList.tsx}` 与 `packages/ui/test/**`；不改动 `Dialog`/`SlideDrawer`/`feedback`（归票 `03`）。
当前代码指针（`main@b2b1352b`）：
- `packages/ui/src/styles/tokens.css:54-65`、`packages/ui/src/components/motion.tsx:7-18`
- `packages/ui/src/styles/base.css:2-7,33-40`（核弹 reduced-motion 与 `hu-spin`）
- `packages/ui/src/styles/components/global.css:1-173`（重复 `spin`/`execution-spin` 与旧 keyframes）
- `packages/ui/src/styles/components/core.css:56-58,1089-1205,1445-1505`（旧硬编码、全局 `display: none` 黑名单、过宽 `transform` 过渡）
- `packages/ui/src/styles/components/collapsible-header.css:53,86-111`（滚动改 `font-size`）
- `packages/ui/src/styles/components/toggle.css:13-91`（重复 `.toggle span` 与按压改 `width`）
- `packages/ui/src/components/controls.tsx:93-136`（`ChoiceSegmented` 动画 `width`）
- `packages/ui/src/components/MasterDetailPane.tsx:64-66`（`filter: brightness`）
- `packages/ui/src/components/CollapsibleRow.tsx:36-43`（WAAPI 动画 `height`）
- `packages/ui/src/styles/components/swipe-categories.css:78,90`（闲置常驻 `will-change`）
- `packages/ui/src/components/SwipeActionRow.tsx:168-180`（缺少 `[data-armed]` 越阈反馈）

## 实施要点
1. **统一 Motion Tokens**：在 `tokens.css` 与 `MOTION_TOKENS` 补齐 `--motion-instant/fast/exit/enter/peer/move/settle/reduced-fade/stagger` 与 `--ease-out`、`--ease-exit`、`--ease-spring-snappy`、`--ease-spring-smooth`、`--ease-spring-settle`（CSS 中 `linear()` 前附 `cubic-bezier` 回退）。合并重复 spin 动画为唯一 `hu-spin`，清理 `global.css` 僵尸 keyframes。
2. **重构减少动效（D04）**：替换 `base.css:3-6` 核弹规则与 `core.css:1500` 的 `0.01ms` 规则；同步匹配 `html[data-motion="reduced"]`、`@media (prefers-reduced-motion: reduce)` 及 `::before`/`::after`/`::backdrop`——关闭空间位移/缩放/弹跳，**保留** 80ms 淡入淡出、颜色/背景过渡与温和可见的加载态（Spinner 降频或稳态呼吸，绝不冻死）。同时移除 `core.css:1445` 隐藏 `.hu-page-head p` / `.hu-field-description` 的黑名单规则（交由票 `04`–`11` 做源头文案减法）。
3. **清零 5 处重排/高代价动效（D05）**：
   - `collapsible-header.css` 改纯 `transform: scale()` + `opacity`；
   - `ChoiceSegmented` 改 `transform: translateX() scaleX()` 且首帧测量完成前禁用过渡；
   - `toggle.css` 合并重复块，按下改 `scaleX(1.12)` + 对应 `transform-origin`；
   - `MasterDetailPane` 改轻量 `::after` 遮罩层 `opacity`（移除 `filter: brightness`）；
   - `CollapsibleRow` 改用受控 `grid-template-rows: 1fr → 0fr` / `interpolate-size` 平滑收拢。
4. **基础微交互与 `tabular-nums`**：清理 `core.css:1461` 过宽的全局 `transform` 过渡；基态声明单位 `scale: 1`；补齐 `data.css` 行与操作、`tabs.css` 标签与关闭图标、`swipe-categories.css` 标签悬停与计数 `tabular-nums`、`SortableList` 抬起/落位、`SwipeActionRow` 右滑越阈 `[data-armed]` 反馈；`swipe-categories.css` 仅在拖动期启用 `will-change: transform`。提供共享 `.hu-skeleton` 柔光骨架类（减少动效下静态）。

## 验收
- [ ] `tokens.css` 与 `MOTION_TOKENS` 完全同步；`global.css`、`toggle.css`、`core.css` 无重复 spin 或散落硬编码时长；`core.css` 不再隐藏 `.hu-field-description` 与 `.hu-page-head p`。
- [ ] 在 `html[data-motion="reduced"]` 与 `@media (prefers-reduced-motion: reduce)` 下验证：按钮点击无缩放但保留背景色过渡；Toast 保留 80ms 淡变；`.hu-spin` 仍保持可见加载动态不冻僵。
- [ ] DevTools / 单测验证：`ChoiceSegmented`、`toggle.css`、`collapsible-header.css`、`MasterDetailPane`、`CollapsibleRow` 零 `width`/`height`/`font-size`/`filter: brightness` 逐帧动画；`ChoiceSegmented` 初次渲染非首项不发生从 `x=0` 滑入的误动画；`SwipeActionRow` 滑过阈值出现 `[data-armed]` 态。
- [ ] 对应定向单测（`packages/ui/test/` 逐文件运行）全部通过；补写相应 Playwright 动效与减少动效回归 spec（不自行跑全量 E2E，报告清单交 Lead）。

## 验证入口
- 实施者定向单测（每次 1 个文件）：`pnpm exec vitest run packages/ui/test/<受影响测试文件>`。
- Lead 后续整合验：`pnpm lint`、`tests/e2e/workflows/` 动效与减少动效用例、Chromium Performance trace。
