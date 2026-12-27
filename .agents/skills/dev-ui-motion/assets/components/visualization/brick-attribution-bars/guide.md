# 砖纹归因柱与影响列表

分类｜图表与数据
用途｜五列砖纹堆叠归因柱联动微缩图示下拉筛选器与完整五行受影响页面表，顶槽独立展示占比进度条永不遮挡柱体，行尾提供 Draft fix 切换反馈。
检索｜砖纹柱图 归因分析 水平细条柱 占比进度条 图示下拉 影响列表 交叉筛选 brick attribution bars loss breakdown
画幅｜3/2
窄屏高度｜380
适配｜传 options.data 自定义原因与页面列表；筛选下拉支持上下方向键与点击外部关闭，并通过 dismiss() 响应画廊切卡收起。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| brick-attribution-bars | 砖纹堆叠归因柱 图示筛选下拉 五行影响表 brick attribution bars | - | 挂载 const ui = mountBrickAttributionBars(node,{cause:'all',data,onSelect,onDraft})，切卡调用 ui.dismiss()，卸载调用 ui.destroy()。 |

## 操作与节奏

悬停、点击或键盘聚焦左侧任意砖纹柱，顶槽平滑更新该原因的占比进度条且不遮挡柱体，同时右侧五条受影响页面行自动聚光匹配项并淡退其余行。

点击右上角 `Every cause` 展开带微缩砖纹图标的归因列表（支持 `ArrowUp`/`ArrowDown`/`Home`/`End`/`Esc` 导航）；点击任意行尾 `Draft fix` 切换为 `Drafted ✓` 绿色已起草状态。独立页支持 `?embed`、`?show`、`?replay`。

窄屏将原因和总量置于列表上方，纹理只编码柱体。
