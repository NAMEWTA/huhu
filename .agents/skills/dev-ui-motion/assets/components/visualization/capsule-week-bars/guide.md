# 近四周高亮胶囊柱图

分类｜图表与数据
用途｜12 周圆角胶囊柱状图以深炭色突出最近四周表现，柱体上方预留独立浮层通道永不遮挡高柱，支持周期切换与键盘漫游聚焦读数。
检索｜胶囊柱图 柱状图 近四周高亮 周趋势 涨跌浮层 漫游聚焦 capsule week bars chart
画幅｜3/2
适配｜传 options.data 替换各 12 周数据集，切换周期时复用柱体节点平滑形变高度；入场错峰延迟结束后自动清除。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| capsule-week-bars | 近四周高亮胶囊柱图 独立顶部浮层通道 漫游键盘聚焦 capsule week bars | - | 挂载 const chart = mountCapsuleWeekBars(node,{period:'recent',data,onChange})，调用 chart.setPeriod('prior') 切换周期，卸载调用 chart.destroy()。 |

## 操作与节奏

悬停任意胶囊柱或通过键盘聚焦后按左右方向键、`Home`、`End`、`Esc` 在 12 周之间漫游，柱体上方预留通道内即时浮出周次、通话数与环比涨跌胶囊，永不遮挡满高柱体。

点击右上角 `Last 12w` / `Prior 12w` 在同一组节点上平滑过渡柱高。独立页支持 `?embed`、`?show`、`?replay`；开启减少动效时跳过错峰生长。
