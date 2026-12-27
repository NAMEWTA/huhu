# 斜纹阈值柱状图

分类｜图表与数据
用途｜独立的斜纹轨道垂直柱状图配可拖动橙色虚线阈值参考线；双层柱体在越过阈值时于 45° 斜纹与荧光绿发光渐变间平滑交叉淡变，阈值线直接锚定绘图区高度无漂移。
检索｜斜纹柱图 阈值参考线 达标柱状图 转化率柱图 拖拽目标线 荧光绿 柱状图 明暗切换 hatched threshold bar chart target line
画幅｜3/2
窄屏高度｜310
适配｜自带 container-type:inline-size 与主题 token，支持通过 options.bars 与 options.threshold 注入业务数据与初始目标线。百分比胶囊独立于柱体裁切层，完整支持指针拖拽、点击柱体吸附、键盘滑块与高对比度模式。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| hatched-threshold-chart | 斜纹阈值柱状图 可拖动橙色目标线 双层荧光绿达标切换 hatched threshold chart | - | 挂载 const chart = mountHatchedThresholdChart(node,{threshold:76,bars})，用 --ht-width 控宽，拖动橙线或调用 chart.setThreshold(80) 实时翻转达标态，卸载调用 chart.destroy()。 |

## 操作与节奏

上下拖动左侧 `76%` 橙色虚线（或聚焦后按上下左右方向键、`Home`、`End`），也可直接点击任一柱体将目标线吸附至该柱百分比；柱体越线时通过双层叠印在斜纹未达标与荧光绿达标之间平滑过渡，顶部达标计数同步刷新。

点击 `All time` / `Q4` 平滑过渡四柱高度与达标判断；点击 `Dark` / `Light` 切换深浅表层与斜纹对比。独立页支持 `?embed`、`?show`、`?replay`，开启减少动效时取消双帧入场与过渡，即时落位。
