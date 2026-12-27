# 线框立方体旋转

分类｜图标与图形
用途｜纯数学透视投影实时绘制旋转 3D 线框立方体，单条 SVG path 驱动十二条棱边流畅翻滚。
检索｜线框立方体 旋转立方体 3D 几何 图标 装饰动效 wire cube 3d wireframe
画幅｜3/2
适配｜无 WebGL 依赖，单 path 每帧投影 8 顶点；作为加载标或空状态图形使用时可去掉演示按钮。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| wire-cube | 线框立方体旋转 cube 3d wireframe | - | 挂载 const ui = mountWireCube(el, options)，调用 ui.play() 旋转一圈，卸载调用 ui.destroy()。 |

## 参数与复用说明

所有 12 条棱合并为单条 SVG 路径更新，DOM 开销极低；支持 `prefers-reduced-motion` 自动停在清晰静帧。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
