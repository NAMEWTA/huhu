# 点阵柱状图

分类｜图表与数据
用途｜默认 28×11 点阵柱状图，支持按列波浪生长、总量 rAF 滚动汇总、指标与粒度切换、避让最高亮点的浮层读数、精确列命中及明暗主题无缝切换。
检索｜点阵柱图 矩阵柱图 柱状图 进度矩阵 指标切换 波浪生长 列擦洗 浮层读数 明暗切换 dot matrix chart bar matrix canvas
画幅｜3/2
窄屏高度｜285
适配｜容器自带 container-type:inline-size 与明暗主题 token，通过 options.series 与 options.dates 注入真实序列。Canvas 按实际宽高与设备像素比绘制并在静止后停帧，同步适配强制高对比度模式。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| dot-matrix-chart | 28×11 点阵柱状图 波浪生长 避让浮层 滚动总量 dot matrix bar chart | - | 挂载 const chart = mountDotMatrixChart(node,{metric:'total',gran:'daily',series})，用 --dm-width 控宽，调用 chart.setData('impact','weekly') 切换序列，卸载调用 chart.destroy()。 |

## 操作与节奏

点击 `Total` / `Impact` 切换系列配色与高度并同步滚动顶部汇总额；点击 `Daily` / `Weekly` 按当前序列列数过渡；点击 `Dark` / `Light` 实时切换深浅表层与画布网格对比。

在点阵区移动指针或聚焦后按左右方向键、`Home`、`End` 逐列擦洗，按 `Esc` 收起浮层或接管回放。浮层沿列侧自动避让最高亮格，并在首次出现时直接定位不发生位移跳动。

独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 自动回放一轮（波浪生长 → 擦洗峰列 → 切指标与周粒度 → 浅色预览 → 归位）。开启减少动效时跳过波浪补间与数字滚动，直接呈现目标高度与读数。

series 的每组数组按自身长度显示，单列金额等于数值乘 unitScale，单位为千。null 表示缺失，浮层显示破折号。点阵最多显示 11 行，汇总和浮层保留原值。
