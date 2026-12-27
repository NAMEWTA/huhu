# 搜索工具栏变形

分类｜输入与表单
用途｜将两个紧凑按钮展开成搜索输入框，返回时收回并恢复焦点。
检索｜ToolbarDynamic Toolbar Dynamic 搜索工具栏 展开搜索框 搜索框 展开 收起 草稿 工具条 输入 笔记 search input
画幅｜3/2
适配｜关联当前列表的真实查询。保留草稿并处理输入法合成，点击外部不抢回已转移的焦点。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| toolbar-dynamic | 搜索工具栏变形 ToolbarDynamic | - | 对提取的 .mp-toolbar-dynamic 调用 const demo = mountToolbarDynamic(node, { onChange })。卸载调用 demo.destroy()。 |

工具栏从 `6.125em` 展开到 `18.75em`，最大宽度为容器的 90%。宽度过渡 200 毫秒，输入框用 155 毫秒淡入。示例中的个人资料按钮默认禁用，接入真实入口时再启用。

点击放大镜后焦点进入搜索框。用 `onChange(value)` 更新列表，中文选词期间跳过中间值。按 Esc 或点击返回会收起并回焦到放大镜，点击或 Tab 移到外部则保留新焦点。再次展开可继续编辑草稿。宿主可调用 `demo.setOpen(true)` 展开，调用 `demo.dismiss()` 收起且不抢焦点。

外层提供有宽高的容器并设置 `container-type: size`，也可改为项目字号。用 `demo.replay()` 试播，`demo.setTempo(true)` 放慢节奏。系统偏好减少动效时核对同一内容和操作结果。
