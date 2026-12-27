# 单线弹性滑块

分类｜滑块与调节
用途｜原生 range 滑块驱动单色轨道与实心圆柄跟手移动，中段拖动时手柄半径平滑微涨。
检索｜水平滑块 拖动 滑杆 范围调节 音量 亮度 单色 slider track range
画幅｜3/2
适配｜保留原生 input[type="range"] 的键盘方向键、Home/End 与触摸纵向滚动保留（touch-action: pan-y），调用 mountTrackSlider(el, { value, onChange })。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| track-slider | 单线弹性滑块 slider track range | - | 挂载 const ui = mountTrackSlider(el, { value: 68, onChange })，value 为 0–100 整数，卸载调用 ui.destroy()。 |

## 参数与复用说明

透明原生滑块直接覆于轨道上方，天然支持键盘、读屏与触摸拖动，SVG 层零事件抢占。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
