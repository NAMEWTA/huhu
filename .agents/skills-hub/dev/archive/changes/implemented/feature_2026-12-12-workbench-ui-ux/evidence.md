# 工作台 · Windows 联合验收

[12 月 15 日混合输入设备复核](evidences/17-integration.md#2026-12-15-windows-混合输入设备复核)记录功能栏尺寸、卡片位置、窄屏和逐项回归。以下保留前次联合验收的范围与结果。

[规格 J01–J20](spec.md) · [动效 M01–M05](motion.md) · [确认稿](prototype-review.md) · [候选与失效复验](../process_2026-12-13-program-system-alignment/evidences/04-acceptance.md)

[17 入口索引](evidences/17-integration.md)逐项登记 23 组 276 个入口，P7 指纹 `e4c2e1970ba2bb0f1c5cb01d9634e1daf434f6ff8d87d6714438889d85bb20b4`。win-pairs-4 的 432 次采集都有同环境对照。触控目标、字体和真实业务数据造成可见差异。采集跨越多次修订，影响到的流程单列复验。旧 A09 的 25 组画面只用于历史回查。

| 工作流 | 现行验证 |
| --- | --- |
| [01 公共控件](evidences/01-controls.md)、[02 外壳](evidences/02-shell.md)、[03 首页](evidences/03-home.md)、[15 设置](evidences/15-system.md) | 四主题明暗、导航、首次进入与草稿返回。Windows 标题栏 6 项首轮 4 项通过，另 2 项复验通过。原生窗口下限与 CDP 内容宽度分列。 |
| [04 笔记](evidences/04-notes.md)、[05 任务](evidences/05-tasks.md)、[06 收件](evidences/06-inbox.md) | [组合 02](../process_2026-12-13-program-system-alignment/evidences/02-workbench.md)沿同一 ID 复验前插、返回焦点、保存、重试、撤权。档案下校样目录写入并从另一端读回，覆盖早期弹层遮挡失败。 |
| [07 账本](evidences/07-ledger.md)、[08 邮件](evidences/08-mail.md)、[11 自动化](evidences/11-automations.md) | 复核所属账本、筛选关闭、回环收信、草稿、计划预览与创建。未向外部真实收件人发送邮件。 |
| [09 终端](evidences/09-terminal.md)、[10 SSH](evidences/10-remote.md)、[14 版本](evidences/14-versioning.md) | [组合 03](../process_2026-12-13-program-system-alignment/evidences/03-sessions.md)复核真实 Pi、Core、双仓、三分栏、原 PID 和返回文件。另以隔离 SSH 与 Git Bash 核对关闭取消、输入及断开。 |
| [12 扩展](evidences/12-capabilities.md)、[13 保险箱](evidences/13-safe.md)、[16 Web 与触屏](evidences/16-web.md) | 按授权范围核对能力、锁定、导航和跨端恢复。H5 为 Chromium 触摸仿真。未验证实体手机、原生 IBus、系统凭据写入和跨机实网。 |

Windows 走查按最后一次实测核齐 45 项，37 项原构建、8 项测试凭据。Windows 系统凭据服务写入失败，相关结果不外推。动效独立记录在 [V01](../process_2026-12-13-seven-integrated-verification/evidences/01-web.md) 和 [V02](../process_2026-12-13-seven-integrated-verification/evidences/02-traces.md)。原件在 `temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/17-integration/` 及组合 04 对应目录。
