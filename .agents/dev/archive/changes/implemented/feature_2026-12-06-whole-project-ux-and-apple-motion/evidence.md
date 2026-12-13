# 开发交付与归档

统一工作台交互、动效、减动、窄屏及十模块流程。已实现采样与回归用例。Web 1280 性能尚未达标，独立追踪。

- [复核前候选 6b67391ec](https://github.com/NAMEWTA/huhu/commit/6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d)。目标分支 `batch/seven-validated-patch`。2026-12-13 用户明确由本人后续决定合入 main 与正式发布。本轮按开发范围归档，版本文件中的 0.0.4 为候选号。
- [开发认证与六项修复](../process_2026-12-05-program-issues-21-24-25/review-closure.md)。
- [独立 GPT 6.3 Astra xhigh 开发复核](../../../../../system/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md)。分票记录保留当时的过程状态，复核发现及后续结论以本页和批次结果为准。
- [复杂验证](../../../../changes/2026-12-13-seven-integrated-verification/plan.md)独立安排。Web 1280 动效预算未通过。未做人工手操。A01 第二台实体电脑与 G05 Android Chrome、iPhone Safari 真机证据当版豁免，同机独立网络与 Chromium 仿真均单列。
- 归档到 `feature_2026-12-06-whole-project-ux-and-apple-motion`。

[批次实测、失败、复验与未运行项](../process_2026-12-05-program-issues-21-24-25/evidence.md)。

## 分票记录

| 验收票 | 开发记录 |
| --- | --- |
| [01 原型校准与用户签收](tasks/01-prototype-alignment.md) | [实施证据](evidences/01-prototype-alignment.md) |
| [02 统一 Apple 物理动效令牌、精细化减少动效与零重排基础组件](tasks/02-motion-tokens-and-reduced-motion-engine.md) | [实施证据](evidences/02-motion-tokens-and-reduced-motion-engine.md) |
| [03 唯一自适应 Toast、可打断模态/抽屉/切换与锚定浮层原语](tasks/03-overlays-popovers-and-interruptible-primitives.md) | [实施证据](evidences/03-overlays-popovers-and-interruptible-primitives.md) |
| [04 工作台壳层减噪、首页、命令面板、通知与 Web/H5 手机体验](tasks/04-shell-chrome-home-and-web-h5-ergonomics.md) | [实施证据](evidences/04-shell-chrome-home-and-web-h5-ergonomics.md) |
| [05 系统设置、插件中心、健康中心与能力网关 UX 与动效统一](tasks/05-settings-plugins-health-and-gateway-ux.md) | [实施证据](evidences/05-settings-plugins-health-and-gateway-ux.md) |
| [06 任务模块（Tasks）UX 深修与细腻状态变化动效](tasks/06-tasks-ux-and-state-motion.md) | [实施证据](evidences/06-tasks-ux-and-state-motion.md) |
| [07 笔记、档案、知识库/Wiki/记忆与编辑器（Notes & Editor）UX 与动效深修](tasks/07-notes-editor-and-knowledge-ux-motion.md) | [实施证据](evidences/07-notes-editor-and-knowledge-ux-motion.md) |
| [08 收件箱（Inbox）无阻收集、对称撤销与动效补齐](tasks/08-inbox-ux-and-state-motion.md) | [实施证据](evidences/08-inbox-ux-and-state-motion.md) |
| [09 自动化（Automations）术语统一、反馈闭环与流畅布局动效](tasks/09-automations-ux-and-state-motion.md) | [实施证据](evidences/09-automations-ux-and-state-motion.md) |
| [10 邮件（Mail）智能接入与账本（Ledger）丝滑记账深修](tasks/10-mail-and-ledger-ux-motion.md) | [实施证据](evidences/10-mail-and-ledger-ux-motion.md) |
| [11 保险箱（Safe）、SSH、HomeCLI 与版本历史（Versioning）UX 与动效深修](tasks/11-safe-ssh-homecli-and-versioning-ux-motion.md) | [实施证据](evidences/11-safe-ssh-homecli-and-versioning-ux-motion.md) |
| [12 整合亲手走查、性能实测、独立 GPT 审查与合并上线收尾](tasks/12-integrated-verification-gpt-review-and-release.md) | [实施证据](evidences/12-integrated-verification-gpt-review-and-release.md) |
