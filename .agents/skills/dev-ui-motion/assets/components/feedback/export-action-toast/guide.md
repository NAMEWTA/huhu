# 导出菜单与胶囊轻提示

分类｜提示与反馈
用途｜导出操作按钮展开支持完整键盘导航的格式下拉菜单，选择 PDF、CSV 或分享链接后底部弹簧滑入暗色胶囊轻提示，连续触发时播放微弹确认并自动重置倒计时。
检索｜导出菜单 轻提示 Toast 暗色胶囊 弹簧滑入 连续微弹 操作反馈 export action menu toast
画幅｜3/2
窄屏高度｜270
适配｜传 options.data 自定义导出项与提示文案，也可直接调用 notify(text) 触发提示；点击外部收起菜单，dismiss() 同时清除提示。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| export-action-toast | 导出下拉菜单 暗色弹簧胶囊轻提示 连续触发微弹 export action toast | - | 挂载 const ui = mountExportActionToast(node,{data,duration:2600,onAction})，切卡调用 ui.dismiss()，卸载调用 ui.destroy()。 |

## 操作与节奏

点击 `Export` 按钮或聚焦后按上下方向键、`Enter`、`Space` 展开下拉菜单，支持 `ArrowUp`/`ArrowDown`/`Home`/`End` 巡航与 `Esc` 退回按钮焦点。

传入 `onAction(kind, signal)` 时，返回真实导出或复制操作的 Promise。成功后可返回自定义文案，失败显示 `errorMessage`。切换操作或销毁时中止旧请求并忽略迟到的结果。接入该回调后停用回放。

独立页不导出真实数据。任选一项后菜单立即收起，底部弹簧滑入暗色胶囊 Toast；若在轻提示停留期间再次触发，胶囊以轻快微弹反馈内容更新并重置自动关闭计时器。开启减少动效时即时显隐。独立页支持 `?embed`、`?show`、`?replay`。
