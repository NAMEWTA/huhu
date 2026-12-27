# 月付年付价格滚动切换

分类｜开关与切换
用途｜月付/年付滑动胶囊切换器联动带币种的逐位滚动金额，并实时计算展示年付节省百分比。
检索｜价格切换 Pricing 月付 年付 计费 数字滚动 价格变化 节省 SaaS 定价 price switch billing
画幅｜3/2
适配｜传 month、year 同币种单价及可选 Intl.NumberFormat 配置；快速来回切换从当前滚轮位置无缝反向接续。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| price-switch | 月付年付价格滚动切换 价格切换 Pricing 月付 | - | 挂载 const ui = mountPriceSwitch(el, { month: 29, year: 290, onChange })，支持 ui.set(annual)，卸载调用 ui.destroy()。 |

## 参数与复用说明

货币符号与分隔符静止不动，仅数位独立翻转；年付折扣按 `12 × month` 自动四舍五入计算。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
