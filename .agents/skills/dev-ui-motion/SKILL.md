---
name: dev-ui-motion
description: 为具体 UI 控件、微交互、数据可视化与响应布局检索、提取并复刻迁移独立离线 HTML、CSS、JS 示例（可适配 React、Vue、Svelte 或原生项目）。遇到按钮反馈、提交收缩、点赞撒花、复制发送、表单校验、验证码、密码显隐、拖拽排序、骨架屏、价格切换、开关滑块、时间日期选择、动态图标、加载器、液滴玻璃导航、弹窗变形、磁吸聚光、数字滚动、文字入场、仪表盘 KPI、点阵柱图、斜纹阈值柱图、六瓣状态分布、双期面积图、砖纹归因、3D 气泡矩阵、同心弧环、竞品折线、韦恩图、行内折线擦洗、双向现金流、容器查询响应报表、按图或录屏复刻局部动效、查找或试玩组件时主动使用。整页设计审计由 dev-ui-design 负责，完整确认原型由 dev-prototype 负责。
---

# UI 微动效组件库

先明确用户操作什么、什么时候等待、什么结果才能显示成功。按动作和状态查找参考，在画廊试一次正常操作，再试一次中途反向、取消或失败。打开组件目录里的 `guide.md` 和 HTML、CSS、JS，核对触发点、曲线、时长与状态归属。复刻时保留这些关系，把数据、控件语义和布局接回项目。

| 需求 | 入口 |
| --- | --- |
| 按控件用途浏览全部独立组件 | [组件分类](references/catalog.md) |
| 按局部动效或内部子层精确查找 | [局部动效](references/effects.md) |
| 设计仪表盘图表擦洗、纹理语义与容器查询响应布局 | [仪表盘与数据可视化微动效](references/dashboard-motion.md) |
| 按交互反馈时机选组件，并迁入 React、Vue、Svelte 或原生宿主 | [复用与框架迁移](references/integration.md) |
| 离线浏览、逐个试玩、切换节奏、回放与复制命令 | [离线画廊](assets/gallery/index.html) |
| 命令行精确检索或提取纯代码片段 | 用 Node.js 22.14+ 在本技能目录运行[检索工具](scripts/motion.mjs) |
| 还原粒子、背光、飞滴、画布像素或可打断交互接管 | [单进度绘制与交互接管](references/motion-techniques.md) |

在本技能目录运行以下命令。空格分隔的词需要同时命中。

```sh
node scripts/motion.mjs search "提交 等待"
node scripts/motion.mjs extract submit-ring
node scripts/motion.mjs search "验证码 粘贴"
node scripts/motion.mjs extract otp-entry
node scripts/motion.mjs extract like-burst
node scripts/motion.mjs extract hatched-threshold-chart
node scripts/motion.mjs extract responsive-report-shell adaptive-report-table
node scripts/motion.mjs extract sunrise-time-picker rolling-digits
node scripts/motion.mjs extract pixel-particle-switch particle-glyph
node scripts/motion.mjs extract droplet-ripple-dock droplet-arc
```

只有一个片段时，直接给组件名即可。联动组件按指南指定整件或局部片段，工具会合并依赖。例如报表整件用 `responsive-report`，只取表格用 `adaptive-report-table`。没有 Node 时按指南依赖顺序，分别从三个源文件复制对应的 `@part 名称` 到 `@end` 之间的内容。

迁移落地时按[宿主交互与框架映射](references/integration.md#框架接入与原生挂载)对齐事件唯一写入方、设计 token、`container-type`、SVG 实例 ID 隔离、`prefers-reduced-motion`、`forced-colors` 与卸载清理 `destroy()`。演示工具栏、示例数据和模拟成功的计时器留在示例页。使用者项目内的已安装组件库保持只读，本仓新增或升级组件由 `skills-hub-ui-motion` 处理。交付时说明借鉴的组件/片段、接入位置、视觉与曲线参数调整、已验行为与剩余差异。
