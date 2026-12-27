# 勾选复选框

分类｜输入与表单
用途｜原生 checkbox 勾选时方框轻旋微弹并填充实色，内部反白对勾沿路径顺滑描出。
检索｜记住选择 复选框 勾选 表单 checkbox check mark toggle
画幅｜3/2
适配｜保留原生 input[type="checkbox"] 语义与键盘空格切换，调用 mountCheckMark(el, { value, onChange })；--mx-surface 用于反白勾线。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| check-mark | 勾选复选框 check mark toggle | - | 挂载 const ui = mountCheckMark(el, { value: false, onChange })，外部变更调用 ui.set(boolean)，卸载调用 ui.destroy()。 |

## 参数与复用说明

接入项目表单时可将 SVG 文字替换为真实 `<label>`，保留复选框图形层与 `--mx-surface` 反白对比。

使用 `--mx-surface`、`--mx-ink`、`--mx-border` 与 `--mx-focus` 映射到宿主主题变量。独立页支持 `?embed` 隐藏工具栏、`?show` 切换演示节奏、`?replay` 播放一轮动作；用户主动操作即刻接管回放，卸载前调用 `destroy()` 释放帧循环与监听。
