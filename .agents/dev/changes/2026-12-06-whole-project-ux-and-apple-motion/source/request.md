# 原始需求来源快照

- **创建时间**：2026-12-06 10:07（UTC+08:00）
- **代码观察基线**：`main` @ `b2b1352b`（`Integrate domain automation, Linux server delivery, and workbench acceptance coverage`）
- **请求性质**：仅创建完整 Change 并完善详尽设计、交互、动效、规格、规划与实施引导文档；**本阶段严禁进行任何生产代码实施**。
- **已激活技能**：`dev-workflow`、`dev-huhu-mode`、`dev-intake`、`dev-ui-design`、`dev-spec`、`dev-plan`、`zh-modern-web-guidance`（已完成 `list`、`search` 与 12 篇核心现代 Web 指南的 `retrieve`）。

---

## 用户原文

> /dev-workflow 复杂应该留给我们系统，不要留给用户，用户体验至高无上。
> 按这条原则审查我们整个项目，同时也让Gemini当整个的方案、文案、交互顾问，重点看：
> - 系统能判断的，不留给用户
> - 此刻没用的，就不出现
> - 能替人做的，就直接做
> - 同一件事，处处一样
> - 按下去有回应，再按能收回
> - 不打断人手上的事
> - 常用的好做，会丢东西的难误碰
> - 界面自己说明自己
> 然后直接修好，修完亲手用一遍确认，再用GPT帮忙做一下审查。最后直接合并上线。
>
> 2. 把项目的动效整体做到苹果那种细腻、丝滑的水准。你自己审查整个项目，同时也让Gemini当整个的方案、文案、交互顾问，审完直接做。
> 怎么找：不要按部件去列，按"状态变化"去找。界面上任何东西的状态一变——出现、消失、移动、变大小、换内容、换图标、数值跳动、按下、悬停、加载、完成、出错——都问一句：这个变化用户看得懂吗？是突然跳过去的，还是有来有去、交代清楚了？顺着这个思路，大到页面切换，小到一个图标、一个数字、一个勾，都在范围里。
> 好动效的标准：
> - 动效是在解释发生了什么：东西从哪来、到哪去、和什么有关，而不是装饰。
> - 整个项目一套语言：同一类变化用同一种曲线和节奏，项目里已有的统一下来，不要每处自己发明。
> - 克制：快、轻、不抢戏；用户反复做的操作要更快，宁可少动也不乱动。
> - 跟手、可打断：拖动和调整大小时直接跟手，动画进行中再次操作也能自然接上。
> - 不付性能代价：只动必要的东西，长内容里也要稳定满帧，自己量过再交付。
> - 不引入新问题：不抖、不闪、不重排、不溢出，尊重系统的"减少动态效果"。
> - 手机、窄窗口、宽屏、深浅色都要成立。
>
> 现在请你帮我激活相关的 skill，然后创建一个 change。这个 change 要十分完整，方案要十分完善，相关的引导要十分详细，针对于当前最新的设计类、交互类。注意，只是帮我创建 change 和完善详细的文件文档，一定不能进行代码实施

---

## 与既有 Change 的关系

本 Change 建立在以下已完成或活跃 Change 的最新代码事实之上（观察于 `b2b1352b`），不修改旧 Change，而是作为新一轮全仓 UX 与 Apple 级动效升级的单一权威变更：

- [2026-12-02 交互与动效基础](../../../archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md)（引入 `MasterDetailPane`、`CrossfadeSwitch`、`SlideDrawer`、`CollapsibleRow`、`SwipeActionRow`、`SwipeCategoryBar`、`StepFlow` 与初版 `--motion-*` token）
- [2026-12-04 T3 UI 设计系统](../../../archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/design.md)（统一控件高度/密度、`SettingsGroup`、`DataTable`、Lucide 图槽与 A09 视觉基线）
- [2026-12-05 Web / H5 统一宿主 (#21)](../../2026-12-05-issue-21-web-h5-unified-host/spec.md)、[自动化重构 (#24)](../../2026-12-05-issue-24-automations-refactor/spec.md)、[插件默认启用 (#25)](../../2026-12-05-issue-25-plugin-default-enabled/spec.md)、[任务树与详情 (#27)](../../2026-12-05-issue-27-task-tree-and-detail/spec.md)（刚刚合入 `b2b1352b`，带来了大量尚未接入统一动效/控件体系的新页面与 H5 场景）

---

## Modern Web Guidance 检索记录

2026-12-06 在规划前已通过 `pnpx modern-web-guidance@latest` 完成检索并完整阅读以下 12 篇官方最新指南，所有设计方案与回退策略均以其为准：

1. `motion`
2. `natural-interactions`
3. `content-first-noise-reduction`
4. `animate-to-from-top-layer`
5. `animate-to-intrinsic-sizes`
6. `scoped-component-transitions`
7. `individual-transform-properties`
8. `accessibility`
9. `physics-based-easing`
10. `group-element-transitions`
11. `viewport-aware-dropdowns`
12. `persistent-toast-notifications`
