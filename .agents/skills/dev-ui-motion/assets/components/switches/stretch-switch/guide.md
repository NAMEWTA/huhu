# 弹性拉伸开关

分类｜开关与切换
用途｜切换开关时圆形滑块沿行程中段弹性拉宽再回弹收圆，轨道与滑块透明度同步增强。
检索｜拉伸开关 弹性滑块 开关 切换 变宽 胶囊 单色 微动效 stretch switch toggle
画幅｜3/2
适配｜保留原生 role="switch" 按钮和命中区，调用 mountStretchSwitch(el, { value, onChange })，外部状态同步调用 set(boolean)。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| stretch-switch | 弹性拉伸开关 stretch switch toggle | - | 挂载 const ui = mountStretchSwitch(el, { value: false, onChange })，外部更新调用 ui.set(boolean)，卸载调用 ui.destroy()。 |

## 参数与复用说明

滑块宽度随 `mxPulse(x)` 在中段伸展 21 单位并收束；快速连点从当前画面无缝接续，不排队。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
