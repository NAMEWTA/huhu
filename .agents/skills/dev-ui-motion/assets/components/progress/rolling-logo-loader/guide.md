# 门户滚动加载球

分类｜加载与进度
用途｜等待页面就绪时，带 Logo 的小球沿渐隐细线左右滚动。状态文字和底部波纹保持静止。
检索｜正在加载门户 门户加载 加载动画 首屏等待 启动页 品牌标志 小球滚动 往返 无确定进度 portal loading screen rolling logo loader
画幅｜3/2
适配｜用真实请求控制加载层的显示和移除。替换方形标志与状态文字，保留球壳、外圈和标志共用的周期。已有背景可只取 rolling-logo。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| portal-loader | 门户加载层 首屏等待 loading screen | rolling-logo wave-field | 给父容器设定高度。插入后调用 const loader = mountPortalLoader(stage)，传入 .rl-stage 元素。卸载前调用 loader.destroy()。 |
| rolling-logo | 滚动加载球 小球滚动 Logo 同步旋转 渐变外圈 左右往返 rolling logo | - | 将 .rl-status 和样式放入有宽度的容器即可自动播放。仅需 HTML 和 CSS，移除节点即停止。 |
| wave-field | 蓝色波纹 底部波浪 点阵曲线 静态背景 wave field | - | 给容器指定宽高，传入 .rl-waves 元素调用 drawLoaderWaves(svg)。只绘制一次，移除 SVG 即可。 |

## 接入等待状态

在请求开始时显示 `.rl-status`。完成、取消或失败时移除加载层，分别交给正文、原页面或错误提示接管。一个周期结束只代表小球回到原点。不要用滚动位置推算百分比。保持 `role="status"` 和可读文字，图形对读屏隐藏。

将 `.rl-logo` 换成自己的内联 SVG 或同类名的 `<img class="rl-logo" alt="" src="logo.png">`。标志边长为球径的 60%，旋转时四角仍在内圈内，底部保留随球移动的接触投影。图片缺失时可隐藏整条 `.rl-track`，保留文字。调整 `--rl-width`（默认 320px）、`--rl-line`、`--rl-text`、`--rl-bg`、`--rl-ring-a`、`--rl-ring-b` 和 `--rl-wave` 可适配宿主。强制颜色模式下保留轨道与球体系统边框。

## 核对节奏

实用节奏每 4.8 秒走完一周。每隔 1.2 秒依次经过中心、右端、中心、左端、中心；球体以连续钟摆速度掠过中点不急停，只在两端平滑折返。球径为轨道宽度的 23%，左右行程各为球径的 1.4 倍。外圈和标志每段同向转一圈。球内高光和下方阴影保持朝向。

用 `loader.pause(true)` 暂停，传 `false` 继续。`loader.setTempo(true)` 把周期拉长至 7.2 秒，传 `false` 恢复原速。只取小球时可直接设置 `--rl-period` 和 `--rl-state`（`running` 或 `paused`）。`loader.replay()` 从中心开始新一轮，首轮结束后继续等待。反复重播、切速和暂停时检查外圈与标志对齐。系统启用减少动效后，小球静止在中心，文字仍可见。
