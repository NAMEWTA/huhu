# 弹性分页指示点

分类｜导航与标签
用途｜四页指示点切换时高亮胶囊随跨越距离弹性伸长滑向目标页，再顺滑收束为标准指示条。
检索｜分页指示 轮播页码 指示点 弹性胶囊 导航 page dots pagination indicator
画幅｜3/2
适配｜每个页码保留独立原生按钮与 aria-pressed，调用 mountPageDots(el, { value: 0, onChange }) 联动轮播或引导页。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| page-dots | 弹性分页指示点 dots pagination indicator | - | 挂载 const ui = mountPageDots(el, { value: 0, onChange })，value 为 0–3 页下标，卸载调用 ui.destroy()。 |

## 参数与复用说明

跨多页跳转时胶囊在每经过一格时自然搏动，与轮播滑动或引导步骤配合非常跟手。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
