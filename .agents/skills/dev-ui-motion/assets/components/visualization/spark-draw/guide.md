# 趋势折线描边光点

分类｜图表与数据
用途｜迷你趋势折线从左向右流畅描边绘制，随后面积淡显、末端数据点点亮并向外绽放脉冲光环。
检索｜折线绘制 Sparkline 趋势图 路径描边 末端光点 面积图 数据微图 spark draw
画幅｜3/2
适配｜传 values（至少两个有限数），纵轴按极值自动归一；建议在宿主旁配合趋势文字与单位说明。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| spark-draw | 趋势折线描边光点 折线绘制 Sparkline 趋势图 | - | 挂载 const ui = mountSparkDraw(el, { values })，调用 ui.set(values) 或 ui.play() 重绘，卸载调用 ui.destroy()。 |

## 参数与复用说明

折线、填充面、末端实点与扩散光环分时序衔接，比整图淡入更具数据叙事感。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
