# 汉堡菜单叉号变形

分类｜导航与标签
用途｜三条水平菜单线收拢至中轴、中线淡出，上下两线伴随轻盈过冲旋成关闭叉号。
检索｜菜单 汉堡菜单 关闭 图标变形 导航切换 menu cross hamburger close
画幅｜3/2
适配｜绑定真实抽屉/导航菜单的展开状态，外部开关变化时调用 ui.set(isOpen)。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| menu-cross | 汉堡菜单叉号变形 cross hamburger close | - | 挂载 const ui = mountMenuCross(el, { value: false, onChange })，true 呈现关闭叉号，卸载调用 ui.destroy()。 |

## 参数与复用说明

旋转角叠加 `+30° × mxPulse(x)` 扭转弧度，比纯线性旋转更具手腕翻折质感。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
