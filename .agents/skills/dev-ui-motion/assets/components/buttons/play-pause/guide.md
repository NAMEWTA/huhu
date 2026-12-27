# 播放暂停变形

分类｜按钮与操作
用途｜三角播放图标与双竖条暂停图标通过双多边形顶点插值流畅变形，并伴随柔和扩散光环。
检索｜播放暂停 图标变形 播放器 按钮切换 媒体控制 单色 微动效 play pause morph
画幅｜3/2
适配｜接入真实播放器时由播放事件驱动 ui.set(isPlaying)，点击回调传给播放器切换逻辑。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| play-pause | 播放暂停变形 play pause morph | - | 挂载 const ui = mountPlayPause(el, { value: false, onChange })，true 呈现暂停双竖条，卸载调用 ui.destroy()。 |

## 参数与复用说明

用两段同拓扑封闭路径将三角形无缝剖分为双竖条，往返切换无跳变；中段扩散细圆环强化点击反馈。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
