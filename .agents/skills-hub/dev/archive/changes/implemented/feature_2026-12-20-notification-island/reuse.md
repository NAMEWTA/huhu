# 实现调研与复用台账

| 顺序 | 核对对象 | 采用与取舍 |
| --- | --- | --- |
| 1 | [HUHU NotificationBell](https://github.com/NAMEWTA/huhu/blob/a408b31b863d08fdecd92564609ff243c449a916/packages/workbench/src/notifications/NotificationBell.tsx)、[SlideDrawer](https://github.com/NAMEWTA/huhu/blob/a408b31b863d08fdecd92564609ff243c449a916/packages/ui/src/components/SlideDrawer.tsx)、[motion](https://github.com/NAMEWTA/huhu/blob/a408b31b863d08fdecd92564609ff243c449a916/packages/ui/src/components/motion.tsx) | 沿用读取、回执、退场快照、共享行、模态互斥、可视视口测量和减动策略。增加居中展开呈现。AnchoredPopover 用于非模态小浮层，无法直接复用抽屉间的互斥。 |
| 2 | 本机主检出 temp/sources/orca | 检索了渲染端 TypeScript 与 CSS，未找到可直接承接通知列表的灵动岛。 |
| 3 | 项目现有 React、Lucide、原生 dialog 与 Web Animations | 使用原图标和按键语义，以原生模态控制焦点与背景。复用共享 springEasing 和动态减动处理，不新装动效包。 |
| 4 | [Apple Live Activities](https://developer.apple.com/design/human-interface-guidelines/live-activities)、[ActivityKit 视图](https://developer.apple.com/documentation/activitykit/creating-custom-views-for-live-activities) | 取紧凑与展开两层信息、深底和轮廓。工作台通知保留显式点击，无长按门槛和自动消失。 |
| 5 | [Dipangshu6/dynamic-island 固定源码](https://github.com/Dipangshu6/dynamic-island/blob/a2eb33595ae69cc279b64196b05e71df811d660c/src/components/dynamic-island/dynamic-island.tsx) | 参考受控展开、轮廓与内容分时过渡、外部关闭。沿用 HUHU 数据源和实际内容高度，无活动栈和固定条数上限。 |

## 宿主与降级

[Electron 44.9.1](https://releases.electronjs.org/release/v44.9.1) 捆绑 Chromium 152.0.7977.167。Web 采用 Baseline Widely available。Modern Web Guidance 已对轻触关闭、展开动画、减动分别 search 和 retrieve。沿用浏览器模态焦点、关闭按钮、Esc 与现有 closedby 缺失时的指针回退。无动画能力或启用减动时直接抵达终态。调用方依旧经 Engine 与宿主接口访问数据。
