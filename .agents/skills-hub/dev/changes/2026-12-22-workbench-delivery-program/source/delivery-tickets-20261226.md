# 工作台 39 票核对表

以原票为验收依据。下列勾选数只统计该票文字，未将不同提交的证据合成同一候选的结果。已合入整合线与最终通过分开记录。见[Windows 复验](delivery-20261226.md)、[分支和双亲](delivery-branches-20261226.tsv)与[组合验收](../spec.md)。

| 票 | 原票勾选 | 本轮核对 |
| --- | --- | --- |
| [A01 采集冷启动、大库热操作与交互空闲性能基线（E1–E3）](../../2026-12-22-product-perfection-overhaul/tasks/01-perf-baselines-e1-e3.md) | 3/4 | 部分。E2 同驱动 40 组与笔记、任务单读复算，任务两端各 30/30。旧端长文 20 次输入未按时确认，超时后写入落盘，禁止据此判定提速。 |
| [A02 桌面渲染器开启压缩与 Babel 编译精准过滤](../../2026-12-22-product-perfection-overhaul/tasks/02-desktop-minify-and-babel-scope.md) | 4/4 | 部分。cad96c923 双构建成功，实取分宿主登记。待最终同版。 |
| [A03 前置最小共享 UI 原语、清零过时 CSS 基线与迁出 git-history](../../2026-12-22-product-perfection-overhaul/tasks/03-shared-ui-primitives-and-css-baseline.md) | 3/3 | 部分。六个文件 21/21，生产 lint 及移除规则反证通过。待同版终验。 |
| [A04 邮件富文本双轨发信、大信占位按需拉取与 K06 未知发信回查](../../2026-12-22-product-perfection-overhaul/tasks/04-mail-richtext-oversized-and-outbox-recovery.md) | 4/4 | 定向通过。f02392ae8 两处分栏、K06 原版本回查与大信断网重试 4/4。UI09 两个 H5 窄宽、Web 和 Electron 4/4。已解除 mail.accounts.save 对系统凭据的依赖。 |
| [A05 保险箱改密双框校验、移除 legacyRing、安全对象 GC 与代次清敏](../../2026-12-22-product-perfection-overhaul/tasks/05-safe-master-pw-gc-and-legacy-removal.md) | 4/4 | 部分。两项真实首败均已修，工作台 16/16、个人 101/101、职责 3/3，dbb40d82c 真实 10/10。待最终同版。 |
| [A06 知识库三视图统一内联查找、纯文本视图补齐与编辑器稳定性修复](../../2026-12-22-product-perfection-overhaul/tasks/06-notes-inline-find-plaintext-and-editor-fixes.md) | 3/3 | 部分。1c8b83d02 首次预热的文档默认视图、1 MiB 与 5000 段 2/2，批注与附件 12/12。e300ddd1b 大库首建后原旅程 1/1。 |
| [A07 待办任务可视化冲突对比、保存分域与按宿主隔离离线草稿](../../2026-12-22-product-perfection-overhaul/tasks/07-tasks-visual-conflict-and-host-drafts.md) | 3/3 | 部分。真实草稿重开、断线与未决写入 5/5，关系图与撤权组合原时限复跑通过。待同版终验。 |
| [A08 账本跨页 5 秒单删撤销持有者与 Q8-A 派生读模型索引](../../2026-12-22-product-perfection-overhaul/tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md) | 3/3 | 部分。3 项换连接回查旧夹具失败，真实输入修复后删除 58/58，工作台跨连接 15/15。实际回执与撤销仍需最终同版。 |
| [A09 MCP 脱敏 stderr、按源网络策略、配置指纹重授与三页签精修](../../2026-12-22-product-perfection-overhaul/tasks/09-mcp-redacted-stderr-policy-and-reauth.md) | 3/3 | 定向通过。f02392ae8 桌面回环 OAuth、窄窗和大字号 2/2，工具目录、停用与恢复 5/5。分享和显式同步已核对，待同版。 |
| [A10 内核、Vault 与传输底座等价加固](../../2026-12-22-product-perfection-overhaul/tasks/10-engine-vault-and-transport-hardening.md) | 3/3 | 部分。d3ba3add8 连续创建崩溃与回放 4/4、操作 98/98、技能 1/1。首次安装 11 份文件，日志刷盘 50→39，数据刷盘仍为 11，耗时未证明改善。 |
| [A11 应用层内置插件统一登记契约、离线清单校验与 120 列格式基线](../../2026-12-22-product-perfection-overhaul/tasks/11-builtin-plugin-registry-and-format-baseline.md) | 4/4 | 部分。注册、清单和启动 108/108。10 插件 684 能力无漂移。待全量门禁。 |
| [A12 受限检索可见语料 BM25 等价索引、读模型与安全边界缓存](../../2026-12-22-product-perfection-overhaul/tasks/12-restricted-search-bm25-and-read-models.md) | 3/4 | 部分。五类存储矩阵与进程、占用共 88 项通过，扩展的搜索崩溃恢复首次超时后 6/6。L3 搜索仍超目标。 |
| [A13 首连 WS 订阅先行去重、细粒度订阅与 4 槽安全保活 LRU](../../2026-12-22-product-perfection-overhaul/tasks/13-ws-subscribe-first-and-safe-keepalive.md) | 3/3 | 定向通过。d3ba3add8 四槽、SSH 与 HomeCLI 和保险箱快返 11/11，e22cac033 清敏、换身份等单测 13/13。六态桌面工作集仍超限，归入 E3 继续处理。 |
| [A14 单构建图双薄入口、10 插件全量按需分包与 ASAR/CSP 核验](../../2026-12-22-product-perfection-overhaul/tasks/14-single-graph-dual-entry-and-lazy-chunks.md) | 0/4 | 部分。93e78b192 双端构建和七段实测通过。桌面恢复首页 CSS 168230，Web 直达笔记 CSS 476253、JS gzip 1475821，仍超预算。 |
| [A15 Design System v2 七级字阶、Q3-A 四主题材质色温与 Q3-Mono-A 等宽字体](../../2026-12-22-product-perfection-overhaul/tasks/15-design-system-v2-themes-and-typography.md) | 3/3 | Windows 定向通过。c516846b8 主题 79/79、生成一致、250 份 CSS 审计、两端三字号与 SSH 回环，桌面与 Web 构建和样式检查通过。 |
| [A16 CSS 零债务拆解、活重复/死类核实收敛与 1920px 外缘滚动修复](../../2026-12-22-product-perfection-overhaul/tasks/16-css-architecture-cleanup-and-outer-scroll.md) | 2/3 | 部分。滚动回程两轮各 16/16。549f95498 样式单测 17/17，实机 5/5。前缀豁免 50 减至 24，历史 27 条已按层追溯，另核实际入口。 |
| [A17 壳层 Q1-A/Q5-A/Q6-A/Q7-A、启动页 Q4-A、独立 Web 登录、无桥接恢复页与首页工作室](../../2026-12-22-product-perfection-overhaul/tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) | 4/4 | 定向。桌面标题栏、受管示例、Web 登录与身份隔离、恢复和工作室按分项回查。93e78b192 恢复 6/6、示例与浏览器草稿 24/24。待同版。 |
| [A18 命令面板 Q2-A、通知灵动岛手势修正与 12 类裁剪微动效及 Wave 3 视觉实机复核](../../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | 2/3 | 部分。四前缀、IME、邮件与局部快捷键、双端实机和通知回程已验，E3 仍超目标。 |
| [A19 知识库、待办任务与自动化体验精修、性能治理及 11 个超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) | 0/3 | 部分。先前计划入口测试类型错误已修复。93e78b192 自动化列表与回执 8/8，隐藏页、任务大日期和联动另计。仍缺全组回归。长列表返回正文首次失败。 |
| [A20 HomeCLI 与 SSH 严格隔离精修、5,000 行虚拟 SFTP 及 10 个超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md) | 1/3 | 部分。5k 绘制与双主机书签另测过。93e78b192 生命周期、终端与提供方 21/21、传输进度 5/5。HomeCLI 双检出预览两次超时。 |
| [A21 邮件、账本、保险箱与插件中心体验精修、K06 开关收口与超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md) | 1/3 | 部分。账本图表及报表 13/13，邮件事件与局部计时独立核对。全插件回归待同版。 |
| [A22 版本与备份：K02 显式 Git 同步预览勾选、受控历史还原与文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | 1/3 | 部分。5cc836079 历史探针 3/3，9235d33f4 数据包 60/60，SSH 两种换机路径 2/2，已将旧指纹文件排除在导入导出之外。 |
| [A23 全仓 TypeScript 覆盖收口、行数 Ratchet 门禁、合规校验整合与 CI 4 分片提速](../../2026-12-22-product-perfection-overhaul/tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | 0/3 | 部分。75934caa9 ASAR 与投影 19/19，e300ddd1b 行数复验通过。完整工作流和正式包待终验。 |
| [A24 公开文档与随包技能同步及单一验收工作树全量三平台整合验收](../../2026-12-22-product-perfection-overhaul/tasks/24-docs-skills-sync-and-final-acceptance.md) | 0/4 | 部分。已按 Windows 实机更新启动、导航、工作台和 MCP 四图。缺同版全套与组合验收、知识沉淀、主线推送、发行和分支回收。 |
| [B01 进入项目提交图并浏览拓扑](../../2026-12-22-git-graph-and-vault-files/tasks/01-graph-navigation.md) | 1/3 | 部分。93e78b192 万条等 3/3，正文编码、授权迟到与焦点已修，U01 双入口和双库往返通过。图谱长场景仍有两处回执超时。 |
| [B02 从提交选文件和比较父版本](../../2026-12-22-git-graph-and-vault-files/tasks/02-commit-diff.md) | 1/3 | 部分。双父逐项对比、只读摘要、超限和受限旧名已核。93e78b192 U14 首次等待受保护路径超时，原条件复验通过。原文件行焦点和迟到读有回归。新浅克隆断言匹配 4 个状态，需复验。 |
| [B03 在图和右栏暂存并提交](../../2026-12-22-git-graph-and-vault-files/tasks/03-working-tree.md) | 1/3 | 部分。旧确认拒写、单刷新和仅重读已验。93e78b192 两次长场景分别停在纯推送和本地提交回执，需复验。 |
| [B04 分清纯推送和受控同步](../../2026-12-22-git-graph-and-vault-files/tasks/04-push-and-sync.md) | 1/3 | 部分。acdd76c07 后台同步与前台批准竞争 2/2，同一意图回查和冲突路径保留。93e78b192 推送回执超时，未据此判成功。 |
| [B05 在原编辑器比较当前文件](../../2026-12-22-git-graph-and-vault-files/tasks/05-note-timeline.md) | 1/3 | 部分。三模式和非仓检查点实机通过，文档旧名与迟到读已核。恢复与遗忘分组有测试，仍需组合核对。 |
| [B06 在文件树访问根 .agents](../../2026-12-22-git-graph-and-vault-files/tasks/06-agents-tree.md) | 1/3 | 部分。真实 Web 越权和末页计数拒绝修复后 2/2。93e78b192 权限矩阵仍有一处夹具漏计 .huhu，须复验。 |
| [B07 在插件设置维护逐行忽略规则](../../2026-12-22-git-graph-and-vault-files/tasks/07-display-ignore.md) | 1/3 | 部分。设置与树、10k 规则、隐藏和移动通过。新增 4 项反例均复现显示偏好进入工作台 Git、同步或包。待修复后复验。 |
| [B08 标签按需上浮并精简工具栏](../../2026-12-22-git-graph-and-vault-files/tasks/08-tree-tools.md) | 1/3 | 部分。键盘、触控、降动效、焦点与长列表回查通过。标签叠加暂显与恢复重计通过，待核模板等入口。 |
| [B09 复制整个选区并定位原件](../../2026-12-22-git-graph-and-vault-files/tasks/09-batch-paths.md) | 1/3 | 部分。五行顺序、锚点、父子同选、定位原目录已核。93e78b192 树路径动作 3/3。 |
| [B10 直接弹图并居中无预览操作](../../2026-12-22-git-graph-and-vault-files/tasks/10-attachment-viewer.md) | 1/3 | 部分。图片直达、信息回读、焦点和无预览操作已核。93e78b192 路由 9/9。资源回收与失败重试另计。 |
| [B11 修复任务正文的假缺页](../../2026-12-22-git-graph-and-vault-files/tasks/11-task-links.md) | 1/3 | 部分。任务正文与关联目标实机 4/4，授权和歧义 10/10。93e78b192 任务引用 10/10，建页真实引擎 1 过、1 超时。 |
| [B12 让贴边提醒浮层完整可用](../../2026-12-22-git-graph-and-vault-files/tasks/12-reminder-layout.md) | 2/3 | 部分。b68c067b7 撤权、冲突和断线等 33/33。窄屏、日期嵌套、重复时间、回焦与读盘 4/4，另有 Web 回程。 |
| [B13 一次拖动覆盖全天](../../2026-12-22-git-graph-and-vault-files/tasks/13-time-arc.md) | 3/5 | 部分。时段、手势取消、夏令时缺口与重叠、跨日回读已核。仍需复验草稿编辑中换区、只读与失权。 |
| [B14 修正数据与存储四个分区](../../2026-12-22-git-graph-and-vault-files/tasks/14-storage-layout.md) | 1/3 | 部分。四页 1600→390→1600、焦点、长中文、预览和待处理回查通过。数量和大小、截断与错误恢复待补。 |
| [B15 卡片设置分组和草稿回读](../../2026-12-22-git-graph-and-vault-files/tasks/15-card-settings.md) | 2/3 | 部分。b68c067b7 草稿 13/13，保留冲突后再次编辑门禁。首次关窗提示双匹配，838038060 复验 3/3，待安装包和同版。 |
