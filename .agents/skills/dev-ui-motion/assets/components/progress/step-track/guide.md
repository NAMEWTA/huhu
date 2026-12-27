# 三步打勾进度条

分类｜加载与进度
用途｜点击步骤圆点时底部进度线横向延展，新完成节点微弹切为橙底对勾，再点末步支持自然回退。
检索｜步骤条 Stepper 步骤进度 逐步打勾 连线 回退 引导流程 step track wizard
画幅｜3/2
适配｜调用 mountStepTrack(el, { value: 1, onChange })；增加按钮数量即可自动适配任意步数。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| step-track | 三步打勾进度条 步骤条 Stepper 步骤进度 | - | 挂载 const ui = mountStepTrack(el, { value: 1, onChange })，调用 ui.set(count) 同步完成步数，卸载调用 ui.destroy()。 |

## 参数与复用说明

进度线采用合成层 `scale: var(--hs-fill) 1`，零布局重排；点已完成末步自动回退一步。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
