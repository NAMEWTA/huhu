# 行内折线擦洗联动表

分类｜图表与数据
用途｜四行竞品对比表在任意行内 12 周迷你折线上横向擦洗时，实时重算并改写该行的动态 Rank 名次、Ranking 关键词数与十格 Named by AI 刻度条，支持一键开启 Sync rows 全表同步回放。
检索｜行内擦洗 行内折线 表格擦洗 动态排名 分段刻度条 迷你趋势图 竞品表格 inline sparkline table scrub
画幅｜3/2
适配｜传 options.data 自定义周标签与竞品行数据；等比例 viewBox 保证擦洗圆点永不拉伸，离开折线或按 Esc 即恢复最新周状态。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| scrub-sparkline-table | 行内折线擦洗联动表 动态名次重算 同步回放 inline sparkline table | - | 挂载 const tbl = mountScrubSparklineTable(node,{sync:false,data,onScrub})，调用 tbl.setSync(true) 联动全表，卸载调用 tbl.destroy()。 |

## 操作与节奏

在任意一行的 `Last 12 weeks` 迷你折线上移动指针（或聚焦后按左右方向键、`Home`、`End`、`Esc`），该行右侧 `Ranking`、`Named by AI` 十格刻度与 `Rank` 名次同步回放历史周状态（例如首行从 `#4` 升至 `#2`）。

点击右上角 `Sync rows` 开启整表联动后，擦洗任意一行即可同时对齐四家竞品的同一周数据。独立页支持 `?embed`、`?show`、`?replay`。
