# 双向镜像现金流柱图

分类｜图表与数据
用途｜沿零轴上下镜像排布珊瑚橙流入柱与钴蓝流出柱，入场由零轴双向生长并复用矩形节点在 Daily/Weekly 间平滑形变，动态纵轴刻度配顶栏与浮层实时净现金流（Net +/-）读数。
检索｜双向柱状图 现金流 镜像柱图 零轴上下 流入流出 净现金流 diverging mirror cashflow bar chart
画幅｜3/2
适配｜传 options.data 替换日/周现金流数组，纵轴上限刻度自动随数据峰值计算；支持键盘左右步进与 rAF 节奏同步。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| mirror-cashflow-chart | 双向镜像现金流柱图 零轴生长形变 净现金流徽章 mirror cashflow chart | - | 挂载 const chart = mountMirrorCashflowChart(node,{mode:'daily',data,onChange})，调用 chart.setMode('weekly') 形变切期，卸载调用 chart.destroy()。 |

## 操作与节奏

移动指针或聚焦图面后按左右方向键、`Home`、`End`、`Esc` 成对高亮单期流入与流出柱，浮层与标题栏徽章同步展示当期净额 `Net +$...K`（绿）或 `-$...K`（红），其余柱体淡退。

点击右上角 `Daily` / `Weekly` 在复用的 SVG `<rect>` 节点上平滑形变柱宽、间距与纵轴刻度（`±14K` ↔ `±18K`）。独立页支持 `?embed`、`?show`、`?replay`。
