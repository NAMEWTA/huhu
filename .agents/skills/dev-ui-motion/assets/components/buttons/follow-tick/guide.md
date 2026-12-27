# 关注状态切换

分类｜按钮与操作
用途｜点击关注时加号旋转 90° 并随 Follow 上滚切换为带对勾的 Following，胶囊宽度随之流畅舒展。
检索｜关注 关注状态 订阅 胶囊按钮 上滚切换 follow following tick button
画幅｜3/2
适配｜调用 mountFollowTick(el, { value, onChange })；接入社交关注接口时可配合乐观更新与失败回滚 ui.set(prev)。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| follow-tick | 关注状态切换 following tick button | - | 挂载 const ui = mountFollowTick(el, { value: false, onChange })，外部同步调用 ui.set(boolean)，卸载调用 ui.destroy()。 |

## 参数与复用说明

替换中英文文案时可调整 `mxLabel` 宽度参数（默认 113）以匹配字符长度，保持胶囊不溢出。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
