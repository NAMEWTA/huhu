# 伸缩等待环

分类｜加载与进度
用途｜在行内用渐淡弧尾和弧长变化指示持续等待，结束后隐藏。
检索｜行内等待 忙碌 虚线圆环 加载 旋转 呼吸弧 进度 环形加载器 dash ring spinner loader
画幅｜3/2
适配｜传入 busy 和可访问名称 label。减少动效时显示静态符号。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| dash-ring | 伸缩等待环 ring spinner loader | - | 挂载 const ui = mountDashRing(el, options)，用 ui.setBusy(true) 开始，传 false 结束，卸载调用 ui.destroy()。 |

## 参数与复用说明

默认尺寸 1em，可设置 `--ring-size` 为 16px、20px 或 24px。在宿主按钮中预留槽位避免文字位移。结果与重试由宿主呈现。
