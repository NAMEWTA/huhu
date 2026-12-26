# 工作台 39 票核对表

以原票为验收依据。下列勾选数只统计该票文字，未将不同提交的证据合成同一候选的结果。已合入整合线与最终通过分开记录。见[Windows 复验](delivery-20261226.md)、[分支和双亲](delivery-branches-20261226.tsv)与[组合验收](../spec.md)。

| 票 | 原票勾选 | 本轮核对 |
| --- | --- | --- |
| [A01 采集冷启动、大库热操作与交互空闲性能基线（E1–E3）](../../2026-12-22-product-perfection-overhaul/tasks/01-perf-baselines-e1-e3.md) | 2/4 | 在途。E1/E3 已有旧端记录，E2 原 11 文件在 Windows 校准。待完成同机双侧。 |
| [A02 桌面渲染器开启压缩与 Babel 编译精准过滤](../../2026-12-22-product-perfection-overhaul/tasks/02-desktop-minify-and-babel-scope.md) | 4/4 | 已勾选，待按当前提交复核。 |
| [A03 前置最小共享 UI 原语、清零过时 CSS 基线与迁出 git-history](../../2026-12-22-product-perfection-overhaul/tasks/03-shared-ui-primitives-and-css-baseline.md) | 3/3 | 已勾选，待按当前提交复核。 |
| [A04 邮件富文本双轨发信、大信占位按需拉取与 K06 未知发信回查](../../2026-12-22-product-perfection-overhaul/tasks/04-mail-richtext-oversized-and-outbox-recovery.md) | 4/4 | 已勾选，待按当前提交复核。 |
| [A05 保险箱改密双框校验、移除 legacyRing、安全对象 GC 与代次清敏](../../2026-12-22-product-perfection-overhaul/tasks/05-safe-master-pw-gc-and-legacy-removal.md) | 4/4 | 已勾选，待按当前提交复核。 |
| [A06 知识库三视图统一内联查找、纯文本视图补齐与编辑器稳定性修复](../../2026-12-22-product-perfection-overhaul/tasks/06-notes-inline-find-plaintext-and-editor-fixes.md) | 3/3 | 已勾选，待按当前提交复核。 |
| [A07 待办任务可视化冲突对比、保存分域与按宿主隔离离线草稿](../../2026-12-22-product-perfection-overhaul/tasks/07-tasks-visual-conflict-and-host-drafts.md) | 3/3 | 部分。真实任务草稿、断线与未决写入 5/5，待组合 02 及统一候选。 |
| [A08 账本跨页 5 秒单删撤销持有者与 Q8-A 派生读模型索引](../../2026-12-22-product-perfection-overhaul/tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md) | 3/3 | 已勾选，待按当前提交复核。 |
| [A09 MCP 脱敏 stderr、按源网络策略、配置指纹重授与三页签精修](../../2026-12-22-product-perfection-overhaul/tasks/09-mcp-redacted-stderr-policy-and-reauth.md) | 3/3 | 已勾选，待按当前提交复核。 |
| [A10 内核、Vault 与传输底座等价加固](../../2026-12-22-product-perfection-overhaul/tasks/10-engine-vault-and-transport-hardening.md) | 3/3 | 部分。Windows 暂存文件与监听回归 6/6。其余见分波清单。 |
| [A11 应用层内置插件统一登记契约、离线清单校验与 120 列格式基线](../../2026-12-22-product-perfection-overhaul/tasks/11-builtin-plugin-registry-and-format-baseline.md) | 4/4 | 部分。内置清单 75/75，待全套合同和格式门禁。 |
| [A12 受限检索可见语料 BM25 等价索引、读模型与安全边界缓存](../../2026-12-22-product-perfection-overhaul/tasks/12-restricted-search-bm25-and-read-models.md) | 0/4 | 部分。动态授权与检索 64/64，崩溃恢复及真实文件占用通过。L3 热查和监听不达标，同版矩阵待复验。 |
| [A13 首连 WS 订阅先行去重、细粒度订阅与 4 槽安全保活 LRU](../../2026-12-22-product-perfection-overhaul/tasks/13-ws-subscribe-first-and-safe-keepalive.md) | 2/3 | 部分。待复核保活退出与 Wave 2 组合。 |
| [A14 单构建图双薄入口、10 插件全量按需分包与 ASAR/CSP 核验](../../2026-12-22-product-perfection-overhaul/tasks/14-single-graph-dual-entry-and-lazy-chunks.md) | 0/4 | 失败。无库和登录符合预算。恢复首页 CSS 181,554，直达笔记 CSS 492,072、JS gzip9 1,555,151，仍超限。ASAR 未验。 |
| [A15 Design System v2 七级字阶、Q3-A 四主题材质色温与 Q3-Mono-A 等宽字体](../../2026-12-22-product-perfection-overhaul/tasks/15-design-system-v2-themes-and-typography.md) | 0/3 | 部分。27 项真实字形和禁用控件通过，F08 八态残余颜色失败。 |
| [A16 CSS 零债务拆解、活重复/死类核实收敛与 1920px 外缘滚动修复](../../2026-12-22-product-perfection-overhaul/tasks/16-css-architecture-cleanup-and-outer-scroll.md) | 0/3 | 部分。样式路径与槽位导出复验通过，B10 历史所有者断言待修。 |
| [A17 壳层 Q1-A/Q5-A/Q6-A/Q7-A、启动页 Q4-A、独立 Web 登录、无桥接恢复页与首页工作室](../../2026-12-22-product-perfection-overhaul/tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) | 0/4 | 部分。示例首次失败已复跑通过，实际导航、工作室、Web 连接通过。待最终候选及其他入口。 |
| [A18 命令面板 Q2-A、通知灵动岛手势修正与 12 类裁剪微动效及 Wave 3 视觉实机复核](../../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | 0/3 | 部分。命令与通知定向通过，真实任务定位的标题断言双端首败已复验通过。待动效和实机矩阵。 |
| [A19 知识库、待办任务与自动化体验精修、性能治理及 11 个超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) | 0/3 | 部分。任务入口、笔记、自动化定向复验，知识回执三项通过。待宿主真实读写和长文、权限组合。 |
| [A20 HomeCLI 与 SSH 严格隔离精修、5,000 行虚拟 SFTP 及 10 个超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md) | 0/3 | 部分。终端、SSH 抽屉、Provider 首败修正，定向通过。待实机重连、观察态和 5,000 项。 |
| [A21 邮件、账本、保险箱与插件中心体验精修、K06 开关收口与超大文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md) | 0/3 | 部分。账本原键、插件撤销、邮件与保险箱清敏已作定向复验。待整合端到端、跨页与掉线。 |
| [A22 版本与备份：K02 显式 Git 同步预览勾选、受控历史还原与文件拆解](../../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | 0/3 | 部分。失效与暂存防护通过。Git 发送组 6/7，正常发送超时单测复跑通过，仍待整组和实际流程。 |
| [A23 全仓 TypeScript 覆盖收口、行数 Ratchet 门禁、合规校验整合与 CI 4 分片提速](../../2026-12-22-product-perfection-overhaul/tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | 0/3 | 部分。1,948 个源码文件行数门禁通过，整合后全仓检查待跑。 |
| [A24 公开文档与随包技能同步及单一验收工作树全量三平台整合验收](../../2026-12-22-product-perfection-overhaul/tasks/24-docs-skills-sync-and-final-acceptance.md) | 0/4 | 未验。等待产品冻结、组合与全套验证、两次推送、发行和分支回收。 |
| [B01 进入项目提交图并浏览拓扑](../../2026-12-22-git-graph-and-vault-files/tasks/01-graph-navigation.md) | 0/3 | 部分。真实 Git 1,001 和 10,000 条及浅历史 3/3。待真实界面。 |
| [B02 从提交选文件和比较父版本](../../2026-12-22-git-graph-and-vault-files/tasks/02-commit-diff.md) | 0/3 | 同一候选未验。 |
| [B03 在图和右栏暂存并提交](../../2026-12-22-git-graph-and-vault-files/tasks/03-working-tree.md) | 0/3 | 同一候选未验。 |
| [B04 分清纯推送和受控同步](../../2026-12-22-git-graph-and-vault-files/tasks/04-push-and-sync.md) | 0/3 | 部分。显式账本接收已过，正常发送另现超时。单独复跑通过，继续核查重复调用。 |
| [B05 在原编辑器比较当前文件](../../2026-12-22-git-graph-and-vault-files/tasks/05-note-timeline.md) | 0/3 | 同一候选未验。 |
| [B06 在文件树访问根 .agents](../../2026-12-22-git-graph-and-vault-files/tasks/06-agents-tree.md) | 0/3 | 部分。agents-viewer-access 3/3，待宿主和授权复核。 |
| [B07 在插件设置维护逐行忽略规则](../../2026-12-22-git-graph-and-vault-files/tasks/07-display-ignore.md) | 0/3 | 部分。显示规则 4/4，待实际持久化与 Web 验证。 |
| [B08 标签按需上浮并精简工具栏](../../2026-12-22-git-graph-and-vault-files/tasks/08-tree-tools.md) | 0/3 | 同一候选未验。 |
| [B09 复制整个选区并定位原件](../../2026-12-22-git-graph-and-vault-files/tasks/09-batch-paths.md) | 0/3 | 部分。查看器路由 19/19，待真实界面。 |
| [B10 直接弹图并居中无预览操作](../../2026-12-22-git-graph-and-vault-files/tasks/10-attachment-viewer.md) | 0/3 | 部分。图片查看 49/49，待双宿主实测。 |
| [B11 修复任务正文的假缺页](../../2026-12-22-git-graph-and-vault-files/tasks/11-task-links.md) | 0/3 | 部分。重同步后授权结果二次清退已修复，任务引用 6/6。待真实正文和离线场景。 |
| [B12 让贴边提醒浮层完整可用](../../2026-12-22-git-graph-and-vault-files/tasks/12-reminder-layout.md) | 0/3 | 部分。提醒授权与挂载 27/27，待贴边布局和真实双端。 |
| [B13 一次拖动覆盖全天](../../2026-12-22-git-graph-and-vault-files/tasks/13-time-arc.md) | 0/5 | 部分。时间弧 4/4。原强制色失败与修复已核对，待六图与双端回读。 |
| [B14 修正数据与存储四个分区](../../2026-12-22-git-graph-and-vault-files/tasks/14-storage-layout.md) | 0/3 | 在途。数据包一次性定位入口和真实进度在 A22 分支，待整合及宿主复验。 |
| [B15 卡片设置分组和草稿回读](../../2026-12-22-git-graph-and-vault-files/tasks/15-card-settings.md) | 0/3 | 部分。桌面和 Web 的卡片设置分组与整板撤销通过，待用户包回读及最终候选。 |
