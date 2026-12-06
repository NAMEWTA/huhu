# 四项补丁交付接续记录

2026-12-05 验收记录，Linux 主机 `wta-ubuntu`。32 张票中有 5 张整票交付。独立 Web 装配提交为 `85858721c50a2b1012e889fc9c6f1ebb9d4bf796`，最近的业务实现是只读扩展修复 `2ae885964ca471c9bfd26f85874f27277209a4d7`，均在本机 `main`。23:41 核对远端 `origin/main` 为 `1a02b18e6fd98f59c9db23369a3e3cb8bea6487c`，四个 Issue 均为 OPEN，评论数均为零。四个成员均在实施中。最新正式版本为 v0.0.3，本批次已有局部验收使用的 Linux AppImage。正式候选、发布与归档提交、正式制品仍待四项 Change 达到发布条件。[批次及共享文件归属](program.md) · [全 GPT 团队](../../context/team/huhu-development-gpt.md) · [当前正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.3)

2026-12-06 已恢复实施。用户确认全部原型及产品基线。#25 05 原型与 01 实际十一项默认清单（`3db84558`）完成，累计 7/32 张整票。#25 02 正接 Engine 启动，#24 02 正接 SQLite，#27 03 正接任务分类与关系图。

截至提交 `19056564`，10/32 张已完成分票验收。新增 #25 02（`791d7298`）、#27 03（`97b80355`）和 04（`0405a3bc`）。五条 Linux Electron 分类/徽标/创建旅程通过。#24 02 SQLite 子项交接于 `31e56c9b`，外部动作登记待生产装配。#21 05 和 06 已分别验证本机控制与凭据初始化。#25 03、#24 03 与 #21 03/07 正在推进，32 票整合与正式发布尚待完成。 [当前批次记录](program.md#用户确认记录)

截至 `5b21bc33`，12/32 张票已完成分项验收。新增 #25 03 和 04。#24 已接管 Engine 启动、Dispatcher 和外部扩展接口；#21 的正式启动等待 #24 交接。Linux Chromium 已从真实网卡打开新登录和 Host 设置，在两个浏览器之间验证会话计数、撤销与退出。四项 Change 继续实施，尚未发布。 [插件管理](../2026-12-05-issue-25-plugin-default-enabled/evidences/03-management-projection-and-dependencies.md) · [外部安装](../2026-12-05-issue-25-plugin-default-enabled/evidences/04-external-install-and-trust.md) · [访问界面](../2026-12-05-issue-21-web-h5-unified-host/evidences/04-public-host-routing.md)

| Change | 已核对的交付 | 继续实施所需的输入 |
| --- | --- | --- |
| #21 Web/H5 统一 Host | 01、02 整票完成。独立 Web 在源码版与 Linux AppImage 中均通过真实工作台验收。03–09 已有分项提交。普通 LAN 新增验证中文笔记附图、刷新阅读、任务改名与保险箱锁定/解锁。 | P1 确认后接 03/04 的登录、草稿与设置。P2 确认后接 08/09 的文件与手机 UI。D02、D05、D07 分别决定会话参数、根密钥初始化、OAuth 部署范围。生产 Host 等 #25、#24 的启动交接。[已验证入口](../2026-12-05-issue-21-web-h5-unified-host/evidences/) |
| #24 Automations | 01 整票完成。02 的动作登记、03 的时隙计算和 04 的 Tasks 扫描意图重登回执已验证。 | D10 决定计划与发生账本存储。D03 决定 SSH 监控及专注倒计时归属。02–07 需接入真实启动与消费方，08 的来源视图待原型确认，09 待综合回归。[分项证据](../2026-12-05-issue-24-automations-refactor/evidences/) |
| #25 插件默认启停 | 01 已交 P01/P02，02 已交 Vault 偏好存取、隔离夹具与硬依赖守卫。03 已修正首屏和重连期间短暂显示已停用插件的问题。04 已交付外部包预览及只读 Vault 的安装发现、零启动与拒写。05 交付固定指纹候选。 | K2 确认后，把 11 项实际声明及 P03 纳入 01，然后交给 02 的真实启动协调，再交 03/04。05 的用户确认才能解锁 06 的插件中心。07 保全共享 E2E 的首屏与零投递断言。[分项证据](../2026-12-05-issue-25-plugin-default-enabled/evidences/) |
| #27 任务分类与详情 | 01、02 整票完成。子树范围、未完成计数、跨分类图投影、新树存储和自动配色已交付。03 的批操作已限定为范围内实际勾选项。 | 固定原型解锁 03/04 的树、图、卡片及创建。D4 与 #24 08 的提醒视图决定 05 的详情、保存、取消及离开。06 等 #21 09 窄屏返回接好。[分项证据](../2026-12-05-issue-27-task-tree-and-detail/evidences/) |

## 已确认的设计与需求

