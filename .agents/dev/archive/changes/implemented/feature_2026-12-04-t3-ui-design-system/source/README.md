# Issue #22 来源

- 拉取于 2026-12-04，派发资料与快照只提供日期。状态 OPEN，快照评论数为 0。[GitHub Issue #22](https://github.com/NAMEWTA/huhu/issues/22) · [正文](issue-22.md) · [JSON](issue-22.json)
- T3 Code 设计参考固定于 [5c9b36d97d1b41777f054ab7707557b455fa5771](https://github.com/pingdotgg/t3code/commit/5c9b36d97d1b41777f054ab7707557b455fa5771)。先按固定哈希下载 Issue 链接文件，解包就绪后以 `temp/sources/t3code-pin-5c9b36d/.source-commit` 核对。源码路径和行号见 [research.md](../research.md)。
- huhu Issue 基线 [9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b](https://github.com/NAMEWTA/huhu/commit/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b)，本次主检出 [ee8eb4b6f69d6b4a2d022c055a8cd02e89c489ed](https://github.com/NAMEWTA/huhu/commit/ee8eb4b6f69d6b4a2d022c055a8cd02e89c489ed)。

| 图片 | 观察口径 | 固定出处 |
| --- | --- | --- |
| [桌面工作区](images/app-desktop.webp) | 会话标题起点、页头和工具外框 | [app-desktop.webp](https://raw.githubusercontent.com/pingdotgg/t3code/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/marketing/src/assets/app-desktop.webp) |
| [右面板](images/right-panel.webp) | 面板控制位置、工具组和快捷键列 | [right-panel.webp](https://raw.githubusercontent.com/pingdotgg/t3code/5c9b36d97d1b41777f054ab7707557b455fa5771/docs/user/images/right-panel.webp) |
| [设置组](images/provider-instance-card.webp) | 同组行与输入对齐。截图讲解用标注由源码还原几何 | [provider-instance-card.webp](https://raw.githubusercontent.com/pingdotgg/t3code/5c9b36d97d1b41777f054ab7707557b455fa5771/docs/user/images/provider-instance-card.webp) |

三张原图均为 2880×1800 WebP，用于核对画面中的对齐关系。原型使用本仓库 huhu 品牌及控件，资产归属见 [reuse.md](../reuse.md)。
