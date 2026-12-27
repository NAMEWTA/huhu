# 三端容器响应报表台

分类｜卡片与面板
用途｜单套基于 CSS 容器查询（@container）的财务报表工作台，默认跟随可用宽度，点 Preview sizes 展开模拟器后拖动右侧蓝柄或切换预设宽度，在不重建 DOM 的前提下于桌面侧栏 6 列表、平板 4 列表与移动端卡片列表及底部导航间平滑重排，并在窄画幅自动等比适配不丢三端断点。
检索｜响应式报表 容器查询 container query 表格转卡片 拖拽调宽 三端适配 筛选芯片 财务报表台 responsive dashboard table to cards
画幅｜3/2
窄屏高度｜330
适配｜筛选芯片条、容器查询表格与外框拖拽标尺均可独立提取。产品落地时只需取 adaptive-report-table 和 filter-chip-bar 并通过 options.records 注入数据，外框仅用于演示或预览跨端重排。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| filter-chip-bar | 状态标签与可切换筛选芯片条 键盘标签切换 filter chips status tabs | - | 挂载 const f = mountFilterChipBar(node,{onChange})，调用 f.setCounts(counts) 动态刷新状态计数，卸载调用 f.destroy()。 |
| adaptive-report-table | 容器查询响应表格 表格转卡片 container query table | - | 给父层设 container-type:inline-size;container-name:report，挂载 const t = mountAdaptiveReportTable(node,{records}) 渲染并统计过滤结果。 |
| device-drag-frame | 拖拽宽度标尺框 三端预设切换 resizable preview frame | - | 把待测容器放入 .rr-frame 内，挂载 const d = mountDeviceDragFrame(node,{width:740}) 支持拖柄、预设与方向键调宽，卸载调用 d.destroy()。 |
| responsive-report | 三端容器响应报表工作台 responsive report dashboard | filter-chip-bar adaptive-report-table device-drag-frame | 挂载 const r = mountResponsiveReport(node,{records,onChange})，用 --rr-max 控宽，卸载调用 r.destroy()。 |

## 操作与节奏

按住右侧蓝色 `↔` 句柄左右拖动（或聚焦后按左右方向键、`Home`、`End`），或点击顶部 `Desktop` / `Tablet` / `Mobile` 预设按钮：

- `≥ 520px` 显示左侧导航、完整 6 列表格与顶部操作栏；
- `370px–519px` 收起左侧栏并隐去分类与日期列，同时在首列内联展示客户与日期副标；
- `< 370px` 将语义表格自动排布为双行卡片列表并浮现底部四项导航栏。

在状态标签栏中支持左右方向键、`Home`、`End` 切换状态，芯片筛选变化时四项状态计数实时重算；空结果在移动端卡片视图下跨列居中。独立页支持 `?embed`、`?show`、`?replay`，开启减少动效时取消过渡并直接归位至桌面视图。
