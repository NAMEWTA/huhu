# 九点对角波纹

分类｜加载与进度
用途｜3×3 九点矩阵按行列曼哈顿距离依次传递余弦呼吸波，点径与亮度沿对角线轻盈起伏。
检索｜九点波纹 点阵 对角线 加载动效 矩阵呼吸 dot grid matrix loader
画幅｜3/2
适配｜轻量 3×3 矩阵加载器，纯视觉指示时去掉交互按钮并按需循环。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| dot-grid | 九点对角波纹 grid matrix loader | - | 挂载 const ui = mountDotGrid(el, options)，调用 ui.play() 播放一轮波纹，卸载调用 ui.destroy()。 |

## 参数与复用说明

相位偏移为 `(col + row) * 1.18`，沿左上到右下形成平滑对角传播波，无突兀跳帧。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
