# 交互式韦恩重叠图

分类｜图表与数据
用途｜双圆三区韦恩重叠图采用独立 SVG 蒙版与裁切绘制左月牙、中透镜与右月牙零叠色缝隙，右侧独立面板展示机会进度与锁定状态，永不遮挡图内标签。
检索｜韦恩图 重叠分析 三区高亮 关键词缺口 机会占比 数字计数 venn overlap diagram
画幅｜3/2
窄屏高度｜380
适配｜传 options.data 自定义双渠道重叠数据；全部 SVG mask 与 clipPath 按实例唯一编号，支持键盘回车/空格锁定与左右切换。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| venn-overlap-chart | 交互式三区韦恩重叠图 独立侧栏读数 机会进度条 venn overlap chart | - | 挂载 const chart = mountVennOverlapChart(node,{ch:'google',data,onChange})，调用 chart.setChannel('ai') 切换渠道，卸载调用 chart.destroy()。 |

## 操作与节奏

悬停、点击或键盘聚焦左、中、右三块独立区域（支持 `Enter`/`Space` 锁定、`ArrowLeft`/`ArrowRight` 切换、`Esc` 解除），右侧信息面板实时切换该区描述与机会进度条，完全不遮挡圆内 `203 only them` 文案。

点击右上角 `Search` / `AI answers` 切换渠道并触发三区数字滚动递增，递增时长随实用/演示节奏同步。独立页支持 `?embed`、`?show`、`?replay`。

图形面积仅作示意，数量以分区读数为准。按 Escape 解除选区锁定。
