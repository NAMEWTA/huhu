# 日月深色模式开关

分类｜开关与切换
用途｜八道日光芒旋转收缩隐去，圆盘放大同时切圆滑入形成锐利月牙，一键平滑切换深浅主题。
检索｜深色模式 日月切换 主题开关 太阳 月亮 dark mode sun moon theme switch
画幅｜3/2
适配｜将 --mx-surface 与宿主背景色对齐（月牙遮罩圆使用背景色），调用 mountSunMoon(el, { value, onChange })。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| sun-moon | 日月深色模式开关 moon theme switch | - | 挂载 const ui = mountSunMoon(el, { value: false, onChange })，true 为月亮深色态，卸载调用 ui.destroy()。 |

## 参数与复用说明

切换明暗主题时务必让 `--mx-surface` 与所在容器真实背景一致，以保证月牙切口干净无色差。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
