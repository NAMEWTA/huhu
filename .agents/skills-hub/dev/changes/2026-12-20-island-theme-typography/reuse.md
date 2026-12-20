# 依赖和实现依据

| 层 | 复核项 | 取舍 |
| --- | --- | --- |
| 仓库 | [通知组件](https://github.com/NAMEWTA/huhu/tree/067fa29880c40f9105c5601d5336038b76f7f283/packages/workbench/src/notifications)、[头部抽屉](https://github.com/NAMEWTA/huhu/blob/067fa29880c40f9105c5601d5336038b76f7f283/packages/ui/src/styles/components/overlays.css)、[主题](https://github.com/NAMEWTA/huhu/tree/067fa29880c40f9105c5601d5336038b76f7f283/packages/ui/src/themes) | 延用原定位、动画、读写与无障碍语义，以既有主题变量替换固化颜色 |
| 现有参考 | 本地 Orca 的 main.css 使用单一应用字体入口 | 采用同一原则，实际实现直接使用 Huhu 已有的 `--font-ui`。未移植外部代码 |
| 字体 | [Fontsource Noto Sans SC 5.3.2](https://www.npmjs.com/package/@fontsource-variable/noto-sans-sc/v/5.3.2) | 从 wght.css 加载 Unicode 分片，随 Web 和桌面包交付。终端网格用现有 JetBrains Mono 5.3.0 |
| 编辑器 | [现有生成器](https://github.com/NAMEWTA/huhu/blob/067fa29880c40f9105c5601d5336038b76f7f283/scripts/ok-css-build.mjs) | 映射上游主题字体与代码展示。上游目录保持原样。宿主的字体映射由生成器及本 Change 记录 |
