# 预算光点进度条

分类｜卡片与面板
用途｜发光圆点沿进度条跟随支出占比，独立刻度指示预算上限。悬停或聚焦查看可用余额或超支额。
检索｜指标微卡 KPI 金融概览 明暗切换 光点进度条 预算上限 支出占比 spending ratio budget target
画幅｜3/2
适配｜用 options.data.total 和 options.data.impact 分别提供两组读数。每组可设置 spend、income、targetPct（预算上限百分比，默认 75）。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| kpi-budget-meter | 预算光点进度条 光点进度条 预算上限 支出占比 spending ratio budget target | - | 调用 const ui = mountKpiBudgetMeter(node, {data, onChange})，用 ui.setMetric('impact') 切换指标，卸载时调用 ui.destroy()。 |

## 操作与接入

把 .kbud-board 交给挂载函数。用 --kbud-width 设宽度。切换 Total 与 Impact 时，金额和图形从当前画面同步过渡，实用节奏 380 毫秒，演示节奏 760 毫秒。减少动效时直接显示目标值。

点击进度条或按 Enter、空格可锁定读数。按 Esc 清除锁定。

独立页支持 ?embed、?show、?replay。传入 onChange({metric, theme}) 后禁用演示回放。多卡并列时由宿主统一选择指标，分别调用各实例的 setMetric。

超过 100% 时只限制轨道长度。零收入时保留支出，比例标为不可用。
