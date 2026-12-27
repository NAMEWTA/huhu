# 逐位进位数字滚轮

分类｜数字与文字
用途｜基于 Intl.NumberFormat 按位独立滚轮滚动，自动保留千分位逗号与小数点不滚动，连续改向从当前帧平滑接续。
检索｜补零滚动 小数 拖动 数字滚动 Number Flow NumberFlow 计数器 数字翻滚 千分位 进位 反向 金额 flow counter
画幅｜3/2
适配｜传 value 与 Intl.NumberFormat 的 format 配置，业务更新调用 set(number)；读屏仅播报格式化终值。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| flow-counter | 逐位进位数字滚轮 数字滚动 Number Flow | - | 挂载 const ui = mountFlowCounter(el, { value: 1289, format })，支持 ui.set(number)，卸载调用 ui.destroy()。 |

## 参数与复用说明

连续拖动时用 `ui.set(value, { scrubbing: true })`。间隔小于 160 毫秒也会自动切换到 220 毫秒的短程滚动。补零和精度用 format 的 minimumIntegerDigits、minimumFractionDigits、maximumFractionDigits 设置。整数位右对齐、小数位左对齐，在 999 ↔ 1,000 进位切换时千分位分隔符保持稳固不跳动。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
