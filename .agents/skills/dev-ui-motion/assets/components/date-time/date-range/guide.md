# 日历跨行区间选择

分类｜日期与时间
用途｜七列日历网格支持正向或反向点选起止日期，区间带顺滑错峰淡入、键盘方向键漫游与 Escape 清除未完选择。
检索｜选日期 Date Range 日历 日期区间 日期范围 范围选择 起止日期 反向 跨行 date range picker
画幅｜3/2
适配｜用 days（1–42 项完整日期名）和 labels（短日号）传入真实月份；month 是月份说明，weekdays 为从第一项起的七个星期标签，disabled 传禁选位置（从 1 开始）。包含禁选日的区间会被拒绝。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| date-range | 日历跨行区间选择 选日期 Date Range | - | 挂载 const ui = mountDateRange(el, { days, value: [9, 13], onChange })，卸载调用 ui.destroy()。 |

## 参数与复用说明

采用漫游 tabindex，支持方向键/Home/End 在网格间快速移动；先选晚日再选早日会自动排序区间。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
