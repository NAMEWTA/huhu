# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g1
- task — task03.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\task03.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\report03.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\archive\changes\implemented\feature_2026-12-16-workbench-ux-overhaul\tasks\02-create.md（B 部分，由 Lead 登记）
- 执行结果 — done（限派发写入范围，尚待 Lead 收口和验收）

## 成果与运行指针

共享工作目录为 D:\Document\code\huhu，HEAD 为 93ad02760。未提交，以下共 187 条路径相对接手本票时的工作区统计，包含此前 A 部分基础上的调整，排除其他 worker 的并行改动。交接时请纳入 4 个新文件。

- 先把 CommentFrontmatterSchema 和 CommentFrontmatter 从 capture.ts 分离到 comment.ts，并保持 kinds 的评论导出与注册。之后删除 plugins/inbox 全部 19 个文件、capture 类型和语义目录映射，以及相应索引、权限、事件、统计、路由、引擎、工作台、CLI、MCP 和桌面打包注册。没有增加旧格式读取、迁移、兼容入口或开关。没有扫描或更改用户 Vault 和外部程序数据。
- 删除收件转换、回执和查重分支。保留 TaskOrigin 的桌面、插件、会话、自动化和外部来源。移除只由收集记录传入的图片返回参数，保留知识库目录与详情共享图片过渡、错误处理、焦点及普通打开请求。保留全局新建与速记模板、通用排期和两项任务模板。保留独立的任务派遣回执、邮件、HomeCLI 和知识库等待整理语义。
- QuickCapture.tsx 替换为 QuickActions.tsx。移除旧触发器、面板、菜单样式和宿主回调。替换 quick-clip 与 meeting-notes 示例及技能指引，使用 notes.write 和 notes.create。调整启动、动效、样式与作者规则夹具。删除整域专属测试，对跨模块用例以直接新建任务、笔记或档案构造数据，保留权限撤销、插件切换、重开读回、回执和键盘焦点场景。新增旧 CLI 和引擎调用拒绝、MCP 清单、用户同名目录及旧文件留存断言。
- 确认产品无剩余原生折叠调用后删除 DisclosureSummary 组件、导出、过时样式和专用规则。保留 Dialog 实际使用的 .hu-form-advanced 容器，以及编辑器上游 Accordion.tsx 第 26 行、Callout.tsx 第 118 行和其测试。

### 已做静态核对

- 对照 HEAD，评论定义完整一致，apps/engine/src/boot.ts 原第 435–478 行内容完整连续保留。plugins/inbox 已不存在。剩余 9 份插件包清单与内置 MCP 共 10 项。默认启用 automations、notes、tasks，其余 homecli、ledger、mail、mcp、safe、ssh、versioning 默认关闭。
- 逐项数出 notes 与档案的 41 个静态描述符，扣除内部预览授权后共享目录为 40 项，外部暴露测试矩阵有 19 项。保留知识域独立断言。
- 仅对涉及的文件做了单线程格式整理。135 个修改或新增的 TS、TSX、MJS 文件通过语法解析，所查相对导入和导出路径存在。7 个 JSON 文件可解析。对本票路径执行 git diff --check，退出码为 0。以上未验证类型和运行时行为。

### 未运行的验证

派发单把验证名额交给 Lead。本轮未执行 Vitest、Playwright、类型检查、lint、CSS 或 UI 守护套件、构建、打包、安装及视觉取证。未操作用户桌面，未更新锁文件。以下均待验收。

- 票 02 定向单测按单文件串行运行 `pnpm exec vitest run packages/workbench/test/command-palette-search.test.tsx`、`pnpm exec vitest run apps/engine/test/public-host.test.ts`、`pnpm exec vitest run plugins/notes/test/service.test.ts`。
- B 部分建议依次复核下方清单中的 builtin-plugin-defaults、dashboard-quick、workbench-plugin-filter、app-shell-motion、image-view、archives、domain-exposure.engine、capability-catalog、engine、external-plugins、CLI、持久化回执相关测试，另核对评论、邮件与索引。
- Lead 隔离执行 `pnpm e2e tests/e2e/workflows/p7-shell.spec.ts -g '全局新建直达任务与速记'`。跨端回归入口为同目录 web-host.spec.ts 的「P40 保持工具授权后停用插件」、alignment-workbench.spec.ts 的「组合 02」、write-and-restore.spec.ts 的「写作与恢复」、workbench-pages.spec.ts 的「UX06 / TW8 AT-A14」、u03-home.spec.ts 的「U03 快捷新建」和「U03 触屏跨断点」。浅色、深色、窄屏、键盘与减少动效仍需 Lead 按验收票核对。

## 阻碍与接续

写入范围内无待交回改动。以下项目超出 task03.md 的写入清单，保留原状，请 Lead 收口。

1. pnpm-lock.yaml 仍有两处依赖和一个 importer，共 5 行，按分工由 Lead 用本机 pnpm.exe 统一更新。
2. plugins/tasks/src/engine/service.ts 第 66 行起的 readConvertedTaskId 已无调用方，本票仅能移除 index.ts 的对外导出。请删除该孤立函数。通用 ID 前缀 cap 仍由 SSH、网关令牌及任务评论取随机标识，保留这些非语义仓库用途。
3. apps/desktop/test/host-ui-contract.test.ts 第 23 行仍有旧测试名，主体仍覆盖对话框挂载与焦点。apps/desktop/resources/demo-vault/欢迎使用 HUHU.md 第 12 行应更新为速记模板。packages/editor/src/rich/compact.tsx 第 1 行有旧举例。THIRD_PARTY_NOTICES.md 第 739 行及 docs/upstream/ledger.md 第 305 行是历史复用说明，请核对现行表述。
4. plugins/ssh/src/ui/HomeWidget.tsx 第 19 行仍消费 shell-inbox-bullet，故保留对应样式和归属豁免。若统一更名请三处一起变更。未改任何 SSH、HomeCLI、派遣、受保护的任务编辑器、桌面 supervisor 或 p7-sessions.spec.ts 文件。
5. .agents/skills-hub/dev/notes/context 下 workbench.md 第 11 行、tasks-and-automations.md 第 3 行和 design-system.md 第 24 行有旧说明。由 Lead 更新现行资料与业务票，历史记录、外部参考及同名邮件、回执语义保持原状。

## 残余 inbox 命中分类

以发布前工作区为准。使用 rg --hidden -n -i 在仓库搜索，遵循忽略规则，排除 .git、node_modules、temp、.worktrees。开发资料 .agents 另列于附表。其余共 81 个文件、524 行、612 次匹配。同一行多次匹配按一行列示，文件路径相对仓库根目录。表中同名功能均保留，负向断言只验证旧入口不存在。运行时代码已不再注册或调用该域。

