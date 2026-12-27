# 倒计时环形低时变色

分类｜日期与时间
用途｜以真实系统截止时间校准的环形倒计时器，余时降至 3 秒及以下自动切换橙色警示，归零触发 onEnd 回调。
检索｜倒计时 Timer 截止时间 环形计时器 低时变色 倒数读秒 deadline ring countdown
画幅｜3/2
适配｜传正数 seconds 与 onEnd 回调；后台切回自动按真实墙钟重算剩余时间，再点即可取消重置。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| deadline-ring | 倒计时环形低时变色 倒计时 Timer 截止时间 | - | 挂载 const ui = mountDeadlineRing(el, { seconds: 10, onEnd })，支持 ui.play() 与 ui.cancel()，卸载调用 ui.destroy()。 |

## 参数与复用说明

基于 `Date.now()` 校准而非累加 timer 步长，即使标签页在后台节流也不漂移。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
