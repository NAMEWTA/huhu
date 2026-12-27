# 同心三环意图进度图

分类｜图表与数据
用途｜三层同心圆环进度图联动中心滚动百分比读数与右侧宽裕意图图例卡，切换 Ideas/Questions/Saved 时复用圆环节点让弧长平滑形变。
检索｜同心多环 同心圆环 多环进度 意图占比 径向进度 中心百分比 双向联动 concentric intent arcs rings
画幅｜3/2
窄屏高度｜380
适配｜传 options.data 替换各分组意图数据；切换分组时不销毁 SVG 节点，保持 stroke-dashoffset 连续过渡。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| concentric-intent-arcs | 同心三环意图进度图 中心滚动读数 弧长形变 concentric intent arcs | - | 挂载 const chart = mountConcentricIntentArcs(node,{tab:'ideas',data,onChange})，调用 chart.setTab('questions') 平滑切数，卸载调用 chart.destroy()。 |

## 操作与节奏

悬停、聚焦或点击任意同心弧段或右侧意图行，中心孔百分比经平滑滚动更新，非命中项柔化淡退；点击可锁定选中项，再次点击或按 `Esc` 解除。

点击右上角 `Ideas` / `Questions` / `Saved`（或聚焦后按左右方向键）在同一组 `<circle>` 上平滑形变三环弧长并滚动中心读数。独立页支持 `?embed`、`?show`、`?replay`。

零值不画亮段，微小值可通过旁边的分类行选择。各环半径不同，比较构成请看百分比。
