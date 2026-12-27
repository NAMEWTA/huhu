# 列表拖拽抬起排序

分类｜拖拽与手势
用途｜按住拖动或键盘空格提起行项时微抬投影，邻行通过 FLIP 平滑让位，支持 Escape、触摸取消与焦点保持。
检索｜拖拽排序 Reorder 列表重排 拖动排序 抬起 键盘取消 FLIP drag reorder sortable
画幅｜3/2
适配｜保留每行唯一 data-key 与原 DOM 节点；拖动中只预览，放下确认后触发 onChange(keys)。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| drag-reorder | 列表拖拽抬起排序 拖拽排序 Reorder 列表重排 | - | 挂载 const ui = mountDragReorder(el, { onChange })，支持鼠标、触摸与键盘空格/上下键/Esc，卸载调用 ui.destroy()。 |

## 参数与复用说明

邻行让位动画施加在无命中内层 `<i>` 上，避免按钮在回弹未完时被再次拖动命中错行。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
