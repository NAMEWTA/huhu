# 复制上滚确认

分类｜按钮与操作
用途｜点击复制时双层纸片向上轻浮淡出，等待剪贴板写入成功后胶囊文字由 Copy 上滚为带勾 Copied。
检索｜复制 复制成功 双纸片 上滚 剪贴板 按钮反馈 copy roll copied clipboard
画幅｜3/2
适配｜传入 run(signal) 等待 navigator.clipboard.writeText 结果，写入失败自动展示重试提示。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| copy-roll | 复制上滚确认 roll copied clipboard | - | 挂载 const ui = mountCopyRoll(el, { run: () => navigator.clipboard.writeText(text) })，卸载调用 ui.destroy()。 |

## 参数与复用说明

复制图标和确认文字共享同一胶囊尺寸，切换过程不引起按钮宽度抖动。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
