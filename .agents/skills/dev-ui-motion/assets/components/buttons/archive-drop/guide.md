# 归档纸片落箱回弹

分类｜按钮与操作
用途｜悬停或聚焦时文档卡片轻盈探头倾斜，真实归档请求完成后文档落入箱内，箱体顺势压扁回弹。
检索｜归档 Archive 动态归档图标 文档落箱 点击回弹 按钮反馈 archive drop
画幅｜3/2
适配｜传入 run(signal) 返回归档接口 Promise；仅移入时抬起纸片预告动作，不会触发真实归档。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| archive-drop | 归档纸片落箱回弹 归档 Archive 动态归档图标 | - | 挂载 const ui = mountArchiveDrop(el, { run: signal => archiveItem(id, { signal }) })，卸载调用 ui.destroy()。 |

## 参数与复用说明

箱体压弹延迟 140ms 与纸片落底时刻精准吻合，呈现扎实的手感与因果关系。

可通过 `--hs-orange`、`--hs-teal`、`--hs-violet`、`--hs-gold`、`--hs-ink`、`--hs-paper` 与 `--hs-line` 映射到宿主主题变量。独立页支持 `?embed`、`?show`、`?replay`，回放在独立预览节点运行，用户交互即时接管且保留已有输入；卸载调用 `destroy()` 释放动画与监听。
