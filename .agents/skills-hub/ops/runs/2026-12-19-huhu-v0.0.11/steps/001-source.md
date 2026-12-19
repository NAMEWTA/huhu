---
format: ops-step-v1
run_id: 2026-12-19-huhu-v0.0.11
step_id: 001-source
recorded_at: 2026-12-19T09:12:42.160Z
writer: codex
---

# 代码与本机验收

2026-12-19 17:11（UTC+8）将[产品提交 4cd008ba8](https://github.com/NAMEWTA/huhu/commit/4cd008ba846afe98fb79a273b45229e89c05b762)同步推送至 main 和附注标签 v0.0.11。解引用、[发布工作流](https://github.com/NAMEWTA/huhu/actions/runs/50469287497)、[标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50469287518)及[分支 CI](https://github.com/NAMEWTA/huhu/actions/runs/50469287504)的产品 SHA 一致。先前未提交的工具技能和工具导航改动未纳入本次发布。

本机串行检查通过。8 个定向测试文件共 140 项，全仓类型、lint、格式、knip、版本同步及开发证据结构均通过。Open Knowledge 补丁重放逐字节一致。无头 Chromium 在 900px 浅色和 320px 深色检查了新建会话、模板笔记、机器侧栏和真实文件树组件，数据使用本机测试夹具。已确认按标签过滤保留空目录和展开状态、清除恢复、程序草稿与提交值。没有占用用户桌面。

首轮遇到共享输入不接受额外属性、控件变体名与外壳 CSS 类冲突和测试选中隐藏值，分别修正后复验。视觉检查排除了虚拟树吸顶副本，修正窄侧栏换行和低对比底色。未在本机运行全量单测、Electron E2E、打包及 Linux 应用与 Orca 逐页并排视觉比对。