四份原型都可离线打开。#21 的 P1 和 P2 共用目录指纹，须分别记录确认。23:44 用项目指纹工具复核四份资源，全部与走查记录匹配。2026-12-06 用户已确认四份原型，其中 #21 的 P1 和 P2 分别登记。表内为 SHA-256 前 12 位，各自走查文件载有完整值。[原型导航](prototypes.html) · [冻结原型 ZIP](recovery/huhu-previews-f250c3e65322.zip)

| 原型 | 指纹 | 已确认的界面 |
| --- | --- | --- |
| #21 | `9ea7d6ddbf62` | P1 访问、草稿、Host/Key 设置。P2 手机主从返回、终端操作与文件去向。[打开](../2026-12-05-issue-21-web-h5-unified-host/prototype/index.html) · [走查](../2026-12-05-issue-21-web-h5-unified-host/prototype-review.md) |
| #24 | `2bcb489c7590` | 自动化中心、锁定字段、发生历史、Tasks/Mail 来源。[打开](../2026-12-05-issue-24-automations-refactor/prototype/index.html) · [走查](../2026-12-05-issue-24-automations-refactor/prototype-review.md) |
| #25 | `9f6ebd0ae2d2` | 插件中心的启停、运行原因、恢复默认及安装信任。[打开](../2026-12-05-issue-25-plugin-default-enabled/prototype/index.html) · [走查](../2026-12-05-issue-25-plugin-default-enabled/prototype-review.md) |
| #27 | `811a1dc4561e` | 分类 A 的聚合、行和分类消歧、T2 的编辑与离开。[打开](../2026-12-05-issue-27-task-tree-and-detail/prototype/index.html) · [走查](../2026-12-05-issue-27-task-tree-and-detail/prototype-review.md) |

用户已确认以下产品规则，结果已写入各 Change 的 `decisions.md`。直接替换旧格式已由项目指令确定。#25 K1 与 #24 D13 只涉及如何向用户说明重新配置或重建。[待确认项与改选影响范围](program.md#实施前待用户确认开关汇总)

- **#25 K2**　Tasks、Notes、Automations 默认开，其余八个内置项含 MCP 默认关。
- **#24 D03 / D10**　每个 SSH 监控面板一条内置计划，专注倒计时归用户计划。计划使用当前 Vault 下的单一本地 SQLite 库，备份包和 Git 排除数据库及伴随文件。
- **#21 D02 / D05 / D07**　Web 会话绝对有效期 24 小时，每 Key 最多 16 个，全实例 256 个。同一来源 5 分钟最多 10 次失败，全局每分钟 120 次。通过显式命令初始化模式 0600 的根密钥，缺失时阻止服务启动。Web 新增 Mail OAuth 账户要求 HTTPS 与部署方提供的客户端。
- **#27 D4**　详情面板内保存、取消。带修改离开时可保存、放弃或继续编辑。

## 接线顺序与已复现的启动失败

1. 用户确认 K2 后，先完成 #25 01 的实际清单与断言，交给 #25 02。只读发现与拒写在 `2ae88596` 对插件管理注册及外部发现各改一处，启动文件仍属 #25。#25 的 02→03→04 完成后登记 `boot.ts` 第一个交接 SHA，再让 #24 接，最后由 #21 接公开 Host。#21 01 的主体提交 `82cea674`、#27 02 的引擎交接提交 `f456ee71` 均已被核对。#25 03 已按 #21 02 原票交接 `0cd957c9` 的首屏过滤供工作台迁移，#25 后续在新包接入最终 `runtimeState` 和按需插件 `awaiting-activation`。[共享文件明细](program.md#跨-change-共享契约与文件唯一写者)
2. 共享 Tasks 详情沿 #24 08 → #27 05 → #21 09 交接。每次保留同一个 T2、planId、提醒与草稿，并核对提交和实际运行结果。[组合旅程](program.md#顺序与跨-change-写入归属)
3. Linux 在普通 `umask 0002` 下，Engine 创建的运行目录是 0775。公开 Host 的所有者权限检查随后返回 `settings-unavailable`。在上述启动文件交接处为新建目录指定 0700，用同一真实 Engine 入口复验，并保留对已有不安全目录的拒绝。真实 Mail 装配还须向 `mail.apply` 提供当前公开代次的会话查询。[Engine 目录创建](../../../../apps/engine/src/boot.ts) · [失败日志](../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-real-boot-runtime-mode.log) · [Mail 接线回执](../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report10.md)

## Linux 证据与发布条件

Linux Electron 已通过分类配色/移动和 PDF/离线 emoji 的定向场景。真实 LAN 与 TLS 反代已验证公开登录、Notes 沙箱、9 MiB 邮件附件与会话额度回收，Linux Chromium 经真实 PTY 验证了终端归属。40 MiB 浏览器原生下载与约 33 MiB 实际 SFTP 流已分别核对 SHA-256。这些分项在各自记录的实现提交运行。部分浏览器控件及 Host 装配由夹具提供。[桌面构建与资源](../2026-12-05-issue-21-web-h5-unified-host/evidences/02-standalone-web-assembly.md) · [公开 Host 与终端](../2026-12-05-issue-21-web-h5-unified-host/evidences/04-public-host-routing.md) · [预览与传输](../2026-12-05-issue-21-web-h5-unified-host/evidences/08-browser-file-transfer-and-preview.md)

