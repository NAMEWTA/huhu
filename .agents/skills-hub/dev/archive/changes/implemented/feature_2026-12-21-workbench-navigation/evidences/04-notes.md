# 为文档腾出一行

[实施票](../tasks/04-notes.md) · [行为约定](../spec.md)

在相同桌面窗口与示例文件中，文档标签顶边到正文区顶部的距离由 39 CSS px 减为 1 px。切到 Wiki 和记忆仍可打开索引与任务，返回文档保留标签。390 与 320 px 档使用“知识库视图”菜单，笔记列表可打开和收起。检索文字与活动文档保持不变。

知识库用例覆盖文件树、文件计数、切换视图、手机触控、记住所选后重开高亮和记忆审核队列。初次遇到吸顶副本与原目录同时匹配，已用树项角色定位真实目录。复测通过。

补测 B01 键盘菜单、U01 12 个工作台标签的溢出和重开状态、ACC-WB-03 草稿恢复以及重启后的只读文档通过。未测试真实移动设备。

## 验证对象

2026-12-21，在 Windows 独立桌面与无头 Chromium 验收。对象为 043589601 上的 v0.0.19 任务树。命令、测试清单与首次失败按项目本地 `temp/skills-hub/dev/2026-12-21-workbench-navigation/` 下的日志复查。每项单测独立执行 `pnpm exec vitest run <文件>`，Playwright 仅一名 worker。对应的 .log 文件名为 baseline-node、screens-node、e-notes-node、e-delivery-node、e-extra-node。
