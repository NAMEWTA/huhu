# 书签收藏填充

分类｜按钮与操作
用途｜点击收藏时书签向下沉落并自上而下填充实色、补齐底角燕尾，同时底线显现稳固落点。
检索｜书签 收藏 填充 切换 按钮反馈 bookmark fill save toggle
画幅｜3/2
适配｜保留原生按钮 aria-pressed 状态，调用 mountBookmarkFill(el, { value, onChange }) 接入收藏接口。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| bookmark-fill | 书签收藏填充 fill save toggle | - | 挂载 const ui = mountBookmarkFill(el, { value: false, onChange })，外部同步调用 ui.set(boolean)，卸载调用 ui.destroy()。 |

## 参数与复用说明

高度填充与位移由同一进度 `x` 驱动，末段 20% 渐显燕尾尖角，避免矩形溢出燕尾边界。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
