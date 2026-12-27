# 收入频谱柱卡

分类｜卡片与面板
用途｜按日擦洗收入频谱，在总额下方显示当日读数。切换指标时柱高和金额共用同一进度。
检索｜指标微卡 KPI 金融概览 明暗切换 细竖条 频谱 收入 逐日趋势 income spark bars
画幅｜3/2
适配｜用 options.data.total 和 options.data.impact 分别提供两组读数。每组可设置 income、incomeDelta、incomeSub、ticks（每项 0 至 100）、tickFocus（首尾索引）、unit（每格金额，默认 4.2）。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| kpi-income-bars | 收入频谱柱卡 细竖条 频谱 收入 逐日趋势 income spark bars | - | 调用 const ui = mountKpiIncomeBars(node, {data, onChange})，用 ui.setMetric('impact') 切换指标，卸载时调用 ui.destroy()。 |

## 操作与接入

把 .kinc-board 交给挂载函数。用 --kinc-width 设宽度。切换 Total 与 Impact 时，金额和图形从当前画面同步过渡，实用节奏 380 毫秒，演示节奏 760 毫秒。减少动效时直接显示目标值。

移入图表，或聚焦后按左右方向键逐列查看。Home 和 End 跳到首尾，Esc 恢复概览。注入非空数字序列，聚焦区间用从零开始的索引。

独立页支持 ?embed、?show、?replay。传入 onChange({metric, theme}) 后禁用演示回放。多卡并列时由宿主统一选择指标，分别调用各实例的 setMetric。