| 文件 | 命中行 | 分类及处置 |
| --- | --- | --- |
| `apps/cli/test/cli.test.ts` | 228, 230, 505, 560 | 反向断言，旧入口不可用 |
| `apps/desktop/test/host-ui-contract.test.ts` | 23 | 桌面测试旧标题，Lead 改名 |
| `apps/engine/test/capability-catalog.test.ts` | 273 | 用户同名目录保护用例 |
| `apps/engine/test/engine.test.ts` | 334 | 用户文件保护夹具 |
| `apps/engine/test/engine.test.ts` | 345, 1258 | 反向断言，旧入口不可用 |
| `apps/engine/test/server-module-credentials.test.ts` | 80, 135, 176 | 邮件文件夹或协议夹具 |
| `packages/editor/src/vendor/open-knowledge/app/src/comments/queue-grouping.test.ts` | 22, 26, 33, 34, 35 | 上游编辑器词条或用例 |
| `packages/editor/src/vendor/open-knowledge/app/src/locales/en/messages.po` | 4925, 4926, 8168, 8169, 10452, 10453 | 上游编辑器词条或用例 |
| `packages/editor/src/vendor/open-knowledge/app/src/locales/zh-Hans/messages.po` | 4925, 8168, 10452 | 上游编辑器词条或用例 |
| `packages/ui/src/components/ui.tsx` | 1, 200 | 空态图标 |
| `packages/workbench/src/health/HealthModule.tsx` | 347 | 健康诊断容器 |
| `packages/workbench/src/health/health.css` | 109, 110, 114 | 健康诊断容器 |
| `packages/workbench/src/shell/shell.css` | 1289 | SSH 卡片圆点及样式归属 |
| `plugins/homecli/src/ui/HomecliModule.tsx` | 1263, 1839, 1995, 2311 | HomeCLI 未归类会话 |
| `plugins/homecli/src/ui/SessionBrowser.tsx` | 3, 13, 49, 50, 51, 52, 181, 184, 189, 191, 200, 212, 213, 217 | HomeCLI 未归类会话 |
| `plugins/homecli/src/ui/WorkbenchSpaces.tsx` | 4, 299, 322, 424, 428 | HomeCLI 未归类会话 |
| `plugins/homecli/src/ui/workbench-tools.css` | 999, 1000, 1008, 1012, 1016, 1025 | HomeCLI 未归类会话 |
| `plugins/homecli/test/codex-native.live.test.ts` | 89 | 任务派遣回执 |
| `plugins/homecli/test/native-receipts.live.test.ts` | 288, 348 | 任务派遣回执 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 1419, 1431, 1432, 1440, 1444 | HomeCLI 未归类会话 |
| `plugins/mail/src/engine/account-definition.ts` | 42, 49 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/engine/account-setup.ts` | 23 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/engine/accounts.ts` | 8, 20, 117, 118, 258, 259, 268, 274, 361, 366, 367, 372, 406, 476, 480, 481, 482, 505, 506, 567 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/engine/discovery.ts` | 9 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/engine/gmail-history.ts` | 34, 70, 71, 99, 103, 111, 144, 174, 177 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/engine/graph-mail.ts` | 26, 43, 49, 57, 101, 147, 148, 160, 165, 168, 170, 174, 196, 220, 221, 224, 227, 243, 249, 266, 297, 300, 316, 350, 360, 370, 404 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/engine/imap-discovery.ts` | 6 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/engine/mail-copies.ts` | 2, 18 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/engine/message-cache.ts` | 113, 114, 193, 204, 205, 903, 909, 1141 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/engine/oauth-provider.ts` | 142, 234 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/engine/sync-schedule.ts` | 89, 96, 166 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/ui/MailAccountDialog.tsx` | 226, 227 | 邮件文件夹或协议夹具 |
| `plugins/mail/src/ui/MailModule.tsx` | 257 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/account-dialog.test.tsx` | 20, 31, 263, 278, 281, 287, 288, 290 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/accounts-engine.test.ts` | 69, 180, 185 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/accounts.test.ts` | 14, 52, 113, 118, 119, 120, 125, 148, 165, 166, 171, 173, 174, 176, 179, 180, 184, 191, 196, 197, 199, 226, 227, 229, 231, 247, 266, 289, 300, 302, 308, 382, 383, 388 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/automation-schedule.test.ts` | 68, 135 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/conversations-engine.test.ts` | 43, 52, 54, 87, 90, 96, 106, 113, 247, 248, 301 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/drafts-engine.test.ts` | 139 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/fixtures/gmail.ts` | 26, 50, 55 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/fixtures/graph.ts` | 4, 5, 6, 7, 8, 10, 14, 15, 23, 58, 59, 74, 75, 76, 78, 80, 84, 87, 96, 97, 107, 113, 131 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/fixtures/imap.ts` | 15, 41, 99, 108, 109, 110, 111, 112, 116 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/mail-ai.e2e.ts` | 67, 88, 89, 207, 210 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/messages-engine.test.ts` | 82, 296, 309, 310, 311, 312, 316, 334 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/motion-adoption.test.tsx` | 14, 94 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/oauth-engine.test.ts` | 101, 130, 131, 163, 317, 337, 340, 387, 391, 572, 574, 599, 600, 608, 616, 632, 633, 650, 651, 661, 662, 688, 706, 716, 726, 753, 786, 810, 819, 841, 852, 1054, 1080, 1081, 1083, 1189, 1196, 1197, 1198, 1200, 1201, 1500, 1521, 1522, 1528, 1543, 1544, 1546, 1551, 1552, 1553, 1558, 1564, 1568, 1579, 1580, 1584, 1592, 1595, 1599, 1601, 1605, 1610, 1615, 1620, 1621, 1622, 1623, 1633, 1635, 1642, 1643, 1644, 1646, 1647, 1695, 1702, 1703, 1719, 1728, 1730, 1762, 1777, 1778, 1797, 1809, 1815, 1816, 1821, 1832, 1839, 1846, 1848, 1869, 1913, 1916, 1932, 1961 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/outbox-engine.test.ts` | 130, 163, 165, 176, 210, 216, 236, 445, 740, 743, 799, 802, 807, 844, 859, 909, 932, 950, 958, 1170, 1173, 1175, 1219, 1222, 1336, 1339, 1341, 1471, 1475, 1480, 1481, 1482, 1484, 1492 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/pane-save.test.tsx` | 31 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/search-dialog.test.tsx` | 13 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/sync-engine.test.ts` | 62, 133, 135 | 邮件文件夹或协议夹具 |
| `plugins/mail/test/tool-exposure.test.ts` | 164, 186, 211, 329, 330, 445, 448, 482, 687, 703, 748 | 邮件文件夹或协议夹具 |
| `plugins/ssh/src/ui/HomeWidget.tsx` | 19 | SSH 卡片圆点及样式归属 |
| `plugins/tasks/src/engine/dispatch.ts` | 52, 258, 1148 | 任务派遣回执 |
| `plugins/tasks/src/engine/index.ts` | 69, 820, 821, 825 | 任务派遣回执 |
| `plugins/tasks/src/engine/native-replies.ts` | 7, 84, 164, 268 | 任务派遣回执 |
| `plugins/tasks/src/engine/receipt-inbox.ts` | 75, 89 | 任务派遣回执 |
| `plugins/tasks/src/ui/TaskDispatchPanel.tsx` | 12 | 任务派遣回执 |
| `plugins/tasks/test/attention-fixture.ts` | 5, 39, 56, 59 | 任务派遣回执 |
| `plugins/tasks/test/persistence-http.test.ts` | 37, 1376, 1382, 1383, 2598, 2599 | 任务派遣回执 |
| `pnpm-lock.yaml` | 452, 454, 1264, 1266, 1400 | 锁文件，Lead 更新 |
| `scripts/css-ownership-exceptions.json` | 27 | SSH 卡片圆点及样式归属 |
| `tests/e2e/agents/hc08-integrated.spec.ts` | 216, 217, 218, 270, 271, 272, 273, 274, 275, 289, 300 | HomeCLI 未归类会话 |
| `tests/e2e/agents/homecli-machines.spec.ts` | 542, 543, 544, 582, 583, 584, 585, 1396, 1397, 1398, 1399, 1400, 1416, 1417, 1418 | HomeCLI 未归类会话 |
| `tests/e2e/helpers/mail-chain.ts` | 75 | 邮件文件夹或协议夹具 |
| `tests/e2e/packaged/packaged.spec.ts` | 457, 470 | 邮件文件夹或协议夹具 |
| `tests/e2e/perf.spec.ts` | 985, 986 | 邮件文件夹或协议夹具 |
| `tests/e2e/visual-audit.spec.ts` | 332, 333 | 邮件文件夹或协议夹具 |
| `tests/e2e/visual-audit.spec.ts` | 1639, 1640, 1675 | HomeCLI 未归类会话 |
| `tests/e2e/visual-stage3.spec.ts` | 607, 608, 609, 610 | HomeCLI 未归类会话 |
| `tests/e2e/workflows/a09-screen-pairs.spec.ts` | 477, 478 | 邮件文件夹或协议夹具 |
| `tests/e2e/workflows/automation-center.spec.ts` | 139, 174, 919 | 邮件文件夹或协议夹具 |
| `tests/e2e/workflows/automation-mail-chain.spec.ts` | 82, 105, 108, 109 | 邮件文件夹或协议夹具 |
| `tests/e2e/workflows/external-agent-desktop.spec.ts` | 11 | 任务派遣回执 |
| `tests/e2e/workflows/github-task-connector.spec.ts` | 11 | 任务派遣回执 |
| `tests/e2e/workflows/mail-ux10.spec.ts` | 12, 121 | 邮件文件夹或协议夹具 |
| `tests/e2e/workflows/mail.spec.ts` | 51, 184, 193, 201, 545, 749, 811, 863, 1049, 1051, 1305, 1315, 1316, 1540, 1549, 1550 | 邮件文件夹或协议夹具 |
| `tests/e2e/workflows/p7-domains.spec.ts` | 114, 115 | 邮件文件夹或协议夹具 |
| `tests/e2e/workflows/p7-shell.spec.ts` | 285 | 反向断言，旧入口不可用 |
| `tests/e2e/workflows/t3-ui-06-modules.spec.ts` | 84, 89 | 邮件文件夹或协议夹具 |
| `tests/e2e/workflows/task-journey.spec.ts` | 39, 945, 949, 952, 957, 1309, 1312, 1316 | 任务派遣回执 |
| `tests/e2e/workflows/ui09-touch-targets.spec.ts` | 491 | 邮件文件夹或协议夹具 |
| `tests/e2e/workflows/ux-matrix.spec.ts` | 438, 439 | 邮件文件夹或协议夹具 |
| `tests/e2e/workflows/workbench-pages.spec.ts` | 264, 265 | 邮件文件夹或协议夹具 |

