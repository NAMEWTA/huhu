# 看板负载进度环

分类｜加载与进度
用途｜四阶段看板圆形 SVG 进度环网格（Backlog、Not started、Working on、Completed），配居中计数、截止日、头像徽章与底部联动阶段详情条；切换周期时圆弧与任务数平滑滚动，支持明暗切换与方向键漫游。
检索｜进度环 工作负载 看板进度 圆形进度条 任务统计 头像徽章 明暗切换 workload rings circular progress kanban status
画幅｜3/2
窄屏高度｜420
适配｜自带 container-type:inline-size 与主题变量，圆环计数以 CSS Grid 同格居中无偏移风险。支持通过 options.data 注入各阶段计数与进度，完整适配减少动效与强制高对比度模式。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| workload-rings | 看板负载进度环 四阶段圆弧 联动状态摘要条 workload progress rings | - | 挂载 const rings = mountWorkloadRings(node,{period:'all',data})，用 --wr-width 控宽，调用 rings.setPeriod('q4') 或 rings.select('done') 更新圆弧与摘要，卸载调用 rings.destroy()。 |

## 操作与节奏

点击任意阶段卡片（或聚焦后用上下左右方向键在 2×2 卡片间切换并按回车确认），高亮对应阶段边框并刷新底部摘要条的负责人、任务数、进度条与百分比。

点击 `All time` / `Q4` 平滑过渡四组 SVG 圆弧 `stroke-dashoffset` 并以 rAF 滚动任务计数与总任务数；点击 `Dark` / `Light` 切换深浅表层与头像描边。独立页支持 `?embed`、`?show`、`?replay`，开启减少动效时跳过补间直接落位。
