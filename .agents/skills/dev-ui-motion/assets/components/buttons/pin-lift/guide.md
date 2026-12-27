# 图钉抬落置顶

分类｜按钮与操作
用途｜点击置顶时斜悬的图钉先向上微蓄力再垂直钉落桌面，底部落点横线同步延展亮起。
检索｜置顶 图钉 固定 钉住 按钮切换 pin lift sticky toggle
画幅｜3/2
适配｜调用 mountPinLift(el, { value, onChange }) 绑定会话/笔记置顶状态，卸载调用 destroy()。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| pin-lift | 图钉抬落置顶 lift sticky toggle | - | 挂载 const ui = mountPinLift(el, { value: false, onChange })，true 表示已置顶钉牢，卸载调用 ui.destroy()。 |

## 参数与复用说明

向上蓄力位移 `-10 * mxPulse(x)` 赋予落钉动作鲜明的物理顿挫感，收放利落。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
