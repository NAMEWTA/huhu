# 骨架扫光内容替换

分类｜加载与进度
用途｜固定高度卡片内播放斜向扫光骨架占位，异步数据到达后原位淡入微升替换内容，消除布局跳动。
检索｜骨架屏 Skeleton 加载占位 扫光 内容替换 防跳动 CLS skeleton swap shimmer
画幅｜3/2
适配｜传 run(signal) 返回数据并用 render(card, data) 渲染可信内容节点；骨架与真内容共用同一槽位尺寸。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| skeleton-swap | 骨架扫光内容替换 骨架屏 Skeleton 加载占位 | - | 挂载 const ui = mountSkeletonSwap(el, { run, render })，卸载调用 ui.destroy()。 |

## 参数与复用说明

复用 `.hs-rise` + `.hs-fade` + `.hs-enter` 组合入场类；真实产品请用文本节点填充内容并保持高度一致防止 CLS。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
