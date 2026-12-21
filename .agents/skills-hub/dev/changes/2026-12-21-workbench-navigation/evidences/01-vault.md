# 再次启动回到资料库

[实施票](../tasks/01-vault.md) · [行为约定](../spec.md)

首次没有记录显示选择页，示例按钮与导览在同一标题栏。打开成功后重启无需再次选择。主动关闭后重启停留在选择页。通过现有 preload 以只读方式打开已有资料库后再次重启，编辑器为不可编辑，没有记住按钮，文件字节不变。改名原资料库并在原路径放空目录后提示重选，该目录仍为空。

startup-vault 两项、tour-entries 三项及启动、导览、ACC-WB-03 通过。覆盖显式路径优先、损坏记录、非空目标、示例、重启、只读和切换时保留草稿。应用最小窗口宽 820 px，实测 1280 和 820 px 均不挤占原生控件。未在用户资料库中操作。没有元数据的纯只读文件夹需重新选择。Windows 未模拟 POSIX 文件权限或物理拔盘。

## 验证对象

2026-12-21，在 Windows 独立桌面与无头 Chromium 验收。对象为 043589601 上的 v0.0.19 任务树。命令、测试清单与首次失败按项目本地 `temp/skills-hub/dev/2026-12-21-workbench-navigation/` 下的日志复查。每项单测独立执行 `pnpm exec vitest run <文件>`，Playwright 仅一名 worker。对应的 .log 文件名为 ut-start、ut-tour、first-node、e-delivery-node、e-extra-node。
