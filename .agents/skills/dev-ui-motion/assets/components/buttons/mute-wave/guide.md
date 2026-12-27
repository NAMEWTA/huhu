# 静音声波切换

分类｜按钮与操作
用途｜切换静音时三道弧形声波由外向内依次错峰消隐，同时静音叉号自中心缩放显现。
检索｜静音 音量 声波 音频开关 播放器控制 mute wave sound volume toggle
画幅｜3/2
适配｜调用 mountMuteWave(el, { value, onChange })，true 表示静音态；接入音频播放器时同步实际 muted 状态。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| mute-wave | 静音声波切换 sound volume toggle | - | 挂载 const ui = mountMuteWave(el, { value: false, onChange })，外部同步调用 ui.set(boolean)，卸载调用 ui.destroy()。 |

## 参数与复用说明

三道声波按索引错峰 0.5 权重消退，比整体淡出更具层次感；取消静音时逆序恢复。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
