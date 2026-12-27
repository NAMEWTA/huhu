# 六瓣状态分布

分类｜图表与数据
用途｜柔圆花瓣造型的六瓣状态分布，花瓣半径随周期与状态数量平滑绽放与形变，配合右侧联动 KPI 读数、高对比度花瓣标签与状态快捷芯片，完整支持明暗主题与键盘遍历。
检索｜六瓣状态分布 分类占比 花瓣图 径向图表 明暗切换 petal radial chart
画幅｜3/2
窄屏高度｜300
适配｜容器自带 container-type:inline-size 与主题变量，SVG 渐变按实例自动唯一编号。比例由 activeIds 计数之和除以全体计数得到。通过 options.data 注入各状态数值即可复用，花瓣描边跟随卡片表面色适配浅色主题，支持强制高对比度模式。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| petal-funnel | 六瓣状态分布 柔圆花瓣绽放 右侧 KPI 联动 radial petal funnel | - | 挂载 const funnel = mountPetalFunnel(node,{period:'all',data})，用 --pf-width 控宽，调用 funnel.setPeriod('q4') 平滑过渡花瓣半径，卸载调用 funnel.destroy()。 |

## 操作与节奏

悬停或聚焦任意花瓣（或点击右侧状态芯片），该瓣微幅外扩、其余花瓣退暗，右侧大号数字与占比说明同步刷新；点击或按 `Enter` / `Space` 可锁定状态，在花瓣间按方向键循环切换，按 `Esc` 解锁或接管回放。

点击 `All time` / `Q4` 在不重建 SVG 节点的前提下平滑过渡六瓣半径与计数，全部六状态严格合计总咨询量；点击 `Dark` / `Light` 切换深浅表层与柔和描边。独立页支持 `?embed`、`?show`、`?replay`，开启减少动效时直接呈现终态半径与读数。
