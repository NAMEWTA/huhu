# 核心 UI 统一与插件开发边界

**可以在现有 Huhu 上做。** 工作台已经有共享的 `@huhu/ui`、外观控制器和插件贡献注册表。当前的缺口在调用端。任务页既能使用核心按钮，也能在插件 CSS 中改写同一按钮的高度、背景和悬停态。只统一颜色值，仍会出现同一个按钮在两个页面上反应不同的情况。[任务批量操作](../../../../../../plugins/tasks/src/ui/TaskOrganization.tsx) · [任务样式](../../../../../../plugins/tasks/src/ui/tasks.css) · [现状与复用调查](reuse.md)

## 用户目标

2026-12-07，用户提出在整个工作台收紧交互、CSS Token 与 UI 的归属。插件作者应能专注于有哪些内容、怎样排列、何时允许操作、操作如何完成。用户从任务切到邮件，同类控件的配色、焦点、点击反馈和动效应服从同一个外观设置。交付类型为整体重构规格与工程约束。本轮产物是活跃 Change，生产实施及其验证属于后续工作。

两轮访谈确定了两个会影响作者日常工作的边界。插件可以在自己的容器写受限布局 CSS。专用绘图适配器可以留在所属业务模块，使用核心的语义色与动效偏好。多个插件使用的终端继续共用一份封装。[用户选择与理由记录](decisions.md)

## 影响范围

- 覆盖仓库随应用装配的十个 UI 插件，以及桌面与独立 Web/H5 的工作台、设置、首页卡片和自有入口控件。作者从现有 React 贡献入口接入，公共组件使用同一份实现。[作者入口](../../../../../../skills/huhu-dev/references/builtin-plugins.md) · [工作台装配](../../../../../../packages/workbench-app/src/workbench.tsx)
- 复用已有主题、组件、动效和检查，收回插件对通用控件外观与交互的控制，补齐确有调用场景的公共变体。交付时既能在真实页面看见一致效果，也能在开发中定位越界代码。[现行设计规范](../../../../notes/context/design-system.md) · [行为与验收](spec.md)
- 当前动态安装的外部命令由工作台呈现，沿用同一宿主界面。本次覆盖现有 UI 开发面。第三方动态 React 插件平台、重绘业务页面和更改 Vault 业务数据格式均在范围外。[外部命令](../../../../../../skills/huhu-dev/references/external-commands.md) · [内置插件](../../../../../../skills/huhu-dev/references/builtin-plugins.md)

## 与在途工作的关系

12 月 4 日的 T3 Change 提供控件、密度与页面样式基线。12 月 6 日的整体 UX Change 负责共享浮层的行为细节、动效校准和具体业务体验。本次负责公共接口、使用范围、现有调用清理与防回归检查。双方落在同一控件时，共用一个实现和同一份效果依据。新手感按 UX 的签收结果接入。2026-12-07 用户已确认本 Change 的 P1–P4；本次九张票与其余六个成员共用候选与归档。[原型签收](prototype-review.md) · [实施计划](plan.md) · [七项编排](../process_2026-12-05-program-issues-21-24-25/program.md) · [实现架构与目录分工](design.md) · [T3 定案](../feature_2026-12-04-t3-ui-design-system/decisions.md) · [整体 UX 原型确认范围](../feature_2026-12-06-whole-project-ux-and-apple-motion/prototype-review.md)
