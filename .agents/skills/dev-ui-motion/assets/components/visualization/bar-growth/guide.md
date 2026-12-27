# 错峰柱状生长高亮

分类｜图表与数据
用途｜多根圆角迷你柱从固定底边按 66ms 错峰向上生长，自动识别并以暖橙色突出最大值柱体。
检索｜柱状生长 Bars 柱状图 错峰 最高柱 数据可视化 迷你图表 bar growth
画幅｜3/2
适配｜传非负数组 values，自动按最大值归一化并高亮峰值柱；适合 KPI 卡片内联微型柱图。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| bar-growth | 错峰柱状生长高亮 柱状生长 Bars 柱状图 | - | 挂载 const ui = mountBarGrowth(el, { values })，调用 ui.set(values) 或 ui.play() 生长动画，卸载调用 ui.destroy()。 |

## 参数与复用说明

复用已有柱节点并仅在入场使用合成层 `scale: 1 0 -> 1 1`，切数时高度平滑过渡。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
