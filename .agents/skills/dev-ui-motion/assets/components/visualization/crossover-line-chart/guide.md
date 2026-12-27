# 竞品超越多折线图

分类｜图表与数据
用途｜四条平滑竞品可见度折线叠加事件斜纹窗口与超越交点光晕，擦洗越过超越周次时自动点亮里程碑胶囊并按当周份额动态重排浮层，支持右侧末端标签防重叠排斥与图例单线隔离。
检索｜多折线图 竞品对比 超越里程碑 交点光晕 排序浮层 标签避让 图例隔离 crossover line chart
画幅｜3/2
适配｜传 options.data 替换渠道折线数据，SVG 裁切、渐变与光晕按实例唯一编号；切换渠道使用 rAF 裁切绘线兼容各浏览器。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| crossover-line-chart | 竞品超越多折线图 交点光晕 标签防重叠 图例隔离 crossover line chart | - | 挂载 const chart = mountCrossoverLineChart(node,{ch:'google',data,onChange})，调用 chart.setChannel('ai') 切换渠道，卸载调用 chart.destroy()。 |

## 操作与节奏

沿图面横向擦洗或聚焦后按左右方向键、`Home`、`End`、`Esc`，浮层按当周份额实时重排四家公司；越过 `You` 超越对手的周次后，交点光晕脉冲点亮且顶部里程碑徽章切为深炭色高亮。

悬停或聚焦底部图例按钮可单独隔离对应折线与末端标签；点击 `Search` / `AI answers` 切换渠道，右侧末端标签自动垂直避让永不重叠。独立页支持 `?embed`、`?show`、`?replay`。

用 rivalId 指定对手，milestone 设置提示文字。仅在己方从落后转为领先时显示超越标记。
