# Issues #21、#24、#25、#27 批次编排计划

四项 Change 在同一个 Vault 工作台交付，分别覆盖 [#25 插件启停](../2026-12-05-issue-25-plugin-default-enabled/brief.md)、[#24 通用定时](../2026-12-05-issue-24-automations-refactor/brief.md)、[#21 Web/H5 统一 Host](../2026-12-05-issue-21-web-h5-unified-host/brief.md)、[#27 任务分类和详情](../2026-12-05-issue-27-task-tree-and-detail/brief.md)。本批次沿用原目录名，成员和依赖以下表为准。

四个成员共 32 张票。四套本地交互原型供用户逐项确认，#21 分 P1/P2 记录。原先三项的历史审查对应当时的 26 张票，新增范围见[审查记录](review.md)。

**本批次已获实施与发布授权。** Lead 按[全 GPT 团队](../../context/team/huhu-development-gpt.md)实施，在同一候选上完成 Linux 整体验收。远端交付到 `origin/main`。CI 产出 Windows x64、macOS arm64、Linux x64 桌面安装包及 Linux amd64 服务与 Web 制品。公开补丁版本并核实附件后，归档四个成员并关闭对应 Issue。

- 源码核验基线：`main@b391f0a6993dc616db1ba985c9532411cac8a6f2`（2026-12-05）
- 协调记录与跨 Change 契约：[Herdr Core 协作主题](../../../system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md)
- 本次 #27 与四项原型的派发、验收和回收见[本轮协调记录](../../../system/herdr-core/2026-12-05-issue-27-batch-prototypes/topic.md)。
- 项目约束与资源预算：[项目指令](../../../../AGENTS.md) · [环境记录](../../context/environment.md) · [混合团队分工](../../context/team/huhu-development.md) · [全 GPT 兜底分工](../../context/team/huhu-development-gpt.md)

## 用户确认记录

2026-12-06，用户在本批次 Lead 会话答复“原型全部确认设计到需求”，并确认其余涉及的产品规则。#21 的 P1 和 P2 分别登记；#24、#25、#27 的确认绑定此前提交的完整 SHA-256。Lead 复算四份目录，均与冻结指纹一致。用户同时确认 K1/K2、D03/D10/D13、D02/D05/D07 和 D4 所列基线。#25 05 原型整票完成。五个界面的产品确认已经齐备，各票继续沿直接代码依赖交接。Android Chrome、iPhone Safari 的实际运行结果仍为待验。[指纹实测](../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/confirmed-prototype-hashes.log) · [#21 P1 与 P2](../2026-12-05-issue-21-web-h5-unified-host/prototype-review.md#用户确认) · [#24](../2026-12-05-issue-24-automations-refactor/prototype-review.md#用户确认) · [#25](../2026-12-05-issue-25-plugin-default-enabled/prototype-review.md#用户确认) · [#27](../2026-12-05-issue-27-task-tree-and-detail/prototype-review.md#用户确认)

## 当前接续点

已交付的整票、待确认的原型与产品规则、Linux 启动失败及资源回收集中在[四项补丁交付接续记录](handoff.md)。

实施基线为 `1a02b18e6fd98f59c9db23369a3e3cb8bea6487c`。四个来源 Issue 的正文均与快照吻合，均为 OPEN、零评论。四份原型指纹和冻结 ZIP 已复算。已向用户合并征求 #21 P1、P2、#24、#25、#27 的确认及产品取舍。

- #21 01 已在 `82cea674dcd6610289c0244a36ea12d57cb128f9` 交付共享主体、Host/Key 契约和 15 项路由。67 项定向用例通过。#24 04 的主体前置已满足。[单票证据](../2026-12-05-issue-21-web-h5-unified-host/evidences/01-shared-principal-and-contracts.md)
- #27 01 已在 `d9a01b768d39900a8d3eec41c52163010830e805` 交付子树范围、直接相邻的图节点与根计数。44 项定向用例通过。02 已在 `f456ee71bc21b8bcca021e38ef51bfe02f85c272` 交付新树存储和色号，270 项定向用例与 Tasks 包类型检查通过。03 的界面仍待确认。#24 04 的 Tasks 引擎注册文件已交接。[范围](../2026-12-05-issue-27-task-tree-and-detail/evidences/01-subtree-scope.md) · [存储](../2026-12-05-issue-27-task-tree-and-detail/evidences/02-folder-color-allocation.md)
- #25 01 的 P01/P02 和共享诊断已在 `8edc33d4631e62c8af10a0fdc22a87e04ee283a6` 交付。02 的 Vault 偏好存取已在 `ac85bc5e284d37a20415d223bd7d267600ae8435` 交付。两个分项分别通过 33、15 项定向用例。十一项内置默认值、P03 及用实际矩阵启动仍待 K2。[清单](../2026-12-05-issue-25-plugin-default-enabled/evidences/01-manifest-default-contract.md) · [偏好](../2026-12-05-issue-25-plugin-default-enabled/evidences/02-preferences-and-startup-reconcile.md)
- #24 01 已在 `8bfa7eef0ac67682e8931f26eaa317787086f4cc` 交付动作/计划 DTO 和字段策略，用 #21 的八组实际主体查验计划归属。三个文件共 100 项通过，Automations 包类型检查通过。02 的作用域与动作登记已提交 `1be283079e0ccffa370c592e56f0314a7cde7d47`，56 项定向用例通过。D10 及 #25 的外部装配仍为计划存储和实际安装的前置。[登记及固定扩展](../2026-12-05-issue-24-automations-refactor/evidences/02-registry-builtin-plan-store.md) · [单票证据](../2026-12-05-issue-24-automations-refactor/evidences/01-contracts-policy-engine.md)
- #21 02 共享 Vite 配置与 #21 06 已有根密钥下的服务端凭据存取已分别提交。独立 Web 装配后续已按 02 的提前交接条款完成，服务端初始化方式等待 D05。[构建配置](../2026-12-05-issue-21-web-h5-unified-host/evidences/02-standalone-web-assembly.md) · [凭据](../2026-12-05-issue-21-web-h5-unified-host/evidences/06-server-credentials-and-linux-release.md)

- #21 03 的 WebSessions 已在 `bd7d0f965febdcf9f85c05a4cf3a4edf4f8c05ae` 提交。04 的共享 MCP 处理器和公开监听配置分别在 `5126fdeb`、`dc37cbee` 提交。真实格式 2 Key 在 `29a6a850`、公开协议在 `eaf08120` 交付，生产 boot 依次接 #25 和 #24。[会话](../2026-12-05-issue-21-web-h5-unified-host/evidences/03-access-keys-and-browser-sessions.md) · [公开监听](../2026-12-05-issue-21-web-h5-unified-host/evidences/04-public-host-routing.md)
- Linux Electron 实际通过 #27 的分类配色、移动和 #21 的 PDF、离线 emoji 四个用例。Linux Chromium 实际 LAN 的 ID 和离线资源回归在 `94f193fb` 验证通过。该次使用迁前入口。迁后的独立包验收见下方 23:44 记录，移动真机仍待验。相同 Linux 检出验证了实际 TLS 反代的就绪、深链及入口资源。
- #27 03 批操作只提交当前范围内显式选中的任务（`c023b617`）。#24 03 的纯时隙与预览（`8801d1a3`）已可交给事务领取。#21 09 的纯 URL（`39fb74cb`）已用于静态入口和浏览器现有读取点。各票后续接线见[批选](../2026-12-05-issue-27-task-tree-and-detail/evidences/03-tree-graph-and-selection.md)、[时钟](../2026-12-05-issue-24-automations-refactor/evidences/03-clock-journal-recovery.md)、[URL](../2026-12-05-issue-21-web-h5-unified-host/evidences/09-deep-links-and-h5.md)。

- #21 公开会话 HTTP（`20bef4a2`）完成真实网卡 Chromium 登录、TLS 反代与跨入口撤销。六个远程 CLI 入口（`7313daf2`）在隔离检出通过子进程回归及构建。[会话](../2026-12-05-issue-21-web-h5-unified-host/evidences/03-access-keys-and-browser-sessions.md) · [CLI](../2026-12-05-issue-21-web-h5-unified-host/evidences/05-headless-cli-and-control.md)
- #25 02 的硬依赖启动守卫（`d52828b6`）和 #24 04 的手动扫描稳定意图（`95836d9e`）均已从现有业务入口验证。实际插件矩阵仍待 K2，新计划存储及执行权仍待 D10 与上游交接。[插件启动](../2026-12-05-issue-25-plugin-default-enabled/evidences/02-preferences-and-startup-reconcile.md) · [任务扫描](../2026-12-05-issue-24-automations-refactor/evidences/04-tasks-chain.md)

- #21 04/08 的公开 WebSocket、SSH 和 Homecli 会话归属、流式 SFTP、浏览器邮件附件及 Notes 隔离预览已有 Linux 分项结果。公开 Host 在真实 Engine、umask 0002 的运行目录初始化仍有失败，留在原定共享启动文件交接处处理。[Host 和终端](../2026-12-05-issue-21-web-h5-unified-host/evidences/04-public-host-routing.md) · [传输及预览](../2026-12-05-issue-21-web-h5-unified-host/evidences/08-browser-file-transfer-and-preview.md)
- #21 07 的账本、SSH 八处 UUID 调用已在 `9ffd5104` 交付。Linux Chromium 在普通 LAN HTTP 创建、启用固定收支，保存 SSH 高亮，刷新后两者仍可读。#25 03 的首屏与重连等待已在 `0cd957c9` 交付，Electron 和 LAN 浏览器均验证已停用插件从首屏起就隐藏。两项共 122 个不同的定向用例通过。#25 03 的按需激活投影仍须等真实启动协调。[LAN 业务证据](../2026-12-05-issue-21-web-h5-unified-host/evidences/07-http-lan-browser-capabilities.md) · [插件首屏证据](../2026-12-05-issue-25-plugin-default-enabled/evidences/03-management-projection-and-dependencies.md)

12 月 5 日 23:21，Lead 依 #21 02 原票的提前迁移条款，把已验收的 `0cd957c9` 交给 #21 02 迁移工作台。#25 03 的实际状态字段切换仍由 #25 实施，唯一写入位置改为新装配包的 `PluginFilter`。两个宿主继续使用同一组件。生产 `boot.ts` 和 Tasks 详情仍沿既定次序交接，P1、P2 仍分别等待用户确认。[02 原票与提前迁移条件](../2026-12-05-issue-21-web-h5-unified-host/tasks/02-standalone-web-assembly.md#直接依赖) · [两端运行证据](../2026-12-05-issue-25-plugin-default-enabled/evidences/03-management-projection-and-dependencies.md) · [装配派发单](../../../system/herdr-core/2026-12-05-four-issue-delivery/t2d3/task01.md)

打开[批次原型导航](prototypes.html)，先走 [#27 任务分类原型](../2026-12-05-issue-27-task-tree-and-detail/prototype/index.html) 的父分类 A、T2 行与详情。下文的原型表可直接进入其余三个成员。可按具体页面和版本分别确认，确认结果回写各自的 `prototype-review.md`。

依赖图的六张起始票如下。#25 05 的候选已制作，待用户确认。产品票按所涉决策与用户授权分别启动。

1. **[#25 01 清单与默认契约](../2026-12-05-issue-25-plugin-default-enabled/tasks/01-manifest-default-contract.md)**（契约与 11 个内置清单声明）
2. **[#25 05 插件中心交互原型](../2026-12-05-issue-25-plugin-default-enabled/tasks/05-plugin-center-prototype.md)**（交付插件中心 `dev-prototype` 原型待用户确认）
3. **[#21 01 共享主体与契约](../2026-12-05-issue-21-web-h5-unified-host/tasks/01-shared-principal-and-contracts.md)**（先行合入共享 `stablePrincipal` 与配置/路由契约，供 `#24 04` 直接消费，避免二次修改同一函数）
4. **[#24 01 契约与字段策略](../2026-12-05-issue-24-automations-refactor/tasks/01-contracts-policy-engine.md)**（Automations 通用计划契约与纯策略引擎）
5. **[#27 01 分类范围](../2026-12-05-issue-27-task-tree-and-detail/tasks/01-subtree-scope.md)**（纯数据契约，可先覆盖 A 与根样例）
6. **[#27 02 分类稳定配色](../2026-12-05-issue-27-task-tree-and-detail/tasks/02-folder-color-allocation.md)**（与 01 可分开准备，先验证队列内的色号与树一次写入）

实际开工前由 Lead 复核本机资源门槛与上游固定提交核验项（见下文）。

截至 23:44，本批完成 5/32 张整票。#21 02 的独立 Web 装配已在 `85858721` 通过干净构建、两端共用工作台及两个 Linux AppImage 包内回归。#21 07 的普通 LAN 附图在编辑和阅读重开均可解码。#25 04 的外部清单预览在 `ed715901`、只读 Vault 的原件发现与管理写保护在 `2ae88596` 完成分项验收。第一位启动文件写者仍为 #25。四份原型的固定指纹和推荐产品规则仍等待用户确认。[独立 Web 整票证据](../2026-12-05-issue-21-web-h5-unified-host/evidences/02-standalone-web-assembly.md) · [附图与 LAN](../2026-12-05-issue-21-web-h5-unified-host/evidences/07-http-lan-browser-capabilities.md) · [只读扩展](../2026-12-05-issue-25-plugin-default-enabled/evidences/04-external-install-and-trust.md)

## 成员

| 成员 Change | 票数 | 权威记录 | 核心交付结果 | 验收规模 |
| --- | --- | --- | --- | --- |
| **#25 插件默认启停** | 7（01–07） | [简报](../2026-12-05-issue-25-plugin-default-enabled/brief.md) · [调研](../2026-12-05-issue-25-plugin-default-enabled/research.md) · [复用](../2026-12-05-issue-25-plugin-default-enabled/reuse.md) · [决策](../2026-12-05-issue-25-plugin-default-enabled/decisions.md) · [设计](../2026-12-05-issue-25-plugin-default-enabled/design.md) · [规格](../2026-12-05-issue-25-plugin-default-enabled/spec.md) · [计划](../2026-12-05-issue-25-plugin-default-enabled/plan.md) | 11 个内置插件（含内核 `mcp`）与外部扩展统一按 `userOverride ?? manifest.defaultEnabled ?? false` 决策；原子/只读偏好存储；硬依赖不绕过开关；外部安装可保持关闭；桌面/Web 首屏不闪现、关闭彻底止损。 | P01–P42（42 项） |
| **#24 Automations 重构** | 9（01–09） | [简报](../2026-12-05-issue-24-automations-refactor/brief.md) · [调研](../2026-12-05-issue-24-automations-refactor/research.md) · [复用](../2026-12-05-issue-24-automations-refactor/reuse.md) · [决策](../2026-12-05-issue-24-automations-refactor/decisions.md) · [设计](../2026-12-05-issue-24-automations-refactor/design.md) · [规格](../2026-12-05-issue-24-automations-refactor/spec.md) · [计划](../2026-12-05-issue-24-automations-refactor/plan.md) | 统一作用域动作注册表、`builtin` / `user` 两类计划、服务端字段级锁定、单一 SQLite 计划与发生/效果库、三断点恢复；跑通 To Do 提醒、Tasks→homecli 模板派遣、Mail 指定版本草稿定时发信与全量 24 项消费者；清除 L1–L11 旧兼容读取器并补强调度 lint。 | A1–A8 + C01–C24 + L1–L11 |
| **#21 Web/H5 统一 Host** | 10（01–10） | [简报](../2026-12-05-issue-21-web-h5-unified-host/brief.md) · [调研](../2026-12-05-issue-21-web-h5-unified-host/research.md) · [复用](../2026-12-05-issue-21-web-h5-unified-host/reuse.md) · [决策](../2026-12-05-issue-21-web-h5-unified-host/decisions.md) · [设计](../2026-12-05-issue-21-web-h5-unified-host/design.md) · [规格](../2026-12-05-issue-21-web-h5-unified-host/spec.md) · [计划](../2026-12-05-issue-21-web-h5-unified-host/plan.md) | 抽出 `packages/workbench-app` 与独立 `apps/web`；`GatewayTokens` 增必填 `purpose: web\|tool` 与 `#key=` 会话；同端口承载 Web/API/WS/附件/`/mcp`；Linux 无桌面 `huhu serve` 与 `ServerCredentialProtection`；全仓 HTTP 非安全上下文修复、流式大文件下载、隔离 HTML 预览、15 模块深链与手机 H5。 | A01–F07（43 项） |
| **#27 任务分类与详情** | 6（01–06） | [简报](../2026-12-05-issue-27-task-tree-and-detail/brief.md) · [调研](../2026-12-05-issue-27-task-tree-and-detail/research.md) · [复用](../2026-12-05-issue-27-task-tree-and-detail/reuse.md) · [决策](../2026-12-05-issue-27-task-tree-and-detail/decisions.md) · [设计](../2026-12-05-issue-27-task-tree-and-detail/design.md) · [规格](../2026-12-05-issue-27-task-tree-and-detail/spec.md) · [计划](../2026-12-05-issue-27-task-tree-and-detail/plan.md) | 父分类聚合全部后代，列表、图与批选共用范围；卡片展示直属分类与普通标签，分类自动配色，宽窄屏详情直接编辑并保护草稿。 | T01–T13（13 项） |

## 实施前待用户确认开关汇总

以下条目均已按项目规则与架构权衡给出推荐基线并写入各 Change 的规格与票据；若用户改选，仅影响所列票据与验收条目，无需推翻整体设计：

| 归属与编号 | 决策主题 | 推荐默认基线 | 改选影响范围 |
| --- | --- | --- | --- |
| **#25 K1 / D01** & **#24 D13**（固定无兼容，仅确认说明） | 仓库已有 `v0.0.1–v0.0.3` 标签下的无兼容切换与用户重建说明 | 按 `AGENTS.md`「未发布阶段：不做任何兼容」**固定执行直接替换**（不写旧偏好迁移器、旧计划迁移器或旧 Key 兼容读取，绝不删除业务文件/外部扩展包），不在本批次预留兼容分支。本项仅请用户确认升级重新配置/重建说明的覆盖对象与措辞。 | 若未来用户明确变更项目级 `AGENTS.md` 政策，须另行授权并独立立项处理。 |
| **#25 K2 / D02** | 11 个内置插件 `defaultEnabled` 矩阵 | `tasks`、`notes`、`automations` 为 `true`；其余 8 个（`homecli`、`inbox`、`ledger`、`mail`、`safe`、`ssh`、`versioning`、`mcp`）显式写 `false`。 | 改选更新 `#25 01` 清单/契约测试与 `#25 07` 夹具；若调整 `automations` 或 `mcp`，须同步核对 `#24` 全新 Vault 演示、`#21` CLI/MCP 实测及批次组合旅程前置。 |
| **#24 D03** | SSH 监控面板内置实例粒度与工作台专注倒计时归类 | SSH 监控推荐每监控面板一条内置实例（由计划驱动，UI 租约仅 `wake`）；专注倒计时推荐继续公开为用户创建计划。 | 改选仅影响 `#24 06`、对应 UI 及 `AW4/AU16` 回归。 |
| **#24 D10** | 计划权威存储位置（本地 SQLite vs Vault 实体） | 单一 `<vault.root>/.huhu/automations/automations.sqlite`（DELETE 日志，干净关库后只读直开原文件，数据包排除库及伴随文件。用户计划存于本机）。 | 若要求计划随 Git 同步，改为 Vault 实体 + SQLite 可重建索引，影响 `#24 02/03`。 |
| **#21 D02** | Web 会话有效期与限流默认阈值 | 24 小时绝对有效期、每 Key 至多 16 会话、全实例 256 会话、同一来源地址 5 分钟 10 次与全局每分钟 120 次失败限流。 | 低影响参数调整，只改 `#21 03` 常量与对应单测。 |
| **#21 D05** | Linux Headless 凭据根密钥初始化方式 | 显式 `huhu host init-credentials --state-dir <dir>`（`0600`），缺失时 `huhu serve` fail-closed 退出。 | 若改为“首次 `serve` 无已包裹条目时自动创建”，仅改 `#21 06` 启动分支与部署文档。 |
| **#21 D07** | Web 端 Mail OAuth 回调适用条件 | 仅在 HTTPS `publicOrigin` + 部署方自备 Web OAuth 客户端时可用；HTTP LAN 下提示在桌面添加 OAuth 账户（IMAP 密码账户不受限）。 | 退路为本期 Web 不支持新建 OAuth 账户（仅保留桌面已添账户的 Web 收发），仅改 `#21 08`。 |
| **#27 D4** | 任务详情的保存与离开 | 采用 Issue 建议的面板内保存和取消。带修改切任务、关闭或窄屏返回时提供保存、放弃、继续编辑。 | 体验以 [#27 原型](../2026-12-05-issue-27-task-tree-and-detail/prototype/index.html) 待确认，影响 #27 05 和 #21 09 的 Tasks 返回接入。 |

## UI 原型前置门禁（`dev-prototype`）

依据 `dev-prototype` 与 `dev-huhu-mode`，以下新可见布局与交互**须在对应 UI 实施票开工前交付可交互 HTML 原型并取得用户对固定指纹版本的确认**；所有前端实施前均须先执行 `zh-modern-web-guidance` 的 `search` / `retrieve`，并沿用 Issue #22 T3 设计系统（`SlideDrawer`、`<820px` 断点、`data-control-toolbar`、`appearance.density`、`DataTable`、CSS `@layer` 顺序）：

| 成员 | 原型范围 | 待用户确认的本地候选 | 依赖确认的 UI 实施票 | 可先准备的契约与引擎 |
| --- | --- | --- | --- | --- |
| **#25** | 插件中心意图、实际运行原因、恢复默认、双向依赖、安装与信任 | [打开原型](../2026-12-05-issue-25-plugin-default-enabled/prototype/index.html) · [版本与走查](../2026-12-05-issue-25-plugin-default-enabled/prototype-review.md) | `#25 06` | `#25 01–04` |
| **#24** | 自动化中心、动态参数、锁定字段、发生历史、Tasks/Mail 来源 | [打开原型](../2026-12-05-issue-24-automations-refactor/prototype/index.html) · [版本与走查](../2026-12-05-issue-24-automations-refactor/prototype-review.md) | `#24 08` | `#24 01–07` |
| **#21** | P1 访问、草稿恢复、Host 与 Key 设置；P2 窄屏主从、终端控制、文件去向、OAuth 反馈 | [打开原型](../2026-12-05-issue-21-web-h5-unified-host/prototype/index.html) · [版本与走查](../2026-12-05-issue-21-web-h5-unified-host/prototype-review.md) | P1 对应 `#21 03/04` 的 UI；P2 对应 `#21 08/09` 的 UI | `#21 01/02/05/06/07` 及 03/04/08 的后端 |
| **#27** | 分类树、图与批选、标签及自动配色、创建、直接编辑与离开保护 | [打开原型](../2026-12-05-issue-27-task-tree-and-detail/prototype/index.html) · [版本与走查](../2026-12-05-issue-27-task-tree-and-detail/prototype-review.md) | 树和卡片对应 `#27 03/04`，详情对应 `#27 05` | `#27 01/02` 的读写契约 |

## 原型版本与恢复

四个入口均支持离线直接打开。[原型导航](prototypes.html) 汇总场景。下载[冻结原型包](recovery/huhu-previews-f250c3e65322.zip)后完整解压，打开根目录的 `index.html`。ZIP SHA-256 为 `f250c3e6532206ace206db428512b8caf33d31671903b258960ee56760d59891`。将各成员目录中的 `prototype/` 与对应确认记录的目录指纹核对即可恢复本次候选。

开工时 Linux CI 在证据结构检查中拒绝原先保存于 `prototype-versions/` 的两份 ZIP。两个冻结包已移入该检查认可的 `recovery/`，其 SHA-256 仍分别为 `0f8919ef55414345c72c620cec84d83fe57a74b873dc28f27c0418473dcd18be` 与上述 `f250c3e65322…`。本机重跑同一检查通过，四个成员的原型入口和内容指纹均保持原值。[基线 Linux CI](https://github.com/NAMEWTA/huhu/actions/runs/47517643986/job/145666646825)

## 顺序与跨 Change 写入归属

共享启动接线沿 `#25 → #24 → #21` 交接；任务界面沿 `#24 08 → #27 05 → #21 09` 交接。从各票直接依赖复算为 32 个节点、59 条边，其中 16 条跨 Change，唯一终点为 #21 10。各箭头指向消费某个实际产物的票，同票未接触该产物的部分可先准备。#25 05 的用户确认与安装接口在 #25 06 汇合。

```mermaid
flowchart LR
  subgraph G25["#25 插件启停"]
    T25_01["01 清单与默认"]
    T25_02["02 偏好与启动"]
    T25_03["03 管理投影"]
    T25_04["04 安装与信任"]
    T25_05["05 插件中心原型确认"]
    T25_06["06 插件中心界面"]
    T25_07["07 夹具与 E2E"]
    T25_01 --> T25_02
    T25_02 --> T25_03
    T25_02 --> T25_04
    T25_03 --> T25_04
    T25_03 --> T25_06
    T25_04 --> T25_06
    T25_05 --> T25_06
    T25_02 --> T25_07
    T25_03 --> T25_07
    T25_04 --> T25_07
    T25_06 --> T25_07
  end
  subgraph G24["#24 通用定时"]
    T24_01["01 契约与策略"]
    T24_02["02 注册与计划存储"]
    T24_03["03 时钟与恢复"]
    T24_04["04 Tasks"]
    T24_05["05 Mail"]
    T24_06["06 其余消费者"]
    T24_07["07 旧入口清理"]
    T24_08["08 工作台界面"]
    T24_09["09 注册与综合回归"]
    T24_01 --> T24_02
    T24_02 --> T24_03
    T24_03 --> T24_04
    T24_04 --> T24_05
    T24_04 --> T24_06
    T24_04 --> T24_07
    T24_05 --> T24_07
    T24_06 --> T24_07
    T24_04 --> T24_08
    T24_05 --> T24_08
    T24_07 --> T24_09
    T24_08 --> T24_09
  end
  subgraph G21["#21 Web / H5"]
    T21_01["01 共享主体"]
    T21_02["02 Web 装配"]
    T21_03["03 Key 与会话"]
    T21_04["04 公开 Host"]
    T21_05["05 CLI 与控制"]
    T21_06["06 Linux 发行"]
    T21_07["07 LAN 浏览器能力"]
    T21_08["08 文件与预览"]
    T21_09["09 深链与 H5"]
    T21_10["10 整合验收"]
    T21_01 --> T21_03
    T21_02 --> T21_03
    T21_03 --> T21_04
    T21_04 --> T21_05
    T21_05 --> T21_06
    T21_04 --> T21_07
    T21_04 --> T21_08
    T21_07 --> T21_08
    T21_03 --> T21_09
    T21_04 --> T21_09
    T21_07 --> T21_09
    T21_06 --> T21_10
    T21_08 --> T21_10
    T21_09 --> T21_10
  end
  subgraph G27["#27 任务分类与详情"]
    T27_01["01 子树范围"]
    T27_02["02 分类色号"]
    T27_03["03 浏览与批选"]
    T27_04["04 卡片与创建"]
    T27_05["05 详情与草稿"]
    T27_06["06 成员验收"]
    T27_01 --> T27_03
    T27_02 --> T27_03
    T27_02 --> T27_04
    T27_03 --> T27_04
    T27_04 --> T27_05
    T27_05 --> T27_06
  end
  T27_02 --> T24_04
  T24_08 --> T27_05
  T27_05 --> T21_09
  T21_09 --> T27_06
  T27_06 --> T21_10
  T25_01 --> T24_02
  T25_04 --> T24_02
  T21_01 --> T24_04
  T25_03 --> T21_02
  T25_07 --> T24_09
  T25_07 --> T21_03
  T24_02 --> T21_03
  T25_04 --> T21_04
  T24_07 --> T21_04
  T24_02 --> T21_08
  T24_09 --> T21_10
```

正式取证在 #21 10 汇合。Lead 查验同一候选 SHA 已包含 #25 07 的回归、#24 08 的工作台与 #24 09 的测试包/综合 spec、#27 06 的桌面/窄屏 Tasks 交接，以及 #21 06、08、09 的服务、文件和 H5 产物。#24 09 移交已合入的代码、测试与本阶段已取得的结果。需要 #21 认证或公开 MCP 的组合实测由 Lead 在冻结后完成，结果绑定该 SHA。[#24 09](../2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md) · [#21 10](../2026-12-05-issue-21-web-h5-unified-host/tasks/10-integration-cleanup-and-acceptance.md) · [#27 06](../2026-12-05-issue-27-task-tree-and-detail/tasks/06-integrated-acceptance.md)

### 跨 Change 共享契约与文件唯一写者

| 共享文件或契约 | 提供方与唯一写者顺序 | 消费方解除条件与 Lead 核对 |
| --- | --- | --- |
| TaskFolderEditor.tsx、TasksNav.tsx 和 Tasks 的 engine/index.ts | #27 02 先完成颜色契约、调用点和分类能力描述符，提交 SHA。#27 03 接手前两文件的排序入口和树渲染，#24 04 接手注册文件的定时能力。 | Lead 记录并交付 #27 02 的 SHA。两票可独立准备纯逻辑，涉及这三个文件的接线以该 SHA 为起点。 |
| Tasks 详情、草稿、提醒投影与窄屏返回 | **#24 08 → #27 05 → #21 09**。#24 拥有提醒计划来源视图；#27 拥有 `TaskDetail`、`TasksModule` 的字段草稿、保存与离开处理；#21 接手壳级历史、深链和过期冻结。 | 交接逐次登记 SHA 与同一 T2/planId。#24 来源改期只更新同一计划并保留 Tasks 草稿。#21 03 向 09 提供冻结接口，09 在卸载前接收 #27 05 的差量、版本/editHash 与在途操作 ID。主动返回走离开选择，确认失效后零新写。#27 06 收 #21 09 后验证两端，#21 10 收 #27 06 后冻结。 |
| `packages/contracts` 共享主体 `stablePrincipal(caller, subject)` | **`#21 01` 优先合入**（无前置依赖）→ `#24 04` 直接消费 → `#21 03` 接入 Dispatcher/Web 会话。 | 批次固定以 `#21 01` 先行合入为默认执行顺序；若确需反转，由 Lead 显式移交同一函数位置，禁止两票并发改写。 |
| `apps/engine/src/boot.ts` 启动装配顺序 | 严格按 **`#25`（02→03→04，交接提交 SHA₁）→ `#24`（02/03→04→05/06→07，交接提交 SHA₂）→ `#21`（04→05→06）** 顺序交接。 | 最终 7 段启动顺序固定为：Vault/偏好 → 插件注册 → `#25` 内置插件期望激活 → `#24` 内置动作注册与 `ensureBuiltin` → 私有回环监听 → `#25` 外部扩展协调与 `#24` 获准外部动作注册 → `#21` 公开 Host 监听与 `McpRegistries` 登记。纯逻辑可并行准备，`boot.ts` 接线按 SHA₁/SHA₂ 顺序落位。 |
| 外部动作清单、注册与命令鉴权 | `plugin-manifest.ts` 中 #25 01 写默认字段，#24 02 接手动作字段。`external.ts` 由 #25 04 交给 #24 02。Dispatcher 依次由 #25 03、#24 02、#21 03 修改。 | #24 02 交付带作用域的内部命令准入和实时复查。#21 03 接手 Web 持久主体时保留该路径，公开调用不能取得调度许可。 |
| 插件停用原因词表与 Automations 可用性 | `#25 01/03` 定义并输出 8 个共享诊断代码 + 2 个展示代码（`awaiting-activation`、`cleanup-unconfirmed`）与先拒调用再 `dispose` 关停顺序 → `#24 02/04` 计划调度统一按 `blocked / plugin-disabled` 阻断并在详情透传 8 项诊断（`cleanup-unconfirmed` 仍拒并给通用不可用说明，`awaiting-activation` 省略未运行告警）→ `#21 04` 公开 `/mcp` 与 `/api/v1/capabilities` 只读同一事实源。 | 核对停用插件后三处（插件中心、Automations、公开 `/mcp` 与 HTTP API）状态一致，无第二套默认/授权表。 |
| `packages/vault/src/package/package.ts` 数据包排除契约 | `#24 02` 将 `.huhu/automations/automations.sqlite*`（含 `-wal`/`-shm`/`-journal`）加入 `localState` 排除名单 → `#21 08` 复用同一导出/导入排除契约。 | 在写事务持有真实回滚日志时导出，检查包清单、ZIP 与另一物理目录的恢复结果均不含本机库、伴随文件或原领取记录。 |
| `contributions.ts` 首屏过滤与 `WorkbenchApp` 迁移 | 基础 `packages/workbench/src/contributions.ts` 留在 `@huhu/workbench` 原包；`#25 03` 完成首屏隐藏与 `PluginFilter` 改动后，**`#21 02` 即可接手**（无需等 `#25 05–07`），仅将 `WorkbenchApp`、`PluginFilter` 与 `appearance.bindVault` 迁入 `packages/workbench-app` 并删除 `apps/desktop/src/web`。 | 若 `#21 02` 早于 `#25 06` 合入，后续 UI 票沿迁后位置使用同一过滤组件。 |
| `plugins/automations/src/engine/task-scan-occurrences.ts` 与 `task-scan-tools.ts` | `#24 04` 重构意图摘要并消费 `stablePrincipal`；`taskScanPrincipalCurrent` 回调签名保持不变，由 `#21 04` 在 `boot.ts` 改为查询 `McpRegistries`。 | 核对公开 `/mcp` 触发任务扫描被认作合法存活主体，关闭公开 Host 后该代 registry 立即注销而不影响私有任务通道。 |
| 共享 E2E：`web-share.spec.ts` 与 `automation-center.spec.ts` | `#25 07` 先分别向 `web-share.spec.ts` 合入 `P40`、向 `automation-center.spec.ts` 合入 `P36` → Lead 移交交接提交后，由 `#21 03` 独占改名 `web-share.spec.ts → web-host.spec.ts`（保全 P40），由 `#24 09` 改写 `automation-center.spec.ts`（保全 P36 零投递判据）。 | Lead 核对两处接手提交中 `#25 07` 原有断言零丢失。 |

### 上游固定提交核验前置（诚实证据边界）

| 上游仓库 | 固定提交 | 当前本地核验状态 | 实施前动作 |
| --- | --- | --- | --- |
| DeepSeek Harness | `841f76d3c51966375ebed9b25512ebce4ac02079` | **已在 `temp/sources/deepseek-harness` 核验**（#25 与 #21 共 9+ 个路径与符号） | 可直接参照复用台账实施 |
| Magpie | `a8371c0b93818a180e5e8888ca0ea8aab349f4b3` | GitHub commit API 与按该 SHA 读取的 7 个 blob 均已核验 | 实施引用已落盘的固定快照。[来源及符号](../2026-12-05-issue-21-web-h5-unified-host/reuse.md) |
| Orca / T3 Code / Cronicle / Kestra | `272f5641` / `6a00740f` / `58594f35` / `61fba498` | GitHub commit API、共 10 个文件的 Git blob ID 及引用行号均已核验 | 实施引用已落盘的固定快照。[文件与行号](../2026-12-05-issue-24-automations-refactor/reuse.md) |

## 资源与派发治理

进入实施阶段后，全批次共享主机 `wta-ubuntu` 同一资源池，由唯一 Lead 统一审批与记账：

- **硬上限**：最多 **4 个 Git worktree**（主检出 + 3 个额外检出）、最多 **7 个同时存活的 Agent CLI 会话**（1 Lead + 最多 6 个 worker，含其他 Huhu 会话）、同机一次仅允许 **1 项重负载/验证任务**（单测、E2E、逐包类型检查、构建、打包、批量安装、独立开发服务器共用同一名额；实操时沿用历史归档 [Issue #22 计划](../../archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/plan.md) 的 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 串行锁约定，按需在忽略的 `temp/dev/` 创建）。
- **启动门槛**：新开 worker/worktree/定向单测前 `MemAvailable`（及有限祖先 cgroup 余量）≥ 12 GiB；E2E、独立开发服务器、构建、打包、批量安装或全仓检查前 ≥ 20 GiB；每卷空闲 ≥ 40 GiB、磁盘 ≤ 85%、inode ≤ 90%。运行中可用内存 < 6 GiB、出现 OOM 告警或磁盘跌破门槛时立即停止本任务高负载并保全日志（详以 [AGENTS.md](../../../../AGENTS.md) 为准）。
- **测试分工**：实施者仅运行单个受影响 Vitest 文件（`pnpm exec vitest run <单文件>`），E2E 只写 spec 不跑；Lead 串行运行定向 E2E（1 worker）、视觉对照、Linux 服务包验证，并在最终整合候选回收空闲 worker 后集中串行跑一次全量套件（Vitest `maxWorkers` ≤ 3、逐包串行 `typecheck`、Playwright 1 worker）。
- **团队模型与额度兜底**：首选 `.agents/dev/context/team/huhu-development.md`；如本轮文档准备阶段已验证，Claude Pro 额度耗尽时按规则切换 `.agents/dev/context/team/huhu-development-gpt.md` 并通知用户、保全现场产物。每次验收后必须回收临时 worker 与额外 worktree。

## 整体验收（跨 Change 组合场景）

四个 Change 的业务验收在同一个候选 SHA 汇合。Lead 串行验证以下七条组合旅程，保留候选、用户操作和真实结果。运行原件放 `temp/dev/2026-12-05-program-issues-21-24-25/`。

1. **全新 Vault 零隐含开启 → 显式按需启用**：冷启动空白桌面与 Web 工作台，核对首屏无已关闭插件闪现，仅 K2 确认的默认插件运行，其余 8 项在插件中心可发现、未拉起后台回调/定时、CLI 与公开 `/mcp` 不暴露其可执行工具；全部可选插件关闭后插件中心仍可恢复开启。
2. **插件停用/恢复 × 通用定时 × 跨入口一致**：启用 `mail`、`homecli`、`mcp` 并建立 Tasks 内置扫描频率覆盖、To Do 提醒与 Mail 指定版本草稿定时发信；停用 `mail` 后，Automations 显示 `blocked / plugin-disabled` 且到点零投递，公开 `/mcp` 与 HTTP API 立即拒绝；重新启用 `mail` 后原内置同步与用户覆盖幂等恢复、无重复计划。
3. **同端口统一 Host × 稳定 Web 主体 × 定时任务对账**：在无图形栈 Linux amd64 启动 `huhu serve` 发行包、本机初始化凭据并创建 Web Key 与 Tool Key；浏览器经 `#key=` 登录并触发 Automations/Tasks 派遣后模拟断线/重启，同一 Web Key 重登经 `[vaultInstance, "web", webKeyId]` 核对原回执不重复派发；同一端口 `/mcp` 经 Tool Key 完成 `tools/list`、有权限调用与获授权任务扫描，停公开监听后该 registry 立即注销而不影响私有通道。
4. **真实 HTTP LAN × 非安全上下文 × 浏览器文件与预览**：桌面开启 LAN 后由另一设备及手机访问 `http://<LAN-IP>:<port>`（`isSecureContext=false`），完成登录、Notes 中文与附件、Ledger/SSH UUID v4、全部剪贴板降级提示、超过 32 MiB 的流式下载（内存不随文件大小线性暴涨）、隔离 HTML 预览与 15 模块深链刷新。
5. **真机 H5 × 视觉保真 × 规模基线**：在 Linux 实机以同状态/主题/密度/视口与各 Change 固定指纹确认原型做并排视觉核对；Android Chrome 与 iPhone Safari 实走 360–430px 竖横屏、中文输入、SSH/Homecli 终端控制条与切后台恢复；在同候选采集 Automations 1,000 计划 × 100,000 发生的首屏/筛选/翻页/恢复基线并验证无私有定时循环门禁。
6. **三平台交付与零旧码残留**：确认桌面 Windows x64 / macOS arm64 / Linux x64 安装包与 Linux amd64 server/web 产物通过 CI 并与部署/备份/恢复文档逐条对应；确认 11 处旧定时兼容读取器、旧临时邀请产品、旧 `apps/desktop/src/web` 入口及旧插件偏好字段已彻底清理；无法在当前环境运行的真机或跨平台项如实单列为“未验证”。
7. **任务子树、来源提醒与手机返回**　启用 Tasks/Automations，用 T1–T6 样例选 A，核对三条未完成、T3 已完成、T5 只作外部依赖。编辑 T2 正文后从任务来源快捷改期，核对计划修订递增、任务版本原样。进入中心及窄屏返回走离开选择。另使带未保存正文的 T2 确认会话过期，验证卸载前冻结、零新提交并核对原回执。核对取消、同 Key 恢复/异 Key 隔离、保存后重开、停用 Tasks 后重新启用与零重复投递。Linux 宽窄截图与用户确认原型对照。[#27 06](../2026-12-05-issue-27-task-tree-and-detail/tasks/06-integrated-acceptance.md)

## 可直接用于后续实施的 Goal 文本

待用户确认上述待决开关并授权实施后，可将下方文本作为 Goal 启动实施：

> 完成 `.agents/dev/changes/2026-12-05-program-issues-21-24-25/program.md` 中 #21、#24、#25、#27 四个 Change；按各票的直接依赖与用户确认的原型范围实施，完成七条组合验收，将 Linux 整合候选及三平台 CI 产物验证到 `main`。遵守项目资源上限、直接替换原则和测试职责。