## 本票删改清单

### 新增（4）

- `packages/contracts/src/kinds/comment.ts`
- `packages/workbench/src/shell/QuickActions.tsx`
- `skills/huhu-dev/assets/meeting-notes/huhu-plugin.json`
- `skills/huhu-dev/assets/meeting-notes/main.mjs`

### 删除（30）

- `packages/contracts/src/kinds/capture.ts`
- `packages/workbench/src/shell/QuickCapture.tsx`
- `plugins/inbox/huhu-plugin.json`
- `plugins/inbox/package.json`
- `plugins/inbox/src/engine/index.ts`
- `plugins/inbox/src/engine/service.ts`
- `plugins/inbox/src/shared/home-widget.ts`
- `plugins/inbox/src/shared/index.ts`
- `plugins/inbox/src/ui/archive-destination.ts`
- `plugins/inbox/src/ui/HomeWidget.tsx`
- `plugins/inbox/src/ui/i18n.ts`
- `plugins/inbox/src/ui/inbox.css`
- `plugins/inbox/src/ui/InboxModule.tsx`
- `plugins/inbox/src/ui/index.tsx`
- `plugins/inbox/src/ui/open-capture.ts`
- `plugins/inbox/test/inbox-actions.test.tsx`
- `plugins/inbox/test/inbox-image-origin.test.tsx`
- `plugins/inbox/test/inbox-navigation.test.tsx`
- `plugins/inbox/test/open-capture.test.ts`
- `plugins/inbox/test/service.test.ts`
- `plugins/inbox/tsconfig.json`
- `skills/huhu-dev/assets/meeting-inbox/huhu-plugin.json`
- `skills/huhu-dev/assets/meeting-inbox/main.mjs`
- `tests/e2e/helpers/inbox-selection-probe.ts`
- `tests/e2e/helpers/inbox-task.ts`
- `tests/e2e/knowledge/compact-inbox.spec.ts`
- `tests/e2e/workflows/inbox-long-list.spec.ts`
- `tests/e2e/workflows/inbox-selection-resize.spec.ts`
- `tests/e2e/workflows/inbox-u06.spec.ts`
- `tests/e2e/workflows/inbox-ux08.spec.ts`

### 修改（153）