最终候选的全量单测、逐包类型检查、全量 E2E、七条组合旅程、原型视觉对照、无图形栈的发行版 `huhu serve` 与 Linux 打包验收均待执行。Android Chrome、iPhone Safari 真机未验证。#21 F01 与 10 的整体验收要求真机有记录，若正式版要保留此缺项，需用户明确发布口径。[F01](../2026-12-05-issue-21-web-h5-unified-host/spec.md#f01)正式候选应由 Lead 串行验收、绑定 SHA，再核对远端最新正式版与未占用标签。v0.0.3 的下一补丁为 v0.0.4。推送代码及正式标签后按手册核验 CI、三个桌面架构、Linux amd64 服务/Web 与附件 SHA-256。公开 Release 后归档四个 Change、推送归档提交，再逐个关闭 Issue。[发布手册](../../deploy/github/runbook.md) · [#21](https://github.com/NAMEWTA/huhu/issues/21) · [#24](https://github.com/NAMEWTA/huhu/issues/24) · [#25](https://github.com/NAMEWTA/huhu/issues/25) · [#27](https://github.com/NAMEWTA/huhu/issues/27)

前一轮修复共有 122 个不同的定向用例通过。真实 Chromium 在普通 HTTP 上成功持久化账本规则及 SSH 高亮。Electron 与浏览器均保持已停用插件隐藏，浏览器另验了真实事件流断线、重连和后台刷新。四个受影响包逐包类型检查通过。该轮 Web 的公开监听由夹具接到临时 Vault 的真实 Engine；Linux 桌面从构建出的 Electron 入口启动。[固定收支与 SSH](../2026-12-05-issue-21-web-h5-unified-host/evidences/07-http-lan-browser-capabilities.md) · [工作台首屏前后对比](../2026-12-05-issue-25-plugin-default-enabled/evidences/03-management-projection-and-dependencies.md)

独立 Web 包在 `85858721` 完成。Linux x64 开发验收包版本为 `0.0.3`，SHA-256 为 `3648eba269b6fa78ecaaa8d3ca876196303ed50826062878e8e937d07fd8b479`。源码版和包内版实际验证同一 Vault 的外观、模块顺序、编辑、离线 emoji 和中文 PDF。安装的 507 个 Web 文件与独立构建逐字节一致。另验了缺入口、中途撤销、Vault 切换和桌面附件。普通 HTTP 下附图现可在编辑和重开阅读时显示。只读 Vault 正确列出已装扩展，拒绝启停和修改，Host 启动数为零；该修复提交上三个定向文件共 133 项通过。[装配与包内验收](../2026-12-05-issue-21-web-h5-unified-host/evidences/02-standalone-web-assembly.md) · [LAN 附图](../2026-12-05-issue-21-web-h5-unified-host/evidences/07-http-lan-browser-capabilities.md) · [外部包预览及只读发现](../2026-12-05-issue-25-plugin-default-enabled/evidences/04-external-install-and-trust.md)

## 资源与恢复

12 月 5 日 23:05（台北）复核，本批前后三名及两名临时 worker 均已回收。唯一额外验收 worktree 在核对干净后已移除，剩一个主检出，Herdr Core 仅 Lead 活跃。本批测试、浏览器、Electron、临时 Core 与开发服务均已退出。已清理本轮两份 Web 构建和一份 Electron 构建，保留日志、脚本与截图。磁盘可用 116.1 GiB，inode 使用 15.2%，可用内存 25.9 GiB。复跑前按根指令重新核对资源。大型原件在本机忽略目录，跨机接续须另带所需日志与复现脚本。回执、实现 SHA 和主要结果随 Git 保存。[首轮回收](../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/resource-cleanup.log) · [本轮回收](../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/resource-cleanup-uuid-pending.log) · [本地原件](../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/) · [派发与回执](../../../system/herdr-core/2026-12-05-four-issue-delivery/manifest.tsv)

23:47 复核，本轮两名 worker、独立验收检出、测试配置目录、Electron、浏览器和服务均已回收。整个批次先后使用的七名临时 worker 已退出，只剩本机主检出与 Lead。开发验收 AppImage、两份包内 JSON、构建身份及 SHA-256 保存在忽略目录。磁盘可用 116.60 GiB，inode 使用 15.1%，可用内存 25.83 GiB。[实际回收](../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/resource-cleanup-standalone-readonly.log) · [包内原件](../../../../temp/dev/2026-12-05-program-issues-21-24-25/artifacts/85858721/) · [远端与 Issue 核对](../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/checkpoint-web-readonly-github.json)

**建议使用的技能**　接续时以 `dev-huhu-mode` 和 `dev-program` 核对当前票据、指纹与授权，再用 `dev-build` 实施已解锁的票。前端实施先完成 `zh-modern-web-guidance`，Linux 整体验收用 `dev-verify`。核实公开 Release 与全部制品后再用 `dev-archive` 归档。
