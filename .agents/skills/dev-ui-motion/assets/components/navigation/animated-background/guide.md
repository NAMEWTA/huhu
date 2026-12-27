# 共享滑动底色

分类｜导航与标签
用途｜移过项目时底色在不同宽度的按钮之间滑动，点击锁定，移出恢复已选项。
检索｜分段切换 列表 网格 滑动指示器 AnimatedBackground Animated Background 分段控件 标签 背景 滑块 悬停 点击 高亮 animated tabs
画幅｜3/2
适配｜高亮层按按钮尺寸定位，中途横向伸展 12%，按钮保持静止。区分预览项与已提交选项。

[试玩](index.html) · [样式](style.css) · [交互](script.js)

| 片段 | 局部效果与别名 | 依赖 | 最小接法 |
| --- | --- | --- | --- |
| animated-background | 共享滑动底色 AnimatedBackground | - | 对提取的 .mp-animated-background 调用 const demo = mountAnimatedBackground(node)。卸载调用 demo.destroy()。 |

`demo.select(2)` 选中第三项。支持 `{ enableHover, initialIndex, onChange }`，设置 `enableHover:false` 只在选择后移动。支持左右方向键与 Home/End 切换，以实际按钮边界计算目标，初次挂载与尺寸变化时无跳变重定位。

外层提供有宽高的容器并设置 `container-type: size`，也可改为项目字号。用 `demo.replay()` 试播，`demo.setTempo(true)` 放慢节奏。系统偏好减少动效时核对同一内容和操作结果。
