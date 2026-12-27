# 星标放射收藏

分类｜按钮与操作
用途｜点击星标时五角星轻微放大并填满实色，外圈五道放射短线只在选中时短促绽放。
检索｜收藏 星标 星形 收藏夹 按钮反馈 favorite star burst toggle
画幅｜3/2
适配｜调用 mountFavoriteStar(el, { value, onChange })，与后端收藏状态双向同步。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| favorite-star | 星标放射收藏 star burst toggle | - | 挂载 const ui = mountFavoriteStar(el, { value: false, onChange })，外部更新调用 ui.set(boolean)，卸载调用 ui.destroy()。 |

## 参数与复用说明

星体始终朝上。选中时五道放射线相隔 72°，撤回时只收起填色。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
