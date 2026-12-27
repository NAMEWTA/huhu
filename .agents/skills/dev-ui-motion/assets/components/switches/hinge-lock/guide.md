# 铰链开锁切换

分类｜开关与切换
用途｜锁梁以左侧支点为铰链流畅掀开 48° 进入解锁态，再点回扣锁紧，权限反馈直观干脆。
检索｜解锁 锁定 锁梁 权限开关 安全切换 hinge lock unlock security
画幅｜3/2
适配｜权限结果须由真实业务接口决定，调用 mountHingeLock(el, { value, onChange })，true 表示已解锁。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| hinge-lock | 铰链开锁切换 lock unlock security | - | 挂载 const ui = mountHingeLock(el, { value: false, onChange })，外部同步调用 ui.set(boolean)，卸载调用 ui.destroy()。 |

## 参数与复用说明

仅旋转左支点 `(-10, 0)` 处的锁梁路径，锁体稳固不动，小尺寸图标下依然一眼辨识。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
