# 开发交付与归档

公共控件、专业绘图边界、作者检查和插件贡献验证已接入，覆盖触控、焦点、输入法和专业界面。

- [复核前候选 6b67391ec](https://github.com/NAMEWTA/huhu/commit/6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d)。目标分支 `batch/seven-validated-patch`。2026-12-13 用户明确由本人后续决定合入 main 与正式发布。本轮按开发范围归档，版本文件中的 0.0.4 为候选号。
- [开发认证与六项修复](../process_2026-12-05-program-issues-21-24-25/review-closure.md)。
- [独立 GPT 6.3 Astra xhigh 开发复核](../../../../../system/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md)。分票记录保留当时的过程状态，复核发现及后续结论以本页和批次结果为准。
- [复杂验证](../../../../changes/2026-12-13-seven-integrated-verification/plan.md)独立安排。Web 1280 动效预算未通过。未做人工手操。A01 第二台实体电脑与 G05 Android Chrome、iPhone Safari 真机证据当版豁免，同机独立网络与 Chromium 仿真均单列。
- 归档到 `architecture_2026-12-07-core-ui-plugin-contract`。

[批次实测、失败、复验与未运行项](../process_2026-12-05-program-issues-21-24-25/evidence.md)。

## 分票记录

| 验收票 | 开发记录 |
| --- | --- |
| [UI01 · 在三个页面复用同一控件契约](tasks/01-public-controls-and-author-contract.md) | [实施证据](evidences/01-public-controls-and-author-contract.md) |
| [UI02 · 用同一套菜单、浮层和反馈完成一次操作](tasks/02-menus-feedback-and-focus.md) | [实施证据](evidences/02-menus-feedback-and-focus.md) |
| [UI03 · 任务快速添加、分类与收件箱操作](tasks/03-tasks-and-inbox.md) | [实施证据](evidences/03-tasks-and-inbox.md) |
| [UI04 · 邮件分栏与账本的图表、表格共用外观](tasks/04-mail-and-ledger.md) | [实施证据](evidences/04-mail-and-ledger.md) |
| [UI05 · 知识文档编辑与版本差异保留内容语义](tasks/05-notes-and-versioning.md) | [实施证据](evidences/05-notes-and-versioning.md) |
| [UI06 · 终端、连接与保险箱共用外围控件](tasks/06-homecli-ssh-and-safe.md) | [实施证据](evidences/06-homecli-ssh-and-safe.md) |
| [UI07 · 桌面与浏览器挂载同一套壳层、设置与自动化控件](tasks/07-shell-settings-and-automations.md) | [实施证据](evidences/07-shell-settings-and-automations.md) |
| [UI08 · 使插件作者在提交前得到准确的边界诊断](tasks/08-author-checks-and-cutover.md) | [实施证据](evidences/08-author-checks-and-cutover.md) |
| [UI09 · 在统一发行候选上验收全部 UI 贡献](tasks/09-integrated-acceptance.md) | [实施证据](evidences/09-integrated-acceptance.md) |
