# 再次启动回到资料库

[实施票](../tasks/01-vault.md) · [行为约定](../spec.md)

首次没有记录显示选择页，示例按钮与导览在同一标题栏。打开成功后重启无需再次选择。主动关闭后重启停留在选择页。通过现有 preload 以只读方式打开已有资料库后再次重启，编辑器为不可编辑，没有记住按钮，文件字节不变。改名原资料库并在原路径放空目录后提示重选，该目录仍为空。

startup-vault 两项、tour-entries 三项及启动、导览、ACC-WB-03 通过。覆盖显式路径优先、损坏记录、非空目标、示例、重启、只读和切换时保留草稿。应用最小窗口宽 820 px，实测 1280 和 820 px 均不挤占原生控件。未在用户资料库中操作。没有元数据的纯只读文件夹需重新选择。Windows 未模拟 POSIX 文件权限或物理拔盘。

## 验证对象

2026-12-21，在 Windows 独立桌面与无头 Chromium 验收。对象为 043589601 上的 v0.0.19 任务树。命令、测试清单与首次失败按项目本地 `temp/skills-hub/dev/2026-12-21-workbench-navigation/` 下的日志复查。每项单测独立执行 `pnpm exec vitest run <文件>`，Playwright 仅一名 worker。对应的 .log 文件名为 ut-start、ut-tour、first-node、e-delivery-node、e-extra-node。

## 首轮发布回查

[发行任务 50712484925](https://github.com/NAMEWTA/huhu/actions/runs/50712484925) 的 Linux 全仓测试出现 3 项剪贴板失败。分支 macOS 和标签 Ubuntu 的普通 CI 同样命中。主进程新增用户配置读取后，剪贴板用例提供的 Electron 模拟对象缺少 app.getPath，启动在注册 huhu:copyText 前中断。Windows 上用 `pnpm exec vitest run apps/desktop/test/clipboard-ipc.test.ts` 复现 3/3 失败及启动异常，记录在 ut-clip-before.log。

为这组测试提供进程独立的空配置路径，在首次载入主进程之前隔离 HUHU_VAULT。保留原有复制、读回、定时清除与保护外部剪贴板的断言。按原命令复验 3/3 通过，启动文件单测 2/2 通过，见 ut-clip.log 和 ut-start2.log。此次补正仅涉及测试环境与验收记录，应用行为未变。
