# 产品重构审核入口

本轮仍在开发与复验（**尚未整体验收签收**）。2026-12-30 01:40 顾问核对基线：`integrate/workbench-completion-20261226` `178e2d92a`，A 原票勾选 **73/81**（19 票已全勾待同版复验；剩余 5 票未勾项集中在 `A14` 包体/冷启与 Linux 服务端、`A18` E3 INP 与 Linux 原型对照、`A19` 知识库 3 项 D 盘机械盘超时、`A23` 门禁与跨平台收口、`A24` 单一验收树全量终验与三平台产物）。原型 `32a9bf4d` 校验匹配，28 个超大文件均已 ≤ 947 LF，内置插件已同步为 11 个（含 `tools`，688 能力）。按逐票结果核对通过、失败和未验范围，每行同名报告保留首败、修订和实际覆盖的提交。

[规格](spec.md) · [实施计划](plan.md) · [决策与待拍板口径](decisions.md) · [原型确认](prototype-review.md) · [整批证据](../2026-12-22-workbench-delivery-program/evidence.md) · [最新进度与顾问建议](../2026-12-22-workbench-delivery-program/handoff.md) · [独立审查](../2026-12-22-workbench-delivery-program/review.md)

| 编号 | 原票 | 结果与证据 |
| --- | --- | --- |
| A01 | [采集冷启动、大库热操作与交互空闲性能基线（E1–E3）](tasks/01-perf-baselines-e1-e3.md) | [查看报告](evidences/01-perf-baselines-e1-e3.md) |
| A02 | [桌面渲染器开启压缩与 Babel 编译精准过滤](tasks/02-desktop-minify-and-babel-scope.md) | [查看报告](evidences/02-desktop-minify-and-babel-scope.md) |
| A03 | [前置最小共享 UI 原语、清零过时 CSS 基线与迁出 git-history](tasks/03-shared-ui-primitives-and-css-baseline.md) | [查看报告](evidences/03-shared-ui-primitives-and-css-baseline.md) |
| A04 | [邮件富文本双轨发信、大信占位按需拉取与 K06 未知发信回查](tasks/04-mail-richtext-oversized-and-outbox-recovery.md) | [查看报告](evidences/04-mail-richtext-oversized-and-outbox-recovery.md) |
| A05 | [保险箱改密双框校验、移除 legacyRing、安全对象 GC 与代次清敏](tasks/05-safe-master-pw-gc-and-legacy-removal.md) | [查看报告](evidences/05-safe-master-pw-gc-and-legacy-removal.md) |
| A06 | [知识库三视图统一内联查找、纯文本视图补齐与编辑器稳定性修复](tasks/06-notes-inline-find-plaintext-and-editor-fixes.md) | [查看报告](evidences/06-notes-inline-find-plaintext-and-editor-fixes.md) |
| A07 | [待办任务可视化冲突对比、保存分域与按宿主隔离离线草稿](tasks/07-tasks-visual-conflict-and-host-drafts.md) | [查看报告](evidences/07-tasks-visual-conflict-and-host-drafts.md) |
| A08 | [账本跨页 5 秒单删撤销持有者与 Q8-A 派生读模型索引](tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md) | [查看报告](evidences/08-ledger-cross-page-undo-and-q8a-derived-index.md) |
| A09 | [MCP 脱敏 stderr、按源网络策略、配置指纹重授与三页签精修](tasks/09-mcp-redacted-stderr-policy-and-reauth.md) | [查看报告](evidences/09-mcp-redacted-stderr-policy-and-reauth.md) |
| A10 | [内核、Vault 与传输底座等价加固](tasks/10-engine-vault-and-transport-hardening.md) | [查看报告](evidences/10-engine-vault-and-transport-hardening.md) |
| A11 | [应用层内置插件统一登记契约、离线清单校验与 120 列格式基线](tasks/11-builtin-plugin-registry-and-format-baseline.md) | [查看报告](evidences/11-builtin-plugin-registry-and-format-baseline.md) |
| A12 | [受限检索可见语料 BM25 等价索引、读模型与安全边界缓存](tasks/12-restricted-search-bm25-and-read-models.md) | [查看报告](evidences/12-restricted-search-bm25-and-read-models.md) |
| A13 | [首连 WS 订阅先行去重、细粒度订阅与 4 槽安全保活 LRU](tasks/13-ws-subscribe-first-and-safe-keepalive.md) | [查看报告](evidences/13-ws-subscribe-first-and-safe-keepalive.md) |
| A14 | [单构建图双薄入口、10 插件全量按需分包与 ASAR/CSP 核验](tasks/14-single-graph-dual-entry-and-lazy-chunks.md) | [查看报告](evidences/14-single-graph-dual-entry-and-lazy-chunks.md) |
| A15 | [Design System v2 七级字阶、Q3-A 四主题材质色温与 Q3-Mono-A 等宽字体](tasks/15-design-system-v2-themes-and-typography.md) | [查看报告](evidences/15-design-system-v2-themes-and-typography.md) |
| A16 | [CSS 零债务拆解、活重复/死类核实收敛与 1920px 外缘滚动修复](tasks/16-css-architecture-cleanup-and-outer-scroll.md) | [查看报告](evidences/16-css-architecture-cleanup-and-outer-scroll.md) |
| A17 | [壳层 Q1-A/Q5-A/Q6-A/Q7-A、启动页 Q4-A、独立 Web 登录、无桥接恢复页与首页工作室](tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) | [查看报告](evidences/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) |
| A18 | [命令面板 Q2-A、通知灵动岛手势修正与 12 类裁剪微动效及 Wave 3 视觉实机复核](tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | [查看报告](evidences/18-command-palette-q2a-dynamic-island-and-motion.md) |
| A19 | [知识库、待办任务与自动化体验精修、性能治理及 11 个超大文件拆解](tasks/19-flagship-notes-tasks-automations-polish-and-split.md) | [查看报告](evidences/19-flagship-notes-tasks-automations-polish-and-split.md) |
| A20 | [HomeCLI 与 SSH 严格隔离精修、5,000 行虚拟 SFTP 及 10 个超大文件拆解](tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md) | [查看报告](evidences/20-terminals-homecli-and-ssh-virtual-sftp-split.md) |
| A21 | [邮件、账本、保险箱与插件中心体验精修、K06 开关收口与超大文件拆解](tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md) | [查看报告](evidences/21-daily-plugins-mail-ledger-safe-plugins-center.md) |
| A22 | [版本与备份：K02 显式 Git 同步预览勾选、受控历史还原与文件拆解](tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | [查看报告](evidences/22-versioning-explicit-git-sync-and-backup-polish.md) |
| A23 | [全仓 TypeScript 覆盖收口、行数 Ratchet 门禁、合规校验整合与 CI 4 分片提速](tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | [查看报告](evidences/23-repo-gates-ts-coverage-and-ci-sharding.md) |
| A24 | [公开文档与随包技能同步及单一验收工作树全量三平台整合验收](tasks/24-docs-skills-sync-and-final-acceptance.md) | [查看报告](evidences/24-docs-skills-sync-and-final-acceptance.md) |

## 终验范围

开发阶段的定向测试按各自提交记录。整批验收须在同一产品提交上核对[五组跨模块场景](../2026-12-22-workbench-delivery-program/spec.md)、全量套件、性能与制品。版本与正式发行在产品验收、主线交付及知识整理完成后单列。
