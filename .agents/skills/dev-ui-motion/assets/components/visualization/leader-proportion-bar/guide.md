# 引线分段占比条

分类｜图表与数据
用途｜水平分段占比条配垂直顶部引线与 45° 斜纹余量段；引线与色段复用同构弹性轨道与间距实现零漂移平滑过渡，相邻窄段自动高低错层防文字重叠，支持图例与色段双向聚光及点击锁定。
检索｜占比条 引线条 分段进度条 容量占比 堆叠条形图 渠道分配 悬停聚光 斜纹余量 明暗切换 leader proportion bar stacked bar capacity
画幅｜3/2
窄屏高度｜295
适配｜自带 container-type:inline-size 与明暗主题 token，支持 options.data 注入自定义周期和类目。周期切换时复用 DOM 节点直接平滑插值 flex-grow 与计数，并适配强制高对比度模式。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| leader-proportion-bar | 引线分段占比条 斜纹余量段 双向聚光图例 leader proportion bar | - | 挂载 const bar = mountLeaderProportionBar(node,{period:'all',data})，用 --lp-width 控宽，调用 bar.setPeriod('q4') 平滑变形各段与引线，卸载调用 bar.destroy()。 |

## 操作与节奏

悬停、聚焦或点击任意色段或底部图例项，对应色段纵幅弹起、引线亮起且顶部读数更新，其余分项柔和退暗；再次点击或按 `Esc` 取消锁定，聚焦色段或图例时支持左右方向键循环切换。

点击 `All time` / `Q4` 在同一咨询域内平滑滑动全部四段与顶部垂直引线并滚动计数；点击 `Dark` / `Light` 切换深浅表层与斜纹对比。独立页支持 `?embed`、`?show`、`?replay`，开启减少动效时取消伸缩过渡与数字滚动。
