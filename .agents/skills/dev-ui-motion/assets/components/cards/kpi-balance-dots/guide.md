# 余额点阵峰群卡

分类｜卡片与面板
用途｜18 列点阵随余额滚动切换。指针或方向键定位到任一列时，仅强调该列，显示桶序和高度。
检索｜指标微卡 KPI 金融概览 明暗切换 点阵微柱 余额 峰群 分桶 balance dot matrix
画幅｜3/2
适配｜用 options.data.total 和 options.data.impact 分别提供两组读数。每组可设置 balance、balanceDelta、balanceSub、dots（每项 0 至 5）、dotFocus（首尾索引）。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| kpi-balance-dots | 余额点阵峰群卡 点阵微柱 余额 峰群 分桶 balance dot matrix | - | 调用 const ui = mountKpiBalanceDots(node, {data, onChange})，用 ui.setMetric('impact') 切换指标，卸载时调用 ui.destroy()。 |

## 操作与接入

把 .kbdot-board 交给挂载函数。用 --kbdot-width 设宽度。切换 Total 与 Impact 时，金额和图形从当前画面同步过渡，实用节奏 380 毫秒，演示节奏 760 毫秒。减少动效时直接显示目标值。

移入图表，或聚焦后按左右方向键逐列查看。Home 和 End 跳到首尾，Esc 恢复概览。注入非空数字序列，聚焦区间用从零开始的索引。

独立页支持 ?embed、?show、?replay。传入 onChange({metric, theme}) 后禁用演示回放。多卡并列时由宿主统一选择指标，分别调用各实例的 setMetric。