- `apps/cli/src/main.ts`
- `apps/cli/test/cli.test.ts`
- `apps/desktop/electron.vite.config.ts`
- `apps/engine/package.json`
- `apps/engine/src/boot.ts`
- `apps/engine/test/capability-catalog.test.ts`
- `apps/engine/test/dashboard-recovery.test.ts`
- `apps/engine/test/engine.test.ts`
- `apps/engine/test/external-plugins.test.ts`
- `examples/plugins/quick-clip/huhu-plugin.json`
- `examples/plugins/quick-clip/main.mjs`
- `packages/contracts/src/archives.ts`
- `packages/contracts/src/home.ts`
- `packages/contracts/src/kinds/common.ts`
- `packages/contracts/src/kinds/index.ts`
- `packages/contracts/src/kinds/task.ts`
- `packages/contracts/src/public-host.ts`
- `packages/contracts/test/plugin-defaults.test.ts`
- `packages/contracts/test/public-host.test.ts`
- `packages/kernel/src/capabilities/health.ts`
- `packages/kernel/src/capabilities/vault.ts`
- `packages/kernel/src/event-log.ts`
- `packages/kernel/src/permissions.ts`
- `packages/kernel/test/builtin-plugin-defaults.test.ts`
- `packages/ui/src/components/control-motion.ts`
- `packages/ui/src/components/shared-element.ts`
- `packages/ui/src/components/ui.tsx`
- `packages/ui/src/index.ts`
- `packages/ui/src/styles/components/btn.css`
- `packages/ui/src/styles/components/control-motion.css`
- `packages/ui/src/styles/components/core.css`
- `packages/ui/src/styles/components/tw.css`
- `packages/ui/test/master-detail-pane.test.tsx`
- `packages/ui/test/shared-element.test.ts`
- `packages/vault/src/index/vault-index.ts`
- `packages/vault/src/semantic/repository.ts`
- `packages/vault/test/repository.test.ts`
- `packages/vault/test/vault-index.test.ts`
- `packages/workbench/src/command-palette/CommandPalette.tsx`
- `packages/workbench/src/engine-client/query.ts`
- `packages/workbench/src/home/dashboard.css`
- `packages/workbench/src/home/HomeQuickActions.tsx`
- `packages/workbench/src/i18n/zh-CN.ts`
- `packages/workbench/src/index.ts`
- `packages/workbench/src/launch/WorkbenchTourDialog.tsx`
- `packages/workbench/src/notifications/NotificationList.tsx`
- `packages/workbench/src/settings/StoragePage.tsx`
- `packages/workbench/src/settings/VaultPage.tsx`
- `packages/workbench/src/shell/AppShell.tsx`
- `packages/workbench/src/shell/shell.css`
- `packages/workbench/src/state/open-request.ts`
- `packages/workbench/src/task-automation-views.ts`
- `packages/workbench/test/app-shell-motion.test.tsx`
- `packages/workbench/test/dashboard-quick.test.tsx`
- `packages/workbench/test/palette.test.ts`
- `packages/workbench/test/system-delete-dialog.test.tsx`
- `packages/workbench/test/tour-entries.test.tsx`
- `packages/workbench/test/ui-store.test.ts`
- `packages/workbench/test/workbench-tour-dialog.test.tsx`
- `packages/workbench-app/package.json`
- `packages/workbench-app/src/workbench.tsx`
- `packages/workbench-app/test/workbench-plugin-filter.test.tsx`
- `plugins/automations/src/ui/index.tsx`
- `plugins/automations/src/ui/NewPlanDialog.tsx`
- `plugins/notes/src/engine/archives/capabilities.ts`
- `plugins/notes/src/engine/archives/service.ts`
- `plugins/notes/src/engine/index.ts`
- `plugins/notes/src/engine/service.ts`
- `plugins/notes/src/ui/NotesModule.tsx`
- `plugins/notes/src/ui/viewers/FileViewer.tsx`
- `plugins/notes/src/ui/viewers/ImageAndUnknown.tsx`
- `plugins/notes/src/ui/viewers/strings.ts`
- `plugins/notes/test/archives.test.ts`
- `plugins/notes/test/domain-exposure.engine.test.ts`
- `plugins/notes/test/image-view.test.tsx`
- `plugins/tasks/src/engine/index.ts`
- `plugins/tasks/src/ui/TaskDetail.tsx`
- `plugins/tasks/test/persistence-http.test.ts`
- `plugins/versioning/src/engine/sync.ts`
- `plugins/versioning/test/history.test.ts`
- `README.md`
- `scripts/check-css-classes.mjs`
- `scripts/check-ui-authors.mjs`
- `scripts/css-class-exceptions.json`
- `scripts/css-duplicates-baseline.json`
- `scripts/css-ownership-exceptions.json`
- `scripts/fixtures/ui-author.mjs`
- `scripts/measure-notes-startup.mjs`
- `scripts/trace-notes-startup.mjs`
- `scripts/ui-author-fixtures.test.mjs`
- `scripts/ui-author-policy.mjs`
- `scripts/ux-motion-compare.mjs`
- `skills/huhu-dev/agents/openai.yaml`
- `skills/huhu-dev/references/builtin-plugins.md`
- `skills/huhu-dev/references/external-commands.md`
- `skills/huhu-dev/references/install-and-test.md`
- `skills/huhu-dev/SKILL.md`
- `skills/huhu-guide/references/cli.md`
- `skills/huhu-guide/SKILL.md`
- `skills/README.md`
- `tests/e2e/a11y.spec.ts`
- `tests/e2e/helpers/ux-module-interruptions.ts`
- `tests/e2e/helpers/ux-module-keyflows.ts`
- `tests/e2e/helpers/ux-motion-journeys.ts`
- `tests/e2e/helpers/ux-motion-vault.ts`
- `tests/e2e/knowledge/compact-cost.spec.ts`
- `tests/e2e/knowledge/knowledge-correction.spec.ts`
- `tests/e2e/knowledge/layout-tab-menu.spec.ts`
- `tests/e2e/knowledge/system-deletion.spec.ts`
- `tests/e2e/motion-perf.spec.ts`
- `tests/e2e/packaged/packaged.spec.ts`
- `tests/e2e/perf.spec.ts`
- `tests/e2e/screenshots.spec.ts`
- `tests/e2e/shell.spec.ts`
- `tests/e2e/states.spec.ts`
- `tests/e2e/visual-audit.spec.ts`
- `tests/e2e/visual-stage1.spec.ts`
- `tests/e2e/workflows/acceptance.spec.ts`
- `tests/e2e/workflows/alignment-workbench.spec.ts`
- `tests/e2e/workflows/automation-center.spec.ts`
- `tests/e2e/workflows/automation-forms.spec.ts`
- `tests/e2e/workflows/automations-ux09.spec.ts`
- `tests/e2e/workflows/h5-navigation.spec.ts`
- `tests/e2e/workflows/lan-client-baseline.spec.ts`
- `tests/e2e/workflows/ledger.spec.ts`
- `tests/e2e/workflows/p7-knowledge.spec.ts`
- `tests/e2e/workflows/p7-shell.spec.ts`
- `tests/e2e/workflows/p7-web.spec.ts`
- `tests/e2e/workflows/plugin-center-layout.spec.ts`
- `tests/e2e/workflows/plugin-cold-start.spec.ts`
- `tests/e2e/workflows/t3-ui-06-modules.spec.ts`
- `tests/e2e/workflows/task-journey.spec.ts`
- `tests/e2e/workflows/tasks-motion-combo.spec.ts`
- `tests/e2e/workflows/u02-shell.spec.ts`
- `tests/e2e/workflows/u03-home.spec.ts`
- `tests/e2e/workflows/u04-notes.spec.ts`
- `tests/e2e/workflows/ui09-contributions.spec.ts`
- `tests/e2e/workflows/ui09-focus-token.spec.ts`
- `tests/e2e/workflows/ux-matrix.spec.ts`
- `tests/e2e/workflows/ux-module-inputs.spec.ts`
- `tests/e2e/workflows/ux-motion-budget.spec.ts`
- `tests/e2e/workflows/ux-motion-extra.spec.ts`
- `tests/e2e/workflows/ux-motion-foundation.spec.ts`
- `tests/e2e/workflows/ux-overlays.spec.ts`
- `tests/e2e/workflows/ux-shell-workbench.spec.ts`
- `tests/e2e/workflows/ux-system-settings.spec.ts`
- `tests/e2e/workflows/web-host.spec.ts`
- `tests/e2e/workflows/workbench-baseline.spec.ts`
- `tests/e2e/workflows/workbench-knowledge.spec.ts`
- `tests/e2e/workflows/workbench-pages.spec.ts`
- `tests/e2e/workflows/write-and-restore.spec.ts`
- `tests/visual/fixture.ts`
- `tests/visual/screens.ts`

## 开发资料附表

以下路径相对 .agents，按发布前快照列出命中行，便于和产品命中分开查阅。历史归档、调度任务和回执只作溯源，未改写。现行资料中需跟进的条目见「阻碍与接续」。


