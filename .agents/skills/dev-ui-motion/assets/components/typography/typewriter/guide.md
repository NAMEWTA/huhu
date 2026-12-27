# 字素打字机光标

分类｜数字与文字
用途｜使用 Intl.Segmenter 按字素集群逐字键入与逆序删除，不拆碎复合表情符号，末端配闪烁橙色光标。
检索｜打字机 Typewriter 逐字输入 删除 光标 字素 流式文字 AI 输出 typewriter
画幅｜3/2
适配｜传 text 与可选 locale，支持 play(nextText) 与 erase()；开启减少动效时立即呈现完整终态文字。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| typewriter | 字素打字机光标 打字机 Typewriter 逐字输入 | - | 挂载 const ui = mountTypewriter(el, { text: "你好，Motion" })，支持 play() 与 erase()，卸载调用 ui.destroy()。 |

## 参数与复用说明

回删速度为键入的两倍（32ms vs 64ms），节奏紧凑自然；`Intl.Segmenter` 原生兼容中文与组合 Emoji。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
