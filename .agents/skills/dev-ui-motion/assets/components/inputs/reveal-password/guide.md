# 密码明文眨眼切换

分类｜输入与表单
用途｜切换密码可见性时斜线沿路径顺滑擦除、悬停轻眨瞳孔，保留光标选区且离开控件或窗口失焦时自动隐藏明文。
检索｜显示密码 Reveal 密码可见性 眼睛动态图标 明文 切换 密码框 表单交互 reveal password
画幅｜3/2
适配｜沿用同一原生 input 不丢输入法与选区；按 Escape、离开组件或切换标签页自动恢复 password 掩码。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| reveal-password | 密码明文眨眼切换 显示密码 Reveal 密码可见性 | - | 挂载 const ui = mountRevealPassword(el)，支持 ui.set(boolean) 显隐明文，卸载自动隐藏并调用 ui.destroy()。 |

## 参数与复用说明

安全保护默认开启：焦点移出控件、窗口切到后台或组件卸载时均自动切回掩码状态。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
