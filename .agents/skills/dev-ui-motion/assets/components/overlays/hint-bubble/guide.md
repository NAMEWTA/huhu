# 悬浮聚焦气泡提示

分类｜弹窗与浮层
用途｜组合淡入、微升与缩放三通道入场的无障碍气泡提示，支持悬停、键盘聚焦、触摸点按固定及 Escape 收起。
检索｜气泡提示 Tooltip 悬停提示 键盘聚焦 气泡 弹出提示 入场组合 hint bubble popover
画幅｜3/2
适配｜传 text 设置提示内容，支持 dismiss() 跨区域收起；通过 aria-describedby 自动关联触发按钮。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| hint-bubble | 悬浮聚焦气泡提示 气泡提示 Tooltip 悬停提示 | - | 挂载 const ui = mountHintBubble(el, { text: "说明文案" })，支持 ui.dismiss()，卸载调用 ui.destroy()。 |

## 参数与复用说明

复用 `.hs-rise`、`.hs-fade`、`.hs-zoom` 可独立开关平移、缩放与淡入三通道；点击外部区域或按 `Escape` 自动收起。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
