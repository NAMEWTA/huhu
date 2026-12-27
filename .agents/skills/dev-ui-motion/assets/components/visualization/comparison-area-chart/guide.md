# 双期面积对比擦洗图

分类｜图表与数据
用途｜双期平滑贝塞尔面积对比图叠加周末斜纹色带，当期实线渐变填充对比前期虚线，支持 7d/28d/90d 裁切绘线、横轴擦洗与正负涨跌双色浮层。
检索｜面积图 双期对比 贝塞尔曲线 周末斜纹 擦洗浮层 涨跌徽章 流量趋势 comparison area chart dual period scrub
画幅｜3/2
适配｜传 options.data 替换各周期数据集，所有 SVG 裁切与斜纹模式按实例编号隔离；等比例 viewBox 保证标点与文字不拉伸变形。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| comparison-area-chart | 双期面积对比擦洗图 周末斜纹带 正负涨跌浮层 dual period area chart | - | 挂载 const chart = mountComparisonAreaChart(node,{range:'28d',data,onChange})，调用 chart.setRange('7d') 切换周期，卸载调用 chart.destroy()。 |

## 操作与节奏

沿图面横向移动指针，或聚焦图面后使用左右方向键、`Home`、`End`、`Esc` 逐日擦洗；当期高于前期显示柔绿涨跌胶囊，低于前期（如周末回落）显示柔红负涨跌胶囊，首次浮现时无起点飞入跳动。

点击右上角 `28d` / `7d` / `90d` 触发基于 `requestAnimationFrame` 的从左向右裁切绘线，动画时长随实用/演示节奏同步调节。独立页支持 `?embed`、`?show`、`?replay`；开启减少动效时即时落位。
