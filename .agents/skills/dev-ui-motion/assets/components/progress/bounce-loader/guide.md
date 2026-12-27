# 四点错峰弹跳加载

分类｜加载与进度
用途｜四颗配色圆点以负延迟错峰弹跳，纯 CSS 合成层驱动零帧循环开销，适合未知时长的轻量等待。
检索｜弹跳加载 Bounce 加载动效 四点跳动 错峰 纯 CSS 加载动画 波浪 等待 bounce loader
画幅｜3/2
适配｜纯 CSS 只需保留 .hs-bounce 节点并由宿主业务加载态切换 data-running；或调用 mountBounceLoader(el, { value })。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| bounce-loader | 四点错峰弹跳加载 弹跳加载 Bounce 加载动效 | - | 挂载 const ui = mountBounceLoader(el, { value: true })，调用 ui.set(boolean) 启停，卸载调用 ui.destroy()。 |

## 参数与复用说明

使用负 `animation-delay` 让四个点首帧即处于波浪相位，避免同时起跳的生硬感。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
