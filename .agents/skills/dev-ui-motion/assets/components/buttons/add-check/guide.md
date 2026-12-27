# 加号旋转对勾

分类｜按钮与操作
用途｜加号两条线段在 180° 翻转的同时平滑折合为确认对勾，外圈扩散柔和圆环反馈。
检索｜添加 加号 对勾 图标变形 选中按钮 add check plus morph toggle
画幅｜3/2
适配｜适用于“添加到列表 / 对比 / 关注项”等快速切换，调用 mountAddCheck(el, { value, onChange })。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| add-check | 加号旋转对勾 plus morph toggle | - | 挂载 const ui = mountAddCheck(el, { value: false, onChange })，外部更新调用 ui.set(boolean)，卸载调用 ui.destroy()。 |

## 参数与复用说明

两条线段共用 180° 旋转与端点线性插值，零额外路径切换即可完成 `+` ↔ `✓` 形态过渡。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
