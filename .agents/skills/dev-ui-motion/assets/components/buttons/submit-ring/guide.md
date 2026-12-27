# 提交收缩等待环

分类｜按钮与操作
用途｜保存或提交按钮内层收窄成圆环旋转等待真实异步结果，完成后展开绘制对勾并显示完成文案，失败原位重试。
检索｜胶囊收缩 提交 保存 重试 按钮收缩 转圈 等待 成功 失败 异步按钮 submit ring done loading
画幅｜3/2
适配｜保持外层按钮固定命中区不推挤相邻取消按钮；传入 run(signal) 返回真实 Promise，拒绝后自动提供原位重试，支持 cancel() 与 destroy()。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| submit-ring | 提交收缩等待环 ring done loading | - | 挂载 const ui = mountSubmitRing(el, { run: signal => saveDraft({ signal }) })，防双击重复提交，卸载调用 ui.destroy()。 |

## 参数与复用说明

可选 label 和 doneLabel 分别设置动作与结果文案。缺少 Promise 时显示可重试错误。外框收窄完全在 SVG 内部进行，不会改变相邻“取消”按钮的布局位置；双击只发起一次请求，取消后迟到结果不会覆写状态。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
