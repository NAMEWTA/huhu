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
| [A14 单构建图双薄入口、10 插件全量按需分包与 ASAR/CSP 核验](../../2026-12-22-product-perfection-overhaul/tasks/14-single-graph-dual-entry-and-lazy-chunks.md) | 1/4 | 部分。dde45812b 双端构建、样式、入口观测通过，Web 直达笔记 CSS 467421 字节，桌面恢复首页 167490，仍超限。3f7ecf09e 实包已验，Linux 待验。 |
| [A15 Design System v2 七级字阶、Q3-A 四主题材质色温与 Q3-Mono-A 等宽字体](../../2026-12-22-product-perfection-overhaul/tasks/15-design-system-v2-themes-and-typography.md) | 3/3 | Windows 定向通过。c516846b8 主题 79/79、生成一致、250 份 CSS 审计、两端三字号与 SSH 回环，桌面与 Web 构建和样式检查通过。 |
| [A16 CSS 零债务拆解、活重复/死类核实收敛与 1920px 外缘滚动修复](../../2026-12-22-product-perfection-overhaul/tasks/16-css-architecture-cleanup-and-outer-scroll.md) | 3/3 | 分项。694d9a9aa 逐条查 27 处，撤 11 个旧豁免，结构、类名、构建、级联和外缘滚动通过。习惯场景三轮超时后原断言复跑通过，仍需最终同版。 |
| [A17 壳层 Q1-A/Q5-A/Q6-A/Q7-A、启动页 Q4-A、独立 Web 登录、无桥接恢复页与首页工作室](../../2026-12-22-product-perfection-overhaul/tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) | 4/4 | 定向。桌面标题栏、受管示例、Web 登录与身份隔离、恢复和工作室按分项回查。93e78b192 恢复 6/6、示例与浏览器草稿 24/24。待同版。 |
| [A18 命令面板 Q2-A、通知灵动岛手势修正与 12 类裁剪微动效及 Wave 3 视觉实机复核](../../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | 2/3 | 部分。四前缀、IME、邮件与局部快捷键、双端实机和通知回程已验，E3 仍超目标。 |
| [A19 知识库、待办任务与自动化体验精修、性能治理及 11 个超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) | 2/3 | 部分。73cfca816 树和标签、关联栏、任务千条轨道、自动化暂停和审批等 6 项实际旅程及定向单测通过。待三插件全量、行数终验。 |
| [A20 HomeCLI 与 SSH 严格隔离精修、5,000 行虚拟 SFTP 及 10 个超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md) | 3/3 | 分项核对齐备。HomeCLI 四套 Provider、预附着队列、观察、关闭及跨 SSH 隔离已有证据，待终验。 |
| [A21 邮件、账本、保险箱与插件中心体验精修、K06 开关收口与超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md) | 2/3 | 部分。补验 Mail 内搜与日期边界、账本金额和图表、Safe 清敏。待四插件全量。 |
| [A22 版本与备份：K02 显式 Git 同步预览勾选、受控历史还原与文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | 3/3 | 分项核对齐备。真实遗忘、二进制冲突、日志保护、计划库排除、同名拒绝和导入字节进度有记录，待终验。 |
| [A23 全仓 TypeScript 覆盖收口、行数 Ratchet 门禁、合规校验整合与 CI 4 分片提速](../../2026-12-22-product-perfection-overhaul/tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | 0/3 | 部分。行数首败两处在 480551510 定向复核通过。73cfca816 本地枚举 256 份 spec 共 1592 例，四分片不重不漏。新用例和终验待重算。 |
| [A24 公开文档与随包技能同步及单一验收工作树全量三平台整合验收](../../2026-12-22-product-perfection-overhaul/tasks/24-docs-skills-sync-and-final-acceptance.md) | 0/4 | 部分。Windows 非发布目录包补验 CLI 与 HTTP MCP、邮件、备份与原生文件监听。跨平台、同版终验与正式交付待办。 |
| [B01 进入项目提交图并浏览拓扑](../../2026-12-22-git-graph-and-vault-files/tasks/01-graph-navigation.md) | 2/3 | 部分。34a815b94 重验 1001 条可见窗口及双档缩放，7f80b880d 组合图谱通过。万条旧回执另列，待终验。 |
| [B02 从提交选文件和比较父版本](../../2026-12-22-git-graph-and-vault-files/tasks/02-commit-diff.md) | 2/3 | 部分。两端受限改名、同名异目录、空文件和仅换行的窗口、字节及禁止写入核对均通过。待同版矩阵。 |
| [B03 在图和右栏暂存并提交](../../2026-12-22-git-graph-and-vault-files/tasks/03-working-tree.md) | 2/3 | 部分。7f80b880d 取消暂存再暂存、同路径后续编辑、只提交确认版本通过。已修正观察者刷新 stat 的副作用。待撤权和回执组合。 |
| [B04 分清纯推送和受控同步](../../2026-12-22-git-graph-and-vault-files/tasks/04-push-and-sync.md) | 2/3 | 部分。合成 bare 纯推送、普通同步独立文稿、范围取消和分叉冲突取消通过。拒收与发出后断线还需合验。 |
| [B05 在原编辑器比较当前文件](../../2026-12-22-git-graph-and-vault-files/tasks/05-note-timeline.md) | 2/3 | 分项。4387bc1c4 受邀 Web 在项目历史读取期间撤权、换主体与释放迟到成功响应通过。待同版矩阵。 |
| [B06 在文件树访问根 .agents](../../2026-12-22-git-graph-and-vault-files/tasks/06-agents-tree.md) | 2/3 | 部分。末页权限复核、路径隔离 8/8 和授权选区回读已通过。待 F、P 合验。 |
| [B07 在插件设置维护逐行忽略规则](../../2026-12-22-git-graph-and-vault-files/tasks/07-display-ignore.md) | 2/3 | 部分。规则、万项树、只读和外部越界、隐藏后的搜索和引用已有回读。待整体验收矩阵。 |
| [B08 标签按需上浮并精简工具栏](../../2026-12-22-git-graph-and-vault-files/tasks/08-tree-tools.md) | 2/3 | 部分。星标、模板、档案、日记、普通导入与重名拒绝已核。待整体验收矩阵。 |
| [B09 复制整个选区并定位原件](../../2026-12-22-git-graph-and-vault-files/tasks/09-batch-paths.md) | 2/3 | 部分。bb108dedc 核对万文件 200 条规则、父子五项跨页两类复制和单锚点定位。宿主调用截获，未触碰系统剪贴板。待 P、U 汇总。 |
| [B10 直接弹图并居中无预览操作](../../2026-12-22-git-graph-and-vault-files/tasks/10-attachment-viewer.md) | 2/3 | 部分。694d9a9aa 补验 Web 撤权销毁图片及恢复授权时不重用旧图、未知文件属性。待 F、U、P 汇总。 |
| [B11 修复任务正文的假缺页](../../2026-12-22-git-graph-and-vault-files/tasks/11-task-links.md) | 2/3 | 部分。5e1288cc2 实机改名后任务正文和资源均指向新位置，重载后任务原文及文件回读通过。待在途撤权和组合。 |
| [B12 让贴边提醒浮层完整可用](../../2026-12-22-git-graph-and-vault-files/tasks/12-reminder-layout.md) | 2/3 | 部分。计时与回焦分项通过。5e1288cc2 窄屏改期冲突、重载、修订、启停、删除与唯一更新通过。待终验。 |
| [B13 一次拖动覆盖全天](../../2026-12-22-git-graph-and-vault-files/tasks/13-time-arc.md) | 4/5 | 部分。时段、捕获、失权见原票。63626bb69 补断线、跨 19:00、午夜和 DST 回读。待 T、U 汇总。 |
| [B14 修正数据与存储四个分区](../../2026-12-22-git-graph-and-vault-files/tasks/14-storage-layout.md) | 2/3 | 部分。34a815b94 四项通过。7f80b880d 两端核对文件与笔记增减，受限者不能中止所有者正在重建的索引，所有者取消成功。待同版组合 4。 |
| [B15 卡片设置分组和草稿回读](../../2026-12-22-git-graph-and-vault-files/tasks/15-card-settings.md) | 2/3 | 部分。63626bb69 真实换主体、编辑和提交中撤权、迟到响应与磁盘字节通过。安装包和矩阵待验。 |
