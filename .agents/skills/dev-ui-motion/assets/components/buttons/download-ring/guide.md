# 下载完成圆环

分类｜按钮与操作
用途｜点击下载后外圈弧段旋转流动表示等待，异步完成后下载箭头淡出并顺滑描出居中对勾。
检索｜下载 完成环 下载进度 异步按钮 图标反馈 download ring check loading
画幅｜3/2
适配｜传入 run(signal) 等待真实文件下载/准备完成；等待期弧段仅表示活动忙碌，不虚报百分比。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| download-ring | 下载完成圆环 ring check loading | - | 挂载 const ui = mountDownloadRing(el, { run: signal => downloadAsset({ signal }) })，卸载调用 ui.destroy()。 |

## 参数与复用说明

支持等待中按 `Escape` 或调用 `ui.cancel()` 中止请求并重置回就绪态，失败原位显示重试。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
