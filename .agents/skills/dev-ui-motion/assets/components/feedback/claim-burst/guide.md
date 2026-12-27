# 领取撒花反馈

分类｜提示与反馈
用途｜真实异步领取成功后按钮果冻回弹并迸发彩纸或表情粒子，支持自定义粒子数、彩纸/表情模式及减少动效降级。
检索｜撒花 Confetti 领取奖励 彩纸 彩带 纸屑 果冻 撒表情 emoji 粒子 庆祝 按钮反馈 claim burst
画幅｜3/2
适配｜传入 run(signal) 返回真实领取 Promise，仅在成功后发射粒子；已由宿主确认成功时可直接调用 burst("paper" 或 "emoji")。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| claim-burst | 领取撒花反馈 撒花 Confetti 领取奖励 | - | 挂载 const ui = mountClaimBurst(el, { run, reward: "paper", count: 28 })，卸载调用 ui.destroy()。 |

## 参数与复用说明

彩纸默认 28 片，表情默认 10 个，上限 64 个。领取成功后内层胶囊用 420 毫秒回弹，外层按钮尺寸保持不变。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
