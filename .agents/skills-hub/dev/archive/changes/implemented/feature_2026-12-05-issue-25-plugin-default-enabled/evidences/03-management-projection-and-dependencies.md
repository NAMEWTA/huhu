# 03 工作台首屏与插件状态

在真实 Engine 上停用账本后，Linux Chromium 进入工作台，等待当前 Vault 的 `plugins.list` 时仍会看见账本和 SSH。列表返回后账本才消失。复现只延迟这一项响应，其他请求正常到达 Engine。首屏截图在内核插件中心可见、浏览器已绘制两帧且列表仍在等待时保存。[原票](../tasks/03-management-projection-and-dependencies.md) · [修正前日志](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-before-visual.log) · [修正前截图](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-first-paint-before.png)

`0cd957c9b5a2e787bb7d18ad88a6411640346e36` 让注册表等待当前 Vault 的插件状态。等待期间保留内核管理入口，插件的固定首页卡片显示既有加载占位。收到列表后，工作台按当前返回的活动插件展示入口。连接切换时重新取列表，同一连接上的后台刷新保留已确认的入口。五份定向 Vitest 共 36 项通过，包括固定卡片的业务读取、迟到的旧响应、同 Vault 更换端点和切换 Vault。新回归用例经格式整理后单独复跑通过。[实施回执及五份日志](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d1/report01.md) · [回归用例复跑](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-test-formatted.log)

| Linux 入口 | 等待列表时 | 收到列表后 |
| --- | --- | --- |
| 真实 LAN HTTP，Chromium 158.0.8127.18 | 插件中心可用，账本、SSH 均隐藏 | SSH 出现，已停用的账本继续隐藏。[日志](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-after.log) · [首屏截图](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-first-paint-after.png) |
| 真实桌面，Electron 44.9.1、Chromium 152.0.7977.167 | 同一临时 Vault 内停用账本，重新加载窗口后只有内核入口可用 | SSH 出现，账本继续隐藏。[桌面构建](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-electron-build.log) · [桌面日志](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-electron-green.log) |

在 LAN 浏览器里启用账本触发后台刷新，原有 SSH 入口持续可见。随后断开实际事件 WebSocket，重连期间先收起旧入口，收到当前列表后恢复正确的入口。Web 测试由夹具在临时 Vault 上把公开监听接到真实 Engine，测试进程使用 `umask 0077`。桌面测试从构建出的应用启动，使用独立的 Vault 和 Engine。Workbench、Ledger、SSH、Desktop 四个包的类型检查及两项修复涉及的 18 个文件的格式、lint 均通过。[Web 操作](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-workbench.mjs) · [Electron 操作](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugin-pending-electron.mjs) · [格式](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/uuid-pending-affected-format.log) · [lint](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/uuid-pending-affected-lint.log)

本次验收覆盖 P30 中的首屏等待、刷新和重连。生产列表当前按 `state` 过滤。Lead 已按 #21 02 原票把此版本交给独立 Web 装配。K2 确认、02 完成启动协调后，03 在新装配包中接统一的 `runtimeState` 和 `awaiting-activation` 投影，同时完成管理写入、依赖确认与各入口的调用准入。整票、候选全量套件和组合旅程均待验收。[启动协调](02-preferences-and-startup-reconcile.md) · [实际交接与依据](../../process_2026-12-05-program-issues-21-24-25/program.md#当前接续点)

## 实际准入与重启

提交 `a9217546390fe2c1ac92d726e8693255368e2789` 把期望设置、运行状态和硬依赖确认接到真实 Dispatcher、按需调用、设置贡献及命令面板。13 个定向文件共 282 项通过、4 项跳过。Linux Electron 中停用知识库后入口消失，重启桌面后仍保持关闭；再次启用后入口恢复。同一 Vault 的新格式偏好落盘也已验证，验收用例修正提交为 `6a7ddbe26649ce948a7b1dc6eee8430d65b77fc5`。[实施与逐项日志](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d6/report02.md) · [Electron 实走](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins-visible-shell-fixed.log)
