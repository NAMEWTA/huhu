# 多粒度双波对比曲线

分类｜图表与数据
用途｜珊瑚色业务主曲线叠加柔和对比基准曲线，右上菜单支持 Daily/Weekly/Monthly/Quarterly 粒度切换与实测点数标注，对比开关以平滑透明淡入淡出控制灰线，无闪烁重绘。
检索｜双波曲线 粒度切换 对比折线 珊瑚虚线 擦洗浮层 财务趋势 granularity spline comparison chart
画幅｜3/2
适配｜传 options.data 自定义各粒度点列并自动同步菜单点数标注；菜单支持上下方向键与 dismiss() 自动收起，SVG 渐变与裁切按实例隔离。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| granularity-spline-chart | 多粒度双波对比曲线 粒度菜单 平滑对比开关 granularity spline chart | - | 挂载 const chart = mountGranularitySplineChart(node,{gran:'monthly',data,onChange})，切卡调用 chart.dismiss()，卸载调用 chart.destroy()。 |

## 操作与节奏

点击右上角 `Monthly ▾`（或聚焦按上下方向键展开）在 `Daily (36 pts)`、`Weekly (24 pts)`、`Monthly (12 pts)`、`Quarterly (4 pts)` 之间切换触发裁切绘线，或勾选 `Similar businesses` 平滑淡入淡出基准曲线。

在图面横向移动指针或聚焦后按左右方向键、`Home`、`End`、`Esc` 沿珊瑚虚线游标对比双方数值。独立页支持 `?embed`、`?show`、`?replay`。

每组 labels、you 和 sim 传入等长非空数组，坐标、游标和曲线共用该组标签及数值范围。
