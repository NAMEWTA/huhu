# 刷新旋转对勾

分类｜按钮与操作
用途｜点击刷新后循环箭头随呼吸缩放持续旋转等待数据，Promise 兑现后在环心显现确认对勾。
检索｜刷新 重新加载 旋转箭头 异步按钮 同步 refresh turn reload sync
画幅｜3/2
适配｜传入 run(signal) 等待真实列表/数据刷新完成；失败后自动切入原位重试，支持 cancel() 中止。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| refresh-turn | 刷新旋转对勾 turn reload sync | - | 挂载 const ui = mountRefreshTurn(el, { run: signal => reloadData({ signal }) })，卸载调用 ui.destroy()。 |

## 参数与复用说明

旋转时每圈轻微内收再舒张（`1 - 0.2 * mxPulse(p)`），比机械匀速旋转更有弹性。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
