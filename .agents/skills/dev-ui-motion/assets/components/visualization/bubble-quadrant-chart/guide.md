# 3D 气泡象限散点矩阵

分类｜图表与数据
用途｜径向高光 3D 球体配合柔和落影与高难度斜纹象限，移动指针时外圈虚线光环平滑滑行定位，浮层内搜索量、难度与单次点击价同步做插值滚动。
检索｜气泡图 散点矩阵 3D 球体 象限图 虚线光环 插值浮层 关键词机会 bubble quadrant scatter chart
画幅｜3/2
适配｜传 options.data 自定义各标签页气泡数据集，SVG 径向渐变与斜纹模式按实例唯一编号，可在同一页面安全多开。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| bubble-quadrant-chart | 3D 气泡象限矩阵 滑行虚线光环 插值读数浮层 bubble quadrant chart | - | 挂载 const chart = mountBubbleQuadrantChart(node,{tab:'ideas',data,onChange})，调用 chart.setTab('questions') 切数，卸载调用 chart.destroy()。 |

## 操作与节奏

在图面移动指针或聚焦后按左右方向键、`Home`、`End`、`Esc` 遍历球体，外圈虚线光环与浮层同步平滑滑行且同一气泡内移动不重复触发插值。入场错峰弹入结束后立即清除延迟，确保后续悬停即时响应。

点击顶部 `Ideas` / `Questions` / `Saved` 切换三组关键词分布；独立页支持 `?embed`、`?show`、`?replay`，数字插值时长与实用/演示节奏同步。

小气泡扩展指针命中范围，聚焦保持原半径。可用键盘检查各点。
