# 闭合路径描边

分类｜图标与图形
用途｜沿静止的闭合轮廓移动高亮段，默认圆角方框。
检索｜星形路径 轮廓追光 path trace 方框描边 圆角方形 沿边流动 边框流光 加载图标 square trace border flow
画幅｜3/2
适配｜传 path 指定 SVG 闭合路径，length 设置亮段占周长的百分比，默认 20。按钮外沿请用 border-trail。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| path-trace | 闭合路径描边 trace border flow | - | 挂载 const ui = mountPathTrace(el, options)，调用 ui.play() 沿边流动一圈，卸载调用 ui.destroy()。 |

## 参数与复用说明

坐标区间为 x ±72、y ±45。星形示例可传 `{ path: "M0 -30L8 -9L30 -9L12 5L19 26L0 13L-19 26L-12 5L-30 -9L-8 -9Z", length: 24 }`。描边按 pathLength=100 归一化。
