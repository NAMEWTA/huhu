# 赞同拇指加一

分类｜按钮与操作
用途｜点击赞同时大拇指轻仰脉冲并填充实色，右侧浮出 +1 文字顺势上飘消散。
检索｜赞同 大拇指 点赞 加一 按钮反馈 thumbs up plus one like
画幅｜3/2
适配｜调用 mountThumbPlus(el, { value, onChange })，与“点赞爆发计数”区分：本组件聚焦轻巧 +1 飘字二态赞同。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| thumb-plus | 赞同拇指加一 plus one like | - | 挂载 const ui = mountThumbPlus(el, { value: false, onChange })，外部同步调用 ui.set(boolean)，卸载调用 ui.destroy()。 |

## 参数与复用说明

`+1` 仅在赞同上升方向（`rising`）飘出，取消赞同时只柔和退色与回正。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
