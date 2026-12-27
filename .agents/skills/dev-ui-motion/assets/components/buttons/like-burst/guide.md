# 点赞爆发计数

分类｜按钮与操作
用途｜点击爱心时轮廓脉冲放大、实心填充、八向粒子绽放，同时右侧数字平滑上滚加一，再点回落原数。
检索｜点赞 爱心 喜欢 计数联动 粒子 按钮反馈 单色 微动效 like burst heart counter
画幅｜3/2
适配｜用权威点赞状态和基础计数替换默认 base: 128，调用 mountLikeBurst(el, { value, base, onChange })；计数与读屏文案自动联动。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| like-burst | 点赞爆发计数 burst heart counter | - | 挂载 const ui = mountLikeBurst(el, { value: false, base: 128, onChange })，支持 ui.set(boolean) 同步，卸载调用 ui.destroy()。 |

## 参数与复用说明

八颗粒子仅在点赞上升（`rising`）阶段散射，取消点赞时安静退回原数。`base` 为不含当前用户点赞的基础计数。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
