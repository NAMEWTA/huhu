# 发送飞箭按钮

分类｜按钮与操作
用途｜点击发送后小箭头加速斜飞出框，等待真实异步 Promise 完成后按钮文案从 Send 上滚为带勾 Sent。
检索｜发送 箭头飞出 异步提交 按钮反馈 上滚 确认 send arrow sent submit
画幅｜3/2
适配｜必须传入 run(signal) 返回真实发送 Promise；等待中防双击重复提交，失败原位显示重试，取消中止信号。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| send-arrow | 发送飞箭按钮 arrow sent submit | - | 挂载 const ui = mountSendArrow(el, { run: signal => sendMessage({ signal }) })，支持 ui.cancel() 与 ui.destroy()。 |

## 参数与复用说明

不传 `run` 时进入失败可重试状态，不伪造发送成功。等待期间按 `Escape` 可取消请求。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
