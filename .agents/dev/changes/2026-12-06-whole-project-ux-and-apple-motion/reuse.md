# 复用评估与现代 Web 平台能力台账

> 严格按照 `AGENTS.md` 六级复用优先级（① Huhu 现有实现 → ② `temp/sources` → ③ 现有成熟开源依赖 → ④ 开源项目 → ⑤ 小范围适配 → ⑥ 自行开发）与 `zh-modern-web-guidance` 规范整理。本 Change **原则上不引入任何新的重量级动画框架或 UI 库**，最大化激活并精修 Huhu 现有原语与现代浏览器原生能力。

---

## 1. Huhu 现有资产复用与去重盘点（优先级 ①）

| 能力领域 | Huhu 现有实现 | 当前问题 | 本次处理策略 |
| --- | --- | --- | --- |
| 模态对话框 | `packages/ui/src/components/Dialog.tsx`（原生 `<dialog>` + WAAPI）与 `motion.tsx` `MotionDialog`（Radix，0 使用） | 双轨并存；`Dialog` 不支持中断接续、关闭偏慢（200ms）；30+ 处条件挂载导致退场失效 | **复用并强化 `Dialog`**（补中断接续 + 144ms 退场）；**直接删除 `MotionDialog` 与 `MotionSurface`**（不做兼容） |
| 侧边抽屉 | `packages/ui/src/components/SlideDrawer.tsx`（原生 `<dialog>` + 中断接续 WAAPI） | 已有优秀基础；缺触屏跟手滑出、缺 safe-area、backdrop 用原始 `ease-out/ease-in` | **复用并增强 `SlideDrawer`**（补触摸拖拽跟手关闭 + `safe-area` + 统一 token） |
| 主从视图推入 | `packages/ui/src/components/MasterDetailPane.tsx` | 已有中断接续与焦点交接；`masterFrame` 用 `filter: brightness` 触发重绘；缺左边缘滑动返回 | **复用并优化 `MasterDetailPane`**（改 `::after` opacity 遮罩 + 补左缘跟手滑动返回）；将 `Versioning` 窄屏接入 |
| 同级面板切换 | `packages/ui/src/components/CrossfadeSwitch.tsx` | `zoom` 从 `0.055` 缩放失真；`peer` 用 `linear`；中断不承接当前透明度；多处模块未接入 | **复用并精修 `CrossfadeSwitch`**（`0.96` 轻缩放 + `--ease-out` + 中断承接）；推广至 `Notes`/`Automations`/`Health`/`Storage` |
| 列表行移除折叠 | `packages/ui/src/components/CollapsibleRow.tsx` + `SwipeActionRow.tsx` | `CollapsibleRow` WAAPI 动画 `height`；`SwipeActionRow` 右滑越阈无视觉武装反馈 | **复用并升级**（改用 `grid-template-rows`/`interpolate-size` 减少抖动；`SwipeActionRow` 补 `[data-armed]` 反馈；Tasks 完成退出接入） |
| 滚动吸顶头图 | `packages/ui/src/components/CollapsibleHeader.tsx` + `collapsible-header.css` | 滚动驱动动画修改 `font-size` 触发每帧重排 | **复用并改为合成层**（`transform: scale()` 或双层 `opacity` 交叉） |
| 分段控件与开关 | `packages/ui/src/components/Segmented.tsx`、`controls.tsx`（`ChoiceSegmented`/`ChoiceSwitch`） | `ChoiceSegmented` 动画 `width` 且首帧易误滑；`toggle.css` 动画 `width` 且样式重复；部分页面退回原生 `<input>` | **复用并改造为合成层**（`scaleX()` + 首帧静默）；全仓替换原生 radio/checkbox switch，并恢复 `HomeCLI` 滑块 |
| Toast 与复制反馈 | `packages/ui/src/components/feedback.tsx`（`sonner` + `CopyFeedbackButton`） | 3 个重叠且固定浅色的 `WorkbenchToaster` + 编辑器第 4 个 `<Toaster>`；复制图标切换无微动效 | **收敛为全壳层唯一 `WorkbenchToaster`**（响应深浅色），删除编辑器独立 `<Toaster>`；强化 `CopyFeedbackButton` 图标交叉缩放微动效 |
| 搜索框、下拉、组合框 | `SearchBox`、`Select`、`Combobox`、`DateFields` | 多个插件手写原生 `<select>` / `<input type="search">`；`Combobox` 获焦即误开；弹出层无动画 | **统一全仓使用共享控件**；修正 `Combobox` 打开时机；接入统一 `AnchoredPopover` 动效 |
| 共享元素转场 | `packages/ui/src/components/shared-element.ts` | 已在 Notes 图片详情实现 `document.startViewTransition()` | **保留复用**，并在支持环境中探索 `element.startViewTransition()` 局部列表/卡片重排增强 |
| 拖拽排序与分组横滑 | `SortableList.tsx`、`SwipeCategoryBar.tsx` | `SortableList` 抬起无微过渡；`SwipeCategoryBar` 常驻 `will-change: transform` 占显存 | **复用并微调**（补抬起/落位微过渡；仅拖动时启用 `will-change`） |

