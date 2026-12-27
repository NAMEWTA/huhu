# 加购落袋角标

分类｜按钮与操作
用途｜点击加购时方块商品旋转落入购物袋，接口确认后袋身轻弹并冒出数字角标确认。
检索｜加入购物车 加购 落袋 角标 电商 按钮反馈 add to cart drop badge
画幅｜3/2
适配｜传初始 count，run(signal) 返回 Promise，兑现值为确认后的非负整数总量或 { count }。失败、取消或迟到响应保留原数。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| cart-drop | 加购落袋角标 cart drop badge | - | 挂载 const ui = mountCartDrop(el, { run: signal => addToCart(id, { signal }) })，卸载调用 ui.destroy()。 |

## 参数与复用说明

袋身填充使用 `--mx-surface` 遮挡落入袋内的商品方块，产生自然的立体落袋遮罩感。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
