# 工作台 39 票核对表

以原票为验收依据。下列勾选数只统计该票文字，未将不同提交的证据合成同一候选的结果。已合入整合线与最终通过分开记录。见[Windows 复验](delivery-20261226.md)、[分支和双亲](delivery-branches-20261226.tsv)与[组合验收](../spec.md)。

| 票 | 原票勾选 | 本轮核对 |
| --- | --- | --- |
| [A01 采集冷启动、大库热操作与交互空闲性能基线（E1–E3）](../../2026-12-22-product-perfection-overhaul/tasks/01-perf-baselines-e1-e3.md) | 2/4 | 部分。81ed9dc1d 与 e300ddd1b 同一探针、三档桌面冷启动，新端 6/6。仅一轮，L3 恢复首次有效操作 14821.8 ms。旧端长文与 Worker 失败留档。 |
| [A02 桌面渲染器开启压缩与 Babel 编译精准过滤](../../2026-12-22-product-perfection-overhaul/tasks/02-desktop-minify-and-babel-scope.md) | 4/4 | 部分。cad96c923 双构建成功，实取分宿主登记。待最终同版。 |
| [A03 前置最小共享 UI 原语、清零过时 CSS 基线与迁出 git-history](../../2026-12-22-product-perfection-overhaul/tasks/03-shared-ui-primitives-and-css-baseline.md) | 3/3 | 部分。六个文件 21/21，生产 lint 及移除规则反证通过。待同版终验。 |
| [A04 邮件富文本双轨发信、大信占位按需拉取与 K06 未知发信回查](../../2026-12-22-product-perfection-overhaul/tasks/04-mail-richtext-oversized-and-outbox-recovery.md) | 4/4 | 定向通过。f02392ae8 两处分栏、K06 原版本回查与大信断网重试 4/4。UI09 两个 H5 窄宽、Web 和 Electron 4/4。已解除 mail.accounts.save 对系统凭据的依赖。 |
| [A05 保险箱改密双框校验、移除 legacyRing、安全对象 GC 与代次清敏](../../2026-12-22-product-perfection-overhaul/tasks/05-safe-master-pw-gc-and-legacy-removal.md) | 4/4 | 部分。两项真实首败均已修，工作台 16/16、个人 101/101、职责 3/3，dbb40d82c 真实 10/10。待最终同版。 |
| [A06 知识库三视图统一内联查找、纯文本视图补齐与编辑器稳定性修复](../../2026-12-22-product-perfection-overhaul/tasks/06-notes-inline-find-plaintext-and-editor-fixes.md) | 3/3 | 部分。1c8b83d02 首次预热的文档默认视图、1 MiB 与 5000 段 2/2，批注与附件 12/12。e300ddd1b 大库首建后原旅程 1/1。 |
| [A07 待办任务可视化冲突对比、保存分域与按宿主隔离离线草稿](../../2026-12-22-product-perfection-overhaul/tasks/07-tasks-visual-conflict-and-host-drafts.md) | 3/3 | 部分。真实草稿重开、断线与未决写入 5/5，关系图与撤权组合原时限复跑通过。待同版终验。 |
| [A08 账本跨页 5 秒单删撤销持有者与 Q8-A 派生读模型索引](../../2026-12-22-product-perfection-overhaul/tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md) | 3/3 | 部分。3 项换连接回查旧夹具失败，真实输入修复后删除 58/58，工作台跨连接 15/15。实际回执与撤销仍需最终同版。 |
| [A09 MCP 脱敏 stderr、按源网络策略、配置指纹重授与三页签精修](../../2026-12-22-product-perfection-overhaul/tasks/09-mcp-redacted-stderr-policy-and-reauth.md) | 3/3 | 定向通过。f02392ae8 桌面回环 OAuth、窄窗和大字号 2/2，工具目录、停用与恢复 5/5。分享和显式同步已核对，待同版。 |
| [A10 内核、Vault 与传输底座等价加固](../../2026-12-22-product-perfection-overhaul/tasks/10-engine-vault-and-transport-hardening.md) | 3/3 | 部分。3d0ffa249 首项本地读取重入关闭 12/12。899a727dc 增验空缓存首次和更新时提交前后进程退出，4/4。 |
| [A11 应用层内置插件统一登记契约、离线清单校验与 120 列格式基线](../../2026-12-22-product-perfection-overhaul/tasks/11-builtin-plugin-registry-and-format-baseline.md) | 4/4 | 部分。注册、清单和启动 108/108。10 插件 684 能力无漂移。待全量门禁。 |
| [A12 受限检索可见语料 BM25 等价索引、读模型与安全边界缓存](../../2026-12-22-product-perfection-overhaul/tasks/12-restricted-search-bm25-and-read-models.md) | 0/4 | 失败。3a6245322 五类存储矩阵相关 88/88，899a727dc 首建与更新进程退出 4/4。2000 事件最长间隔 943.69 ms、四档非空受限检索仍超限。保留磁盘故障注入边界。 |
| [A13 首连 WS 订阅先行去重、细粒度订阅与 4 槽安全保活 LRU](../../2026-12-22-product-perfection-overhaul/tasks/13-ws-subscribe-first-and-safe-keepalive.md) | 2/3 | 部分。62aff085f 真实四槽与双终端 15/15，到期计划两端通过。仍需同版六态，前次桌面内存超标。 |
| [A14 单构建图双薄入口、10 插件全量按需分包与 ASAR/CSP 核验](../../2026-12-22-product-perfection-overhaul/tasks/14-single-graph-dual-entry-and-lazy-chunks.md) | 0/4 | 失败。e300ddd1b 双构建与实际主进程模块的 ASAR 小包通过。fc5c6590f 首页 CSS 168365 字节，Web 笔记 CSS 476388、JS gzip 1474909。仍超预算。 |
| [A15 Design System v2 七级字阶、Q3-A 四主题材质色温与 Q3-Mono-A 等宽字体](../../2026-12-22-product-perfection-overhaul/tasks/15-design-system-v2-themes-and-typography.md) | 0/3 | 部分。0690ece67 三字号、SSH 回环、无代码登录与禁用控件实机 3/3。早前双窗与标签 46 份状态另记，待同版。 |
| [A16 CSS 零债务拆解、活重复/死类核实收敛与 1920px 外缘滚动修复](../../2026-12-22-product-perfection-overhaul/tasks/16-css-architecture-cleanup-and-outer-scroll.md) | 0/3 | 部分。三份清单对照分层后的正文、档案、检查器、知识页加载归属与两端首用 2/2。丢失共享样式后重开只发一次请求，b093ad7e6 同页和跨页重试通过。 |
| [A17 壳层 Q1-A/Q5-A/Q6-A/Q7-A、启动页 Q4-A、独立 Web 登录、无桥接恢复页与首页工作室](../../2026-12-22-product-perfection-overhaul/tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) | 0/4 | 部分。0690ece67 示例、双端导航、首页整板冲突恢复、Web 深链和主动重登 4/4。快捷菜单初次 1/5，1722d505b 原时限 5/5。待同版。 |
| [A18 命令面板 Q2-A、通知灵动岛手势修正与 12 类裁剪微动效及 Wave 3 视觉实机复核](../../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | 0/3 | 部分。0690ece67 两端命令定位、触控通知和动效 7/7，主题及相关单测 234/234。待同版。 |
| [A19 知识库、待办任务与自动化体验精修、性能治理及 11 个超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) | 0/3 | 部分。大文档、附件与批注 14/14，待办 7/7。自动化首轮 3 过 3 败 1 超时，复验 9 过 1 败 1 超时。保存完成后关闭、历史返回、筛选撤销及任务插件回挂现已定向通过。830360898 单测 49/49，回程实机 6/6。待同版性能与全量。 |
| [A20 HomeCLI 与 SSH 严格隔离精修、5,000 行虚拟 SFTP 及 10 个超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md) | 0/3 | 失败。SFTP 列偏好和窗口 26/26。独立桌面文件抽屉、回环传输、主机信任和密码、Exec、终端、SFTP 通过。复制库带密码且不带设备信任。5000 项首屏 55.9 ms 超出 50 ms，原驱动成功 5/5，p95 71.7 ms。 |
| [A21 邮件、账本、保险箱与插件中心体验精修、K06 开关收口与超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md) | 0/3 | 部分。邮件快捷键、可见 60 秒无轮询和外部插件重新信任通过。插件权限定位首败后在活动面板复验通过。保险箱锁定时模块调用及撤销已有回执。待同版跨页。 |
| [A22 版本与备份：K02 显式 Git 同步预览勾选、受控历史还原与文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | 0/3 | 部分。830360898 显式范围 2/2、版本包 2/2。完整备份、分享排除、缺键拒绝、冲突整组择取、手工提交隔离有回执。待普通同步确认改动后组合复验。 |
| [A23 全仓 TypeScript 覆盖收口、行数 Ratchet 门禁、合规校验整合与 CI 4 分片提速](../../2026-12-22-product-perfection-overhaul/tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | 0/3 | 部分。75934caa9 ASAR 与投影 19/19，e300ddd1b 行数复验通过。完整工作流和正式包待终验。 |
| [A24 公开文档与随包技能同步及单一验收工作树全量三平台整合验收](../../2026-12-22-product-perfection-overhaul/tasks/24-docs-skills-sync-and-final-acceptance.md) | 0/4 | 部分。已按 Windows 实机更新启动、导航、工作台和 MCP 四图。缺同版全套与组合验收、知识沉淀、主线推送、发行和分支回收。 |
| [B01 进入项目提交图并浏览拓扑](../../2026-12-22-git-graph-and-vault-files/tasks/01-graph-navigation.md) | 0/3 | 部分。9bec8ab27 两档深度在 Windows 桌面实跑，1001 条 11 页和万条 100 页。37 和 216 个位置均命中，最多挂载 24 行。待最终同版。 |
| [B02 从提交选文件和比较父版本](../../2026-12-22-git-graph-and-vault-files/tasks/02-commit-diff.md) | 0/3 | 部分。两档文件操作热测各 30/30，首段差异可命中。双父、改名及只读联验待同版。 |
| [B03 在图和右栏暂存并提交](../../2026-12-22-git-graph-and-vault-files/tasks/03-working-tree.md) | 0/3 | 部分。窄屏图谱返回提交、部分暂存、同路径重暂存、基线变化、丢弃取消和晚到保存实机通过。待同版。 |
| [B04 分清纯推送和受控同步](../../2026-12-22-git-graph-and-vault-files/tasks/04-push-and-sync.md) | 0/3 | 在验。8f4a691b2 纯推送通过。普通同步仍可直接提交的缺口已在 b41232fff 接入预览与一次确认。范围、分支、远端漂移单测 2/2，界面 14/14。首次类型及行数检查失败，需复验和同版组合。 |
| [B05 在原编辑器比较当前文件](../../2026-12-22-git-graph-and-vault-files/tasks/05-note-timeline.md) | 0/3 | 部分。桌面 Git 三模式及同任务正文与资源组合全部 4/4，通过比较后回原选区。 |
| [B06 在文件树访问根 .agents](../../2026-12-22-git-graph-and-vault-files/tasks/06-agents-tree.md) | 0/3 | 部分。eef63659a 树、预览、受控文本回读与组合 5/5。保留链接和未授权反例。待最终同版。 |
| [B07 在插件设置维护逐行忽略规则](../../2026-12-22-git-graph-and-vault-files/tasks/07-display-ignore.md) | 0/3 | 部分。af29cfd2e Windows 七步真实枚举通过。第五页故障保留 5200，重试与清空复核 10000。热保存与清空各 30/30，p95 682.8/895.2 ms。待同版终验。 |
| [B08 标签按需上浮并精简工具栏](../../2026-12-22-git-graph-and-vault-files/tasks/08-tree-tools.md) | 0/3 | 部分。按实机复核标签列表、完整标签视图和返回文件树的入口。bccecc338 已更新图文。待同版。 |
| [B09 复制整个选区并定位原件](../../2026-12-22-git-graph-and-vault-files/tasks/09-batch-paths.md) | 0/3 | 部分。bed9c957b 五项复制和父子批量复制、移走一项拒绝整批都过，待同候选。 |
| [B10 直接弹图并居中无预览操作](../../2026-12-22-git-graph-and-vault-files/tasks/10-attachment-viewer.md) | 0/3 | 部分。查看器 22/23，首败 TXT/JSON 在 bed9c957b 按原时限复测通过，待同候选。 |
| [B11 修复任务正文的假缺页](../../2026-12-22-git-graph-and-vault-files/tasks/11-task-links.md) | 0/3 | 部分。同任务正文和资源定向跳转、未存稿比较及回原选区通过。 |
| [B12 让贴边提醒浮层完整可用](../../2026-12-22-git-graph-and-vault-files/tasks/12-reminder-layout.md) | 0/3 | 部分。62aff085f 窄屏贴边编辑、19 点、午夜和 DST 在同一计划回读通过。待最终同版。 |
| [B13 一次拖动覆盖全天](../../2026-12-22-git-graph-and-vault-files/tasks/13-time-arc.md) | 0/5 | 部分。0690ece67 四个时段、夜间、精确输入、原时钟框及 DST 两端读回 2/2。另有六张原型对照，待同版。 |
| [B14 修正数据与存储四个分区](../../2026-12-22-git-graph-and-vault-files/tasks/14-storage-layout.md) | 0/3 | 部分。8f4a691b2 数据与存储四分区实际布局、索引重建取消重试、清除确认、包同名拒绝及重开通过。待同候选。 |
| [B15 卡片设置分组和草稿回读](../../2026-12-22-git-graph-and-vault-files/tasks/15-card-settings.md) | 0/3 | 部分。8f4a691b2 桌面与 Web 卡片、整板撤销、工作室冲突和关窗保存或放弃草稿通过。待冲突中关窗组合及同候选。 |
