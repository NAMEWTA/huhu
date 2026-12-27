# 晴云雨动态天气图标

分类｜图标与图形
用途｜点击在晴天、多云与太阳雨三态间平滑切换，悬停或聚焦时太阳缓转、云朵轻飘、斜雨滴连绵下落。
检索｜天气切换 Weather 动态图标 太阳旋转 云飘 下雨 晴天 太阳雨 天气图标 weather icon
画幅｜3/2
适配｜调用 mountWeatherIcon(el, { value: 2, onChange })，0 晴天 / 1 多云 / 2 太阳雨；静置暂停循环以节省电量。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| weather-icon | 晴云雨动态天气图标 天气切换 Weather 动态图标 | - | 挂载 const ui = mountWeatherIcon(el, { value: 2, onChange })，外部同步调用 ui.set(0/1/2)，卸载调用 ui.destroy()。 |

## 参数与复用说明

默认暂停无限循环动画，仅在 `:hover`、`:focus-visible` 或设置 `data-moving` 时播放，兼顾省电与趣味。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
