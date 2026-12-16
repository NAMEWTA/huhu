# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g4（codex-impl-d，Windows 本机全局 hc 0.1.23）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\report01.md
- 业务票 — [16 邮件](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/16-mail.md)、[17 账本](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/17-ledger.md)
- 业务验收报告 — 由 Lead 在对应 Change 的 evidences/16-mail.md 和 evidences/17-ledger.md 登记。
- 执行结果 — done（限定写入范围内已完成，待 Lead 验收）

## 成果与运行指针

工作目录为 D:\Document\code\huhu，基线 93ad02760b728577cff26bc57c62679968165d89。工作区变更见 git diff -- plugins/mail plugins/ledger，未提交，未改动其他业务目录或清单。

- 邮件 12 处。8 处复用 Disclosure，含来信引用、服务器与设置。配置指南使用 AnchoredPopover，地址与主题、定时发送使用可展开的属性行。计划接入 ScheduleSummary 和原有计划编辑及提交契约。发件箱移除技术详情，按失败阶段提示并保留指定收件人重试。邮件列表、搜索及投递时间使用 formatVaultInstant。未改 IMAP INBOX、来信数据或传输逻辑。
- 账本 10 处。8 处复用 Disclosure，保留可聚焦的数据表、评分规则，失败期次和重试始终可见。更多筛选用锚定浮层并回显计数。普通流水筛选保存在当前账本页面会话内，与总览及账户下钻条件分开，不写入磁盘。导入直接显示来源时区并说明其与业务日的区别。保留最小单位金额运算与纯日期，收敛两模块字号。
- 已执行 Modern Web Guidance 的 search 与 retrieve，复核了键盘焦点、表格语义、表单、浮层及字号。
- 终端静态观察 — git diff --check -- plugins/mail plugins/ledger 通过。git grep 基线与工作区逐文件对照，邮件原生 details 12 → 0，账本 10 → 0。两模块各 8 个 Disclosure，未发现旧 summary 控件或 HTMLDetailsElement 残留。无单独运行附件。

## 未运行的验证

依派发单，未运行 Vitest、typecheck、lint、build、E2E、截图或桌面交互。未向真实地址发送邮件。以下交由 Lead 串行验收。

- 新增或调整断言 — plugins/mail/test/account-dialog.test.tsx、plugins/mail/test/pane-save.test.tsx、plugins/mail/test/search-dialog.test.tsx、plugins/ledger/test/motion-adoption.test.tsx。覆盖配置错误定位与 Esc、失败重试、草稿与定时发送、引用与库时间、筛选恢复、报表键盘访问、业务日和失败期次。
- 业务票其他入口 — plugins/mail/test/outbox-engine.test.ts、plugins/ledger/test/report-charts.test.ts、plugins/ledger/test/reports-engine.test.ts。来源时区另可核对 plugins/ledger/test/homibook-migration.test.ts。

## 阻碍与接续

插件内无阻碍。派发单严格限定仅写 plugins/mail/** 和 plugins/ledger/**，以下跨目录工作留给 Lead 或对应写入者。

- 在 tests/e2e/workflows/mail-ux10.spec.ts 补「邮件高级设置与失败发送保留输入」，在 ledger-ux10.spec.ts 补「报表展开对应数据并保留记账日」。按业务票核对浅深色、宽窄屏、键盘、减少动画及设备英文时的库时间。
- 现有 tests/e2e/workflows/mail.spec.ts 第 297、485 行仍查找技术详情，ledger.spec.ts 第 2065 行仍查找 summary，ledger-ux10.spec.ts 第 57 行仍在模块内查找已移入浮层的最小金额。需按新入口更新选择器和预期。
- 同步开发资料 notes/context/workbench.md、notes/context/ledger.md 及导航。此回执不替代业务验收报告。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- 定向单测验证：`plugins/mail/test/account-dialog.test.tsx`（23/23）、`plugins/ledger/test/motion-adoption.test.tsx`（22/22）全部通过。
- 接续登记：范围外 E2E 规格（`mail.spec.ts`、`ledger.spec.ts`、`ledger-ux10.spec.ts`、`mail-ux10.spec.ts`）与 `notes/context/{workbench,ledger}.md` 纳入收口批次处理。