---

## 2. 现有已安装开源依赖核查（优先级 ③）

检查仓库现有依赖（无需新增外部动画运行时）：
- **`@radix-ui/react-tooltip`、`@radix-ui/react-roving-focus`、`@radix-ui/react-switch`、`@radix-ui/react-popover` / `@radix-ui/react-dropdown-menu`**（如已装直接复用；或基于原生 `[popover]` + CSS Anchor Positioning 封装轻量 `AnchoredPopover`，避免重包膨胀）
- **`sonner`**：已有，继续作为全仓唯一 Toast 引擎，修正样式层与单实例架构。
- **`lucide-react`**：全仓唯一图标集，修复 `LaunchPage`（`AlertCircle`→`X`）、`SafeSettingsPage`（`Settings`→`Lock`）等误用图标，统一单图标旋转替代双图标硬切。
- **`echarts`**（账本图表）：已有，解除 `report-chart-options.ts:22` 的硬编码 `animation: false`，改为按 `useMotionPolicy().reduced` 动态启用 Apple 风格轻量入场/更新过渡。
- **`@tanstack/react-table` / `@tanstack/react-virtual`**：已有，保留虚拟化机制，优化刷新期间数据驻留不白屏。

**明确不引入的依赖**：不引入 `framer-motion` / `motion` 或 `gsap` 等重型 JS 动画框架——Electron 44.9.1（Chromium 152）与现代浏览器原生支持的 **CSS `linear()` 物理弹簧 + WAAPI（`Element.animate()`）+ `@starting-style` + `transition-behavior: allow-discrete` + View Transitions + Scroll-Driven Animations** 足以实现零运行时开销、合成器线程满帧的 Apple 级手感。

---

## 3. Modern Web Guidance 能力采纳与双宿主回退矩阵

> 依据 `AGENTS.md`：「Electron 专用前端能力按桌面端实际捆绑的 Chromium 版本核对（实测 Electron `44.9.1` → Chromium `152.0.7977.167`）。Web 端按 Baseline Widely available，并对范围外的特性遵循指南的回退建议。」以下全部条目已于 2026-12-06 通过 `pnpx modern-web-guidance@latest retrieve` 核实。

