# 步进计数滚动

分类｜输入与表单
用途｜左右加减按钮驱动胶囊中央数字垂直平滑滚轮变化，连按累计不丢点击，到达上下限自动置灰边界键。
检索｜数量步进 步进器 加减 计数滚动 购物车数量 数字翻滚 count stepper numeric
画幅｜3/2
适配｜保留减/加双原生按钮与 aria-disabled 边界提示，调用 mountCountStepper(el, { value: 3, min: 0, max: 99, onChange })。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| count-stepper | 步进计数滚动 count stepper numeric | - | 挂载 const ui = mountCountStepper(el, { value: 3, onChange })，支持 ui.set(n) 同步，卸载调用 ui.destroy()。 |

## 参数与复用说明

快速连按两次加号准确递增两次，动画从当前中间浮点值无缝接续到新目标值。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
