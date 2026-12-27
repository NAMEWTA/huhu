# 触点坐标水波涟漪

分类｜提示与反馈
用途｜以指针真实落点为圆心向外均匀扩散淡紫色水波至最远顶角，键盘激活自动从控件中心扩散。
检索｜点击水波 Ripple 点击涟漪 波纹 触点 扩散 卡片点击反馈 tap ripple
画幅｜3/2
适配｜保留内层波纹 span 的 pointer-events: none 与父容器 overflow: hidden；可编程调用 play(xRatio, yRatio)。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| tap-ripple | 触点坐标水波涟漪 点击水波 Ripple 点击涟漪 | - | 挂载 const ui = mountTapRipple(el, { onChange })，点击自动按落点扩散，卸载调用 ui.destroy()。 |

## 参数与复用说明

快速连点不同位置会即时取消旧水波并从新坐标重新扩散，不会滞留在旧落点。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