| 现代 Web 特性 | 对应指南 ID | Baseline 状态与支持矩阵 | Electron 桌面（Chromium 152） | 独立 Web / H5 回退策略 | 在 Huhu 中的落点 |
| --- | --- | --- | --- | --- | --- |
| CSS `linear()` 物理弹簧缓动 | `physics-based-easing` | **Baseline Widely available**（2023-12 起：Chrome 113 / Firefox 112 / Safari 17.2） | 原生支持 | 无需 JS polyfill；在 CSS 规则中先写 `cubic-bezier(...)` 声明再覆写 `linear(...)`（不跨变量隐藏，以防老旧内核整条丢弃） | 全仓 `--ease-spring-snappy` / `--ease-spring-smooth` / `--ease-spring-settle` |
| 独立变换属性 `translate` / `scale` / `rotate` | `individual-transform-properties` | **Baseline Widely available**（2022-08 起：Chrome 104 / Firefox 72 / Safari 14.1） | 原生支持 | 无需 polyfill；**强制要求**：任何会在交互态变化 `scale`/`translate`/`rotate` 的元素，须在基态声明单位变换（`scale: 1` 等）防止层叠上下文突变 | 按钮按压、图标旋转、微反馈缩放、悬停微抬 |
| 减少动效精细分层 `@media (prefers-reduced-motion: no-preference / reduce)` | `motion` | **Baseline Widely available** | 原生支持 | 结合 `html[data-motion="reduced"]` 与媒体查询：禁用位移/缩放/弹跳，**保留**色值/透明度 80ms 轻柔过渡与真实加载态 | `base.css`、`tokens.css`、所有模块样式 |
| 原生 `[popover]` 顶层与轻量关闭 | `natural-interactions`, `content-first-noise-reduction` | **Baseline Newly available**（2025-01 起：Chrome 116 / Firefox 125 / Safari 17 / iOS 18.3） | 原生支持 | 特性检测 `Object.hasOwn(HTMLElement.prototype, "popover")`；若缺失仅按需动态加载 `@oddbird/popover-polyfill` 或退回到现有受控 portal + Escape/外点关闭；CSS 组合 `:is(:popover-open, .\:popover-open)` | `AnchoredPopover`、工具栏菜单、快速目录切换、行更多菜单 |
| CSS Anchor Positioning（`position-area` + `position-try-fallbacks`） | `viewport-aware-dropdowns` | **Limited availability**（Firefox 尚未完全支持；Chrome 133+ 隐式锚定 / 157 完整） | 原生支持 | **强制用 `@supports (position-area: block-end)` 包裹 `inset: auto; margin: 0;` 与 `position-area`**；不支持时通过 `beforetoggle` / `getBoundingClientRect()` JS 定位回退，绝不让浮层孤立在 `(0,0)` | 所有下拉菜单、右键菜单、日期浮层、Combobox 列表 |
| 顶层离散进出动画 `@starting-style` + `transition-behavior: allow-discrete` + `overlay` | `animate-to-from-top-layer` | `@starting-style` / `transition-behavior` Newly available（2024-08）；`overlay` 与 Firefox `display` 离散过渡为 **Limited** | 原生支持 | `transition-behavior: allow-discrete` 独立声明（不写进 `transition` 简写）；通过 `canTransitionDisplay()` + `CSS.supports('overlay', 'auto')` 检测，缺口环境走 `data-closing` + `getAnimations()` 结算后关闭（`Dialog`/`SlideDrawer` 现有 WAAPI 已天然兼容） | `Dialog`、`SlideDrawer`、`AnchoredPopover`、`ContextMenu` |
| 内在尺寸平滑展开 `interpolate-size: allow-keywords` / `calc-size()` | `animate-to-intrinsic-sizes` | **Limited availability**（Chrome 129+ / Edge 129+；Firefox / Safari 暂不支持） | 原生支持 | 渐进增强：常规展开折叠优先使用 `grid-template-rows: 0fr → 1fr`（Baseline Widely available）或为 `<details>` 加 `interpolate-size: allow-keywords`（不支持浏览器优雅降级为即时展开，零功能破坏） | `<details>` 高级表单、收件箱待处理区、任务分组/子链、账本条件字段 |
| 组件作用域视图过渡 `element.startViewTransition()` | `scoped-component-transitions` | **Limited availability**（Chrome 147+；桌面 Chromium 152 原生支持，Firefox/Safari 暂不支持） | 原生支持（Chromium 152） | 特性检测 `'startViewTransition' in Element.prototype`，不落回 `document.startViewTransition()`（避免锁死整页与遮挡顶层）；不支持时优雅回退为即时更新或轻量 CSS 过渡；搭配 `transition.ready.catch(() => {})` 与 `::view-transition-*` reduced-motion 守卫 | 列表局部重排、卡片局部增删、筛选重排增强 |
| 同文档视图过渡 `document.startViewTransition()` + `view-transition-class` | `group-element-transitions` | **Baseline Newly available**（2025-10 起：Chrome 125 / Firefox 144 / Safari 18.2） | 原生支持 | 特性检测 `typeof document.startViewTransition === "function"`；禁用 `:root` 默认过渡并设 `::view-transition { pointer-events: none; }` 保持非过渡区可交互 | `shared-element.ts` 图片共享转场、仪表板卡片编辑重排 |
| 滚动驱动动画 `animation-timeline: scroll()` | `motion` | **Limited availability**（Chromium 支持，Safari/Firefox 渐进中） | 原生支持 | 已有 `@supports (animation-timeline: scroll())` 渐进包裹（`collapsible-header.css`），本次将动画属性由 `font-size` 改为纯 `transform`/`opacity` | `CollapsibleHeader` 图片/头图滚动收束 |
| 无障碍与焦点规范（WCAG 2.2 AA） | `accessibility` | 通用标准 | 全端强制 | 2.5.3 Label in Name、2.5.8 目标尺寸 ≥24px / 粗指针 44px、`touch-action: pan-y`（不滥用 `none`）、`:focus-visible` ≥3:1 对比度、合理 `aria-live` 避免播报泛滥、语义原生控件优先 | 全仓所有控件、列表、浮层与表单 |
