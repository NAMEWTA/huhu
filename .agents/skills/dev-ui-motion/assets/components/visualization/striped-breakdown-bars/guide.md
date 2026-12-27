# 斜纹轨道构成进度条

分类｜图表与数据
用途｜Gross Volume 大号总额联动三条 45° 细斜纹轨道构成条，条宽严格按实际占比绘制并附百分比徽章，切换维度时金额与占比数字经 rAF 同步平滑滚动。
检索｜斜纹进度条 构成图 金额滚动 维度切换 占比条 财务构成 striped breakdown bars hatched track
画幅｜3/2
适配｜传 options.data 自定义各维度分项金额，百分比与条宽自动按总额精确归一化；菜单支持上下方向键与 dismiss() 收起。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| striped-breakdown-bars | 斜纹轨道构成进度条 精确占比条 金额滚动 striped breakdown bars | - | 挂载 const ui = mountStripedBreakdownBars(node,{dim:'channel',data,onChange})，切卡调用 ui.dismiss()，卸载调用 ui.destroy()。 |

## 操作与节奏

点击右上角维度按钮（支持 `ArrowUp`/`ArrowDown`/`Home`/`End`/`Esc` 导航）在 `Channel`、`Payment method`、`Country` 之间切换，珊瑚橙、钴蓝与鼠尾草绿三色条按真实占比平滑伸缩，金额与百分比同步滚动且滚动时长随节奏调节。

悬停或键盘聚焦任意一行可突出该构成项并淡退其余两行。独立页支持 `?embed`、`?show`、`?replay`。

总量为零时，各行金额、总额和占比显示零，轨道为空。
