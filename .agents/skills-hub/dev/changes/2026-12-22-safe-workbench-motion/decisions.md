# 布局与反馈

- 复用 PageHead、SwipeActionRow、IconButton、MasterDetailPane 和同一份 AccountFields。工作区拥有标签与保存状态，模块拥有锁定和导航，按所在页面组合。多动作菜单保留，只有单一删除动作的行直接进入确认。
- 工作台已有选中标记和尺寸观察，沿纵向展开标签，保留可用内容宽度。明暗图标使用 currentColor 和一条 SVG 路径，有限帧按需缓存。仅过渡期间请求帧，反向、卸载和减少动效都会终止旧请求。复制不增加计时器或剪贴板调用。
- 共享基线为 Electron 44.9.1 自带 Chromium 152 和 Web 广泛可用特性。已查看 modern-web-guidance 的布局、表单、工具栏、图标、复制、动效、响应式和无障碍资料。动效以状态为准，不能延迟保存、锁定或导航。
- 用户授权直接优化和发布，未要求安装。产品版本按远端已发布的 v0.0.22 递增一位。仅向辅助评审提供演示截图。

## 实机审美复核

Gemini Neon（XHigh）对三张合成截图指出紧凑导航文字贴边、选中框未包括操作及单账号表单套框。将桌面功能栏从 37px 调到 45px，给三字名称两侧留白。选中轮廓包括行尾按钮。单账号省去重复的组标题和边框，取消使用弱化按钮，保留「取消编辑」的明确名称。新建条目的多账号卡片保留编号。用户要求常驻图标与选中模块名，因此未采纳隐藏入口的建议。

## 本地动效素材与落点

| 固定来源 | 适配 |
| --- | --- |
| [日常操作](https://github.com/NAMEWTA/huhu/tree/30104cec0b6b4cbebab9f75a2ea8c8e550f1640a/.agents/skills/dev-ui-motion/assets/components/feedback/everyday-actions) | copy-roll 与 label-roll，图标和完成文字在原有单元格内切换 |
| [像素粒子开关](https://github.com/NAMEWTA/huhu/tree/30104cec0b6b4cbebab9f75a2ea8c8e550f1640a/.agents/skills/dev-ui-motion/assets/components/switches/pixel-particle-switch) | 复用日月点阵、极角配对与弧线扩散。保留工作台一个按钮与原主题色 |
| [可展开工具栏](https://github.com/NAMEWTA/huhu/tree/30104cec0b6b4cbebab9f75a2ea8c8e550f1640a/.agents/skills/dev-ui-motion/assets/components/navigation/toolbar-expandable) | 当前项展开和淡入。选中状态来自工作台导航，按钮与高亮同高 |