| ???? | ?? | ?? |
| --- | --- | --- |
| skills-hub/dev/archive/changes/implemented/architecture_2026-12-07-core-ui-plugin-contract/evidence.md | 19 | ???? |
| skills-hub/dev/archive/changes/implemented/architecture_2026-12-07-core-ui-plugin-contract/plan.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/architecture_2026-12-07-core-ui-plugin-contract/reuse.md | 30, 61, 69 | ???? |
| skills-hub/dev/archive/changes/implemented/architecture_2026-12-07-core-ui-plugin-contract/tasks/03-tasks-and-inbox.md | 11, 13, 15, 23 | ???? |
| skills-hub/dev/archive/changes/implemented/architecture_2026-12-07-core-ui-plugin-contract/tasks/08-author-checks-and-cutover.md | 13 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-18-issue2-closeout/verification/layout/g07-budget.md | 108, 112 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-18-issue2-closeout/verification/reopened/README.md | 29 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-18-issue2-closeout/verification/reopened/independent-review.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/audit.md | 12 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/brief.md | 13 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/decisions.md | 38 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U02-date-time.md | 24, 32 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U03-knowledge.md | 21, 32 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U07-automations.md | 29 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/plan.md | 22 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype-review.md | 35 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/app/mod-automations.js | 2, 91, 101 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/app/mod-extensions.js | 11, 18 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/app/mod-mail.js | 110, 119, 121 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/app/mod-showcase.js | 91 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/kit/primitives.js | 27 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/spec.md | 67, 97 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U03-knowledge.md | 7 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U07-automations.md | 7 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/audit.md | 40, 137 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md | 29, 44 | ???? |
| skills-hub/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P01-window-chrome-and-select.md | 14 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/README.md | 40 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/architecture.md | 145 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/data-model.md | 33, 124 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/decisions.md | 12, 44 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/design-system.md | 91 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/engineering.md | 38 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/evidences/W10-inbox.md | 1, 3 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/interfaces.md | 96, 97, 98, 153, 226 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/modules/inbox.md | 3, 24, 25, 34, 38 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/modules/plugins.md | 62 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/plan.md | 19 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/product.md | 26, 46 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/reuse.md | 112 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/spec.md | 28 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/tasks/W10-inbox.md | 3, 8, 10, 11, 20, 22 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/tasks/W16-plugins.md | 24 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/traceability.md | 29 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-archives-as-folder-notes/brief.md | 63, 70, 82 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-archives-as-folder-notes/plan.md | 13, 14, 52, 55, 86 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-archives-as-folder-notes/progress.md | 6 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-archives-as-folder-notes/spec.md | 154 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-brand-and-windows-installer/plan.md | 19 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-brand-and-windows-installer/progress.md | 16 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-task-issue-automation/brief.md | 96 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-task-issue-automation/s0-findings.md | 48 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-task-issue-automation/spec.md | 92, 134, 499, 500, 508, 519, 652, 676 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-task-issue-automation/tasks/T01a-task-model.md | 57, 66 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-13-task-issue-automation/tasks/T02-permissions.md | 20, 34, 35, 53, 62, 71, 77 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-design-system-completion/brief.md | 45 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-design-system-completion/progress.md | 69, 124, 125, 173 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-design-system-completion/spec.md | 75, 189 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-design-system-completion/tasks/02a-layering.md | 23 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-design-system-completion/tasks/03-ownership.md | 12 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/decisions.md | 127, 129, 130 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/design.md | 344 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/plan.md | 16, 17, 42, 48 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/progress.md | 16, 68 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/spec.md | 46, 77, 122 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/tasks/02-ok-editor-core.md | 8, 12, 29, 33, 44 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/verification/e0-source-survey.md | 94, 97 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/verification/s2/s2b-verification.md | 13 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/program.md | 208, 218 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/progress.md | 52 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/recovery/cleanup-branch-audit.json | 111 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/recovery/cleanup-refs-before.txt | 19 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/verification/linux-delivery-scope-f91a5515.md | 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/verification/linux-final-acceptance.md | 34, 84, 114, 161, 337 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/verification/non-ssh-completion-audit-5ea79f71.md | 22 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/verification/non-ssh-final-delivery.md | 13 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-10-widget-dashboard/prototype/dashboard.js | 10, 25, 206, 210, 243 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-10-widget-dashboard/prototype/index.html | 64 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-10-widget-dashboard/source.md | 50, 143 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-10-widget-dashboard/spec.md | 35, 45 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-10-widget-dashboard/tasks/W03-01-widget-catalog.md | 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-10-widget-dashboard/tasks/W05-03-capture-widget.md | 5, 9, 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-10-widget-dashboard/verification/W05-W06-linux.md | 19 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-5-task-automation/source.md | 114 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-6-unified-tools-web/evidences/G1.1-action-inventory.md | 20, 25, 26, 39, 47, 226, 228, 232, 233, 234, 235, 236, 237, 238, 239 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-6-unified-tools-web/evidences/G5a.3-inbox.md | 1, 3 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-6-unified-tools-web/plan.md | 26, 44, 63 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-6-unified-tools-web/source.md | 283, 456, 486, 524 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-6-unified-tools-web/spec.md | 32 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-6-unified-tools-web/tasks/G5a.3-inbox.md | 3, 7, 11, 22 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-6-unified-tools-web/tasks/G8.1-one-contract.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-6-unified-tools-web/verification/G-notes-inbox-guide-exposure-linux.md | 1, 3, 13, 14, 19 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/design.md | 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/evidences/S2.1-contacts.md | 23, 26 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/evidences/S3.2-gmail-history.md | 8, 9, 10, 11, 13, 22, 26 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/plan.md | 73 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/prototype-review.md | 15, 26 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/prototype/prototype.js | 78, 567, 619, 635 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/source.md | 125, 198, 272, 444, 498 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/spec.md | 3, 12 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/tasks/S1a.1-account-discovery.md | 23 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/tasks/S1a.2-first-message.md | 30 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/verification/S0.2-transport-probe.md | 7 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/verification/S1-workbench.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/verification/S1-workbench/workbench-renderer.test.ts | 159, 161, 170, 379, 484, 656, 699, 708, 919 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/verification/S3.1-S4.1-mail-oauth.md | 8 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/verification/S5-imap-refresh-and-notification.md | 7, 19 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/verification/S5.2-graph-classification-review.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/brief.md | 37, 45 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/004-f08.md | 9, 10 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/011-f21.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/017-hostui.md | 8 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/023-tw0.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/037-u1.md | 9, 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/055-ux12.md | 10 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/060-f04.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/061-f07.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/071-ux06.md | 9, 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/093-tw8.md | 8 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/evidences/134-sign.md | 55, 56, 210, 229 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/prototype-review-workbench.md | 20 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/prototype/automations/icons.js | 6 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/prototype/ledger/icons.js | 6 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/prototype/mcp/icons.js | 6 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/prototype/workbench/icons.js | 6 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/prototype/workbench/prototype.js | 9, 13, 14 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/prototype/workbench/workflow.js | 243, 259, 262, 278, 346, 356, 361, 363 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/tasks/004-f08.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/tasks/017-hostui.md | 7 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/tasks/037-u1.md | 7 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/tasks/061-f07.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/tasks/071-ux06.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/tasks/093-tw8.md | 23, 24 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/tasks/113-j02.md | 7 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/tasks/122-j11.md | 7 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/prototype/kit/primitives.js | 27 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/prototype/util.js | 77 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidences/10-cutover.md | 16, 45, 77 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/prototype/kit/primitives.js | 27 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype/kit/primitives.js | 27 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/baseline.md | 13 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidence.md | 12 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/04-next-workspace.md | 16 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/06-folders-and-batch.md | 15 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/09-external-entry.md | 11, 13, 19 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/10-integrated-acceptance.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/plan.md | 57 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype-review.md | 36 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/actions.js | 609, 610, 636, 697 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js | 507 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/icons.js | 50 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md | 42, 67, 92, 94 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/07-dispatch-admission.md | 22 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/09-external-entry.md | 3, 12, 18 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/10-integrated-acceptance.md | 16 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md | 30 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidence.md | 7 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/02-inbox-navigation.md | 3, 12, 13, 14, 18, 19, 23 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/03-inbox-actions.md | 3, 8, 12, 13, 18, 24 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/04-photo.md | 8 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/11-integration.md | 20 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/plan.md | 8, 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype-review.md | 11, 14, 16, 17 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/icons.js | 15 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/inbox.js | 26, 27, 32, 57, 101, 106, 111, 120, 128, 131, 133, 137, 211, 215 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/index.html | 13, 37, 38, 39 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/library.js | 36, 44, 59, 61, 62 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/review.js | 4, 33, 38 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/setup.js | 5 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/views.css | 1, 2, 36, 37, 38 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/workbench.js | 7, 15, 117, 119, 121 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/reuse.md | 10 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md | 9, 18, 20, 27, 36, 38, 47, 51, 55, 59, 60 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/02-inbox-navigation.md | 3, 9, 11, 15 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/03-inbox-actions.md | 3, 7, 9, 11, 15 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/08-notes.md | 7, 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/09-mail-automations-ledger-safe.md | 7, 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/10-ssh-homecli-system.md | 7, 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js | 347, 386, 596, 597, 659, 666, 904, 921 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/index.html | 152 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/model.js | 234, 341 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js | 83, 204, 214, 215, 354, 355 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md | 77 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/04-external-sessions.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/evidences/06-module-adoption-and-standards.md | 10, 12 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/plan.md | 61 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype/icons.js | 55 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype/model.js | 14, 25 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype/registry.js | 6, 85, 86, 87, 117 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype/views.js | 256, 329, 331 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/research.md | 59, 138, 139, 140, 170, 255 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/source/issue-22.json | 8 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/source/issue-22.md | 70, 105 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md | 22 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/06-module-adoption-and-standards.md | 5, 9, 18, 23, 30, 31 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md | 191 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/plan.md | 52 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/prototype-review.md | 27, 37 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/prototype/icons.js | 6 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/prototype/model.js | 13, 50, 120, 121 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/prototype/workbench.js | 1, 5, 41, 396, 408, 417, 418, 420, 426, 427, 430, 436, 446 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/research.md | 75, 86 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/source/issue-21.json | 8 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/source/issue-21.md | 354, 548 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/spec.md | 99, 101, 158 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/09-deep-links-and-h5.md | 20, 25 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/decisions.md | 112 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/evidences/05-mail-chain.md | 15 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/plan.md | 80 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/prototype/assets/icons.js | 16 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/prototype/model.js | 79, 88, 99, 133 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/prototype/workbench.js | 84 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/research.md | 9, 96 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/spec.md | 36, 91 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/tasks/06-remaining-consumers.md | 16 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md | 52, 56 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/07-fixtures-and-e2e-regression.md | 12, 17 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/prototype/index.html | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/prototype/plugins.js | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/research.md | 76, 113, 132, 136 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/spec.md | 28 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/tasks/01-manifest-default-contract.md | 13, 18 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/brief.md | 20, 51 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/decisions.md | 8, 92 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/design.md | 40, 121, 133 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/evidence.md | 24 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md | 3, 105, 123 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/guide.md | 94 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/plan.md | 34, 52, 83 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/prototype-review.md | 35, 45 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/prototype/app.js | 18, 103, 109, 236, 240, 242 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/prototype/icons.js | 55 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/prototype/state.js | 144, 145, 146, 147, 148, 149 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/prototype/views-core.js | 2, 254, 296, 310, 1043, 1047, 1048, 1049, 1052, 1060, 1061, 1065, 1068, 1069, 1078, 1080, 1099, 1113, 1114, 1115, 1122, 1125, 1139, 1140, 1143, 1145, 1149, 1150, 1151, 1152, 1155, 1157, 1158, 1159, 1162, 1163, 1164, 1166, 1167, 1168, 1171, 1172, 1177, 1178, 1185, 1190, 1191, 1203, 1208, 1209, 1221, 1232, 1236, 1237, 1244, 1251, 1252, 1253, 1263 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/research.md | 22, 49, 76, 87, 94, 135, 141, 143, 144, 146, 148 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/spec.md | 84, 122, 157 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/08-inbox-ux-and-state-motion.md | 1, 3, 4, 5, 7, 9, 10, 11, 12, 16, 18, 20, 30 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/12-integrated-verification-gpt-review-and-release.md | 6 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/audit.md | 41, 42 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/brief.md | 46 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/design.md | 164 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/evidence.md | 12 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/evidences/06-inbox.md | 5, 11, 17, 21, 25, 35, 43, 49, 53, 57 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/evidences/15-system.md | 15 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/evidences/17-integration.md | 47, 146, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 456 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/plan.md | 45 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype-review.md | 25, 73 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/README.md | 16, 75 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/css/modules.css | 352, 374, 378 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/index.html | 42 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/core/commands.js | 6, 25, 71, 76, 77, 100, 248 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/core/controls.js | 84 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/core/state.js | 8, 24, 190, 284 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/icons.js | 90 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/plugins/archives.js | 154 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/plugins/inbox.js | 37, 40, 41, 43, 45, 47, 52, 55, 73, 74, 88, 90, 95, 100, 101, 117, 121, 127, 133, 137, 142, 146, 156, 163, 176, 212, 222, 225, 239, 258, 269, 270, 271 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/plugins/notes.js | 101 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/plugins/plugin-center.js | 7 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/plugins/tasks.js | 27 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/review/catalog.js | 10, 67, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 322 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/review/scenes.js | 87, 112 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/review/tools.js | 306 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/js/workbench/cards.js | 11, 41, 48, 112, 116, 117, 119 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/reuse.md | 46 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/screens.md | 25, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 478 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/spec.md | 47, 80, 94 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/tasks/06-inbox.md | 11, 15, 17, 21, 28 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/tasks/17-integration.md | 9 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-15-vault-workbench-feedback/baseline.md | 12 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-15-vault-workbench-feedback/evidence.md | 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-15-vault-workbench-feedback/evidences/03-inbox-comments.md | 3, 7, 11 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-15-vault-workbench-feedback/evidences/05-explorer.md | 13 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-15-vault-workbench-feedback/plan.md | 13 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-15-vault-workbench-feedback/retrospective.md | 7 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-15-vault-workbench-feedback/spec.md | 16 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-15-vault-workbench-feedback/tasks/03-inbox-comments.md | 3, 11, 15, 19, 20 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md | 12 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md | 60, 61, 138, 140 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/handoff.md | 39, 43, 78, 80 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/program.md | 118, 199, 216, 304 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/review.md | 49 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-13-program-system-alignment/evidences/02-workbench.md | 3, 7, 8, 9, 22 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-13-program-system-alignment/plan.md | 25 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-13-program-system-alignment/program.md | 117, 119 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-13-program-system-alignment/source/windows-e2e.tsv | 35, 36, 340, 341, 455, 507, 543, 727, 738, 749, 760, 792 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-13-program-system-alignment/source/windows-unit-skips.tsv | 123, 124, 129 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-13-program-system-alignment/spec.md | 26, 28 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-13-program-system-alignment/tasks/02-workbench.md | 7, 9, 10 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-13-seven-integrated-verification/evidences/01-web.md | 16, 24, 26, 110 | ???? |
| skills-hub/dev/archive/changes/implemented/process_2026-12-13-seven-integrated-verification/evidences/02-traces.md | 61, 72, 92, 103 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/audit.md | 16, 18 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/boundaries.md | 12, 34, 35, 39 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/decisions.md | 8, 14 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidence.md | 19 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/05-inbox-conversion.md | 5, 7, 9, 13, 15 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/invariants.md | 19, 31, 51, 55 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/measurement.md | 49 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/plan.md | 13 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/scheduling-audit.md | 51 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/spec.md | 16 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/tasks/05-inbox-conversion.md | 9, 12, 14 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/tasks/11-tasks.md | 12 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/tasks/21-integration.md | 8 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-02-bundled-agent-skills/design.md | 31 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-08-whole-system-performance/coordination.md | 13 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-08-whole-system-performance/research/2026-12-12.md | 49 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-08-whole-system-performance/source/assessment.md | 161, 192 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-08-whole-system-performance/source/github-issue.md | 49 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-08-whole-system-performance/spec.md | 15 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-08-whole-system-performance/tasks/08-terminal-ssh-and-automation.md | 21 | ???? |
| skills-hub/dev/archive/changes/implemented/refactor_2026-12-08-whole-system-performance/validation.md | 37, 65, 106 | ???? |
| skills-hub/dev/archive/changes/rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/coordination.md | 7, 13 | ???? |
| skills-hub/dev/archive/changes/rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/orca-parity.md | 30 | ???? |
| skills-hub/dev/archive/changes/rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/tasks/01-bot-home-and-identity.md | 7 | ???? |
| skills-hub/dev/archive/changes/rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/tools.md | 16 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md | 24, 54, 58, 61, 62, 63, 64, 66, 99 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/brief.md | 32 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/decisions.md | 18 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/plan.md | 18, 62, 100 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/source/feedback-index.md | 27 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md | 24, 43 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/02-create.md | 3, 12, 16, 23 | ???? |
| skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/16-mail.md | 23 | ???? |
| skills-hub/dev/notes/context/design-system.md | 24 | ??????? |
| skills-hub/dev/notes/context/tasks-and-automations.md | 14 | ???? |
| skills-hub/dev/notes/context/tasks-and-automations.md | 3 | ??????? |
| skills-hub/dev/notes/context/workbench.md | 64 | Graph ?? |
| skills-hub/tools/herdr-core/2026-11-19-huhu-prototypes-and-slices/t14/report01.md | 30 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t11x/report01.md | 14, 21, 22 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t11x/task01.md | 4 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t135/evidence-task02/original-main-config.mjs | 15 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t13x/report05.md | 16 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t17c/report01.md | 7, 17 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t17c/report09.md | 26 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t17c/report14.md | 25 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t17c/report15.md | 15 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t17c/report16.md | 23, 27, 30 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t187/report01.md | 25 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t19m/evidence-task01/timed.cjs | 234, 235 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t1c/report03.md | 52 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t4z/evidence-task09/probes.ps1 | 16, 19, 20, 35, 73, 76, 79, 104, 105, 110, 118, 122, 141 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t4z/report06.md | 37 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t4z/report09.md | 11, 19, 20, 28 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t4z/task09.md | 4 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t54/report05.md | 13, 24, 26, 28, 32, 41, 68 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t54/task05.md | 5 | ???? |
| skills-hub/tools/herdr-core/2026-11-20-huhu-issues-3-10-implementation/t9k/report01.md | 17, 28 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10/task01.md | 26 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10b/report01.md | 25, 35 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10c/report01.md | 16, 20, 38 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10c/task01.md | 5 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10d/report01.md | 8, 27 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10g/report01.md | 11, 17 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10g/task01.md | 5 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10j/report01.md | 10, 16 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10j/task01.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10n/report01.md | 40 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10q/report01.md | 7, 8, 9, 18, 24 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10q/task01.md | 8 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10w/report01.md | 13, 32, 33 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10w/task01.md | 2 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10x/report01.md | 7, 14, 19 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t10x/task01.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t117/report01.md | 7, 9, 15, 21 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t117/task01.md | 2 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t11f/report01.md | 7, 8 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t120/report01.md | 9, 17 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t125/report01.md | 3, 11, 18, 19, 26, 36 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t12f/task01.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t142/report01.md | 10 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t15p/report01.md | 54 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t175/report01.md | 11, 41, 45, 73 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t175/task01.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t176/report01.md | 11 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t176/task24.md | 4 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t178/task07.md | 2 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t17c/report01.md | 10, 11, 12, 17 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t17c/report02.md | 17 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t17c/report09.md | 9, 33 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t17c/report17.md | 29 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t19/report01.md | 261, 294, 296, 298, 302, 303, 304, 305, 306, 307, 581, 598, 621, 635 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t27/report01.md | 1, 12, 18, 19, 20, 21, 50, 51, 52, 53, 54, 55, 66, 77, 78, 93 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t27/task01.md | 1, 14, 25, 31, 33 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t2q/task01.md | 23 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t2r/report01.md | 75 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t2r/task01.md | 23 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t2y/task01.md | 23 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t30/task01.md | 23 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t32/report01.md | 23, 57 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t32/task01.md | 24 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t4t/report07.md | 23, 33 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t4t/report08.md | 18, 26 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t4t/task08.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t4v/report03.md | 33 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t5h/report06.md | 19, 21, 30, 35, 37, 49, 51, 55, 68 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t5h/report07.md | 48 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t7/report01.md | 257, 395, 408, 440 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/t9/report01.md | 149, 269, 328, 338 | ???? |
| skills-hub/tools/herdr-core/2026-11-21-huhu-issues-3-10-linux/topic.md | 50, 127 | ???? |
| skills-hub/tools/herdr-core/2026-11-23-huhu-closeout-release/t1d4/report01.md | 26 | ???? |
| skills-hub/tools/herdr-core/2026-11-23-huhu-closeout-release/t1d5/report01.md | 16, 20, 32 | ???? |
| skills-hub/tools/herdr-core/2026-11-23-huhu-closeout-release/t1d5/report02.md | 16 | ???? |
| skills-hub/tools/herdr-core/2026-11-23-huhu-closeout-release/t1d5/task01.md | 4 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1hs/report03.md | 17, 22, 47 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1hs/report07.md | 23, 27 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1hs/report08.md | 36 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1hs/report11.md | 19 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1hs/task07.md | 18 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1ht/report02.md | 25, 28, 29, 33, 38, 44 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1ht/report03.md | 26, 39 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1ht/report04.md | 34, 51, 55 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1ht/report05.md | 27, 29, 40 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1rb/report03.md | 31, 32, 38, 40, 41, 42, 72, 79, 80, 81 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1s2/report01.md | 33 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1td/report02.md | 28 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1td/task02.md | 51 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1tw/report01.md | 31 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1tw/report03.md | 23 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1tw/report07.md | 25, 26, 27, 28 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1tw/task03.md | 50 | ???? |
| skills-hub/tools/herdr-core/2026-11-24-issue-inventory/t1yy/report01.md | 27, 39 | ???? |
| skills-hub/tools/herdr-core/2026-11-30-workbench-wave/t241/report01.md | 13, 17, 26 | ???? |
| skills-hub/tools/herdr-core/2026-11-30-workbench-wave/t241/report02.md | 23, 34 | ???? |
| skills-hub/tools/herdr-core/2026-11-30-workbench-wave/t241/report03.md | 32 | ???? |
| skills-hub/tools/herdr-core/2026-11-30-workbench-wave/t241/task02.md | 21 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md | 34, 47, 64, 130, 164 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/task01.md | 34 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-v001-ux-fixes-change/t24s/task01.md | 49 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-v001-workbench-completion/t24w/report01.md | 22, 46, 59 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-v001-workbench-completion/t24x/task01.md | 28, 32 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-v001-workbench-completion/t251/report01.md | 39 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-workbench-prototype-fidelity/t24c/report01.md | 20 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-workbench-prototype-fidelity/t24c/task01.md | 47, 71 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-workbench-prototype-fidelity/t24d/task01.md | 93 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-workbench-prototype-fidelity/t24f/task01.md | 86 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-workbench-prototype-fidelity/t24g/task01.md | 77 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-workbench-prototype-fidelity/t24h/report01.md | 36 | ???? |
| skills-hub/tools/herdr-core/2026-12-01-workbench-prototype-fidelity/t24h/task01.md | 12 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-release-002-archive-reflect/t25s/task01.md | 16 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report01.md | 18 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report02.md | 22 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report05.md | 10, 42, 60 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/task02.md | 56 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/task05.md | 15, 21, 23 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report02.md | 9, 15, 21, 32, 93, 95, 96, 105, 107, 116, 120, 121, 123, 133, 140 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report03.md | 9, 19, 27, 80, 98, 99, 101, 104, 105, 109, 117, 122, 140 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report05.md | 18, 19, 21, 22, 23, 30, 31, 34, 35, 56, 57, 59, 61, 64, 108, 109, 110, 111, 121, 125, 126 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/task02.md | 9, 10, 17, 18, 20, 27, 33, 39, 47, 48, 51 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/task03.md | 9, 10, 16, 17, 21, 52, 59, 60, 63 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/task05.md | 17, 18, 19, 20, 25, 26, 36, 37 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report02.md | 17, 104 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report03.md | 17, 30, 136, 151 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/task02.md | 53 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/task03.md | 50 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report01.md | 7, 45 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report02.md | 7, 8, 9, 10, 11, 12, 20, 21, 26, 36, 37 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/task02.md | 14, 20 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report01.md | 43, 56 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/task01.md | 20 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26b/report01.md | 56 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26q/report01.md | 10, 11, 12, 26, 35 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26q/task01.md | 41, 47, 53, 58, 60 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26r/report01.md | 32 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26r/task01.md | 32, 33 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26s/report01.md | 16, 22, 45, 48 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26s/task01.md | 32, 33, 34, 35, 36 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report01.md | 11, 26 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report03.md | 22, 30, 31, 36, 37, 38, 49 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report04.md | 12, 13, 14, 15, 16, 26, 27, 28, 37, 39 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report05.md | 13, 14, 16, 19, 24, 25, 31, 32, 33, 42, 43 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report06.md | 5, 11, 12, 18, 19, 25, 26, 27, 32, 41 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report07.md | 12, 16, 22, 23, 24, 35, 36, 41 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report08.md | 1, 10, 11, 26, 35 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report09.md | 10, 11, 17, 18, 19 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/task01.md | 14, 18 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/task03.md | 9, 13, 15, 19 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/task04.md | 5, 11, 12, 15, 16 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/task05.md | 3, 5 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/task06.md | 3, 4 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/task07.md | 6 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/task08.md | 1, 6, 7 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report01.md | 18, 34, 38 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md | 23, 24, 25, 31, 65 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report05.md | 14 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report06.md | 14, 15, 27 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report09.md | 13 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report10.md | 10, 19 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/task01.md | 14, 21 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/task04.md | 5 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/task07.md | 1, 5 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/task09.md | 6 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/task10.md | 5 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report01.md | 14, 32 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report03.md | 12, 24 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report06.md | 37 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/task01.md | 18, 20 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/task03.md | 5, 7 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/task04.md | 5 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/task01.md | 5 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t280/report01.md | 12, 14, 15, 18, 34 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t280/report02.md | 23 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t280/task01.md | 24 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t280/task02.md | 7 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t296/report01.md | 53, 59, 60, 62, 78, 113 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t296/task01.md | 5 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t297/report01.md | 26 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t299/report01.md | 33 | ???? |
| skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t29b/report01.md | 28, 31, 32 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task07.md | 20 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c1/task04.md | 24 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c1/task06.md | 25 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c2/report03.md | 21, 48, 53, 58 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report04.md | 18 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report05.md | 22, 24, 45 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report06.md | 19, 31 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task04.md | 16 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task05.md | 15 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task06.md | 16 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report05.md | 17 | ???? |
| skills-hub/tools/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task05.md | 12 | ???? |
| skills-hub/tools/herdr-core/2026-12-05-four-issue-delivery/t2cx/report02.md | 17, 29 | ???? |
| skills-hub/tools/herdr-core/2026-12-05-four-issue-delivery/t2d6/report01.md | 51 | ???? |
| skills-hub/tools/herdr-core/2026-12-05-issues-21-24-25-docs/t2cd/task01.md | 39 | ???? |
| skills-hub/tools/herdr-core/2026-12-05-issues-21-24-25-docs/t2ch/task01.md | 42 | ???? |
| skills-hub/tools/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md | 61 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dh/report02.md | 7 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dq/report02.md | 8 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dv/report04.md | 15 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dw/report01.md | 14 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dw/report03.md | 8, 21 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dw/report06.md | 3, 8, 9, 16, 18, 22, 23, 24, 30, 36, 42, 51 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dw/report07.md | 7 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dw/report08.md | 3, 8, 16, 29, 30, 31, 46 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dw/task05.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dw/task06.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dw/task08.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2dx/report13.md | 11, 12 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f4/report07.md | 16 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f4/report10.md | 1, 3, 9, 15, 22, 24, 25 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f4/task07.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f4/task08.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f4/task10.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f5/report04.md | 11 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f5/report10.md | 17 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f5/report11.md | 29 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f5/task10.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f5/task11.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f6/report01.md | 12, 29 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f6/report02.md | 23 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f6/report03.md | 21 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f6/report04.md | 9, 23 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f6/report05.md | 3, 16, 20, 37, 38, 41 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f6/task05.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f7/task01.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f8/task01.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f9/report01.md | 63, 67 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f9/report02.md | 5, 13, 14, 21 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f9/report03.md | 7 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f9/task01.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f9/task02.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2f9/task03.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2gg/task01.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2gr/task01.md | 3 | ???? |
| skills-hub/tools/herdr-core/2026-12-10-seven-change-release/t2h2/report02.md | 5, 37, 41 | ???? |
| skills-hub/tools/herdr-core/2026-12-12-seven-independent-review/t2k4/report01.md | 85, 129, 230, 251 | ???? |
| skills-hub/tools/herdr-core/2026-12-12-seven-independent-review/t2k5/report01.md | 49, 54 | ???? |
| skills-hub/tools/herdr-core/2026-12-12-seven-independent-review/t2n3/report01.md | 84, 98, 292, 374 | ???? |
| skills-hub/tools/herdr-core/2026-12-12-seven-independent-review/t2pj/report01.md | 37 | ???? |
| skills-hub/tools/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md | 97 | ???? |
| skills-hub/tools/herdr-core/2026-12-13-alignment/t2rn/report01.md | 51 | ???? |
| skills-hub/tools/herdr-core/2026-12-13-alignment/t2rn/report02.md | 31 | ???? |
| skills-hub/tools/herdr-core/2026-12-13-alignment/t2rn/task03.md | 19 | ???? |
| skills-hub/tools/herdr-core/2026-12-13-alignment/t2s3/report01.md | 15, 16, 18, 33 | ???? |
| skills-hub/tools/herdr-core/2026-12-13-alignment/t2s3/task01.md | 19 | ???? |
| skills-hub/tools/herdr-core/2026-12-13-alignment/t2s9/report01.md | 28, 55 | ???? |
| skills-hub/tools/herdr-core/2026-12-13-alignment/t2s9/task01.md | 19 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1d7/report04.md | 8, 16, 17, 19, 23, 24, 25, 26, 27, 28, 29, 44, 55, 56, 57, 58, 59, 60, 61, 62, 63, 76 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1d7/report05.md | 8, 17, 18, 25, 26, 27, 28, 29, 30, 35, 53, 55, 56, 61, 63, 64, 65, 66, 72 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1d7/report07.md | 8, 25, 32, 36, 40, 41, 67, 68, 70, 75 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1d7/task04.md | 4 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1d7/task05.md | 4 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1d7/task07.md | 4 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1d9/report02.md | 19, 48, 56 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1db/report03.md | 8, 15, 21 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1dg/report03.md | 20, 27, 34, 68 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1dp/report01.md | 56 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1dz/report01.md | 8, 38, 39, 48, 73, 74, 80 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1dz/task01.md | 4 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1ff/report01.md | 73, 123 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1fh/report01.md | 26, 27, 44, 56, 75, 76 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1fh/task01.md | 4 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1fj/report01.md | 38, 46 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1fm/report01.md | 60 | ???? |
| skills-hub/tools/herdr-core/2026-12-14-alignment-win/t1fn/report02.md | 19, 49, 70, 76 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g1/task01.md | 52 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g1/task03.md | 1, 13, 20, 31, 32, 34, 35, 37, 38, 39, 40, 41, 43, 44, 46, 47, 48, 52, 57, 59, 61, 70 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g2/task02.md | 47 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g2/task03.md | 58 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g3/report02.md | 36, 39, 45 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g3/task02.md | 13, 20, 33, 52 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g3/task03.md | 36, 67 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g4/report01.md | 16 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g4/task01.md | 35 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g4/task02.md | 57 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g5/report01.md | 16 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g5/task01.md | 32, 54 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g5/task02.md | 38, 49 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-workbench-ux-overhaul/t1g0/report01.md | 23 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-workbench-ux-overhaul/t1g0/task01.md | 54, 55, 108 | ???? |
| skills-hub/tools/herdr-core/2026-12-16-workbench-ux-overhaul/topic.md | 10 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/lead-final.sh | 45 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/rest/report01.md | 22 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/review/report01.md | 70, 72, 77 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/review/report02.md | 97 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/w4-pA/report09.md | 17 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/w4-pA/task09.md | 10 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/w4-pC/task02.md | 21, 32 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/w4-pE/report01.md | 85 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/w4-pG/report03.md | 79, 80 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/w4-pG/task03.md | 6 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/w4-pJ/report01.md | 34 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/w4-pP/task01.md | 3, 13, 19 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/w4-pQ/report01.md | 134 | ???? |
| skills-hub/tools/herdr/2026-11-18-issue2-closeout/w5-p3/report01.md | 39, 41, 42, 45, 51, 52, 56 | ???? |
| skills/dev-formal-verify-huhu-domains/SKILL.md | 17 | ?????? |
| skills/dev-formal-verify-huhu-domains/task-invariants.mjs | 325, 441, 442, 474, 593, 601 | ?????? |
| skills/tools-doctor/assets/navigation/home.md | 22 | ???? |
| skills/zh-modern-web-guidance/guides/ui-behaviors/swipe-to-remove.md | 23 | Web ?? |
| skills/zh-modern-web-guidance/guides/ui-components/stack-drill-down.md | 61, 582, 586 | Web ?? |

## Lead 验收

- 验收结论：accepted（2026-12-16）
- Lead 收口与修复：使用本机 `pnpm.exe` 完成 `pnpm-lock.yaml` 更新与 `--frozen-lockfile` 26 工作区链接（0 处 inbox 残留）；清理孤立 `readConvertedTaskId`、桌面测试标题与示例库欢迎页；在 `FloatingActionMenu.tsx` 补齐 Popover API 特性检测（无 `showPopover` 环境回退至普通固定弹层，修复键盘方向键聚焦）；修正 `builtin-plugin-defaults.test.ts` 的 `mcp: true` 断言。
- 定向单测验证：`apps/engine/test/public-host.test.ts`（1/1）、`packages/workbench/test/dashboard-quick.test.tsx`（4/4）、`packages/kernel/test/builtin-plugin-defaults.test.ts`（1/1）全部通过。
