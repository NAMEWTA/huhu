# 开发交付与归档

计划由动作注册表驱动，来源页和中心对同一修订读写。发生与效果可分别对账，支持离线错过、重启和单效果恢复。

- [复核前候选 6b67391ec](https://github.com/NAMEWTA/huhu/commit/6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d)。目标分支 `batch/seven-validated-patch`。2026-12-13 用户明确由本人后续决定合入 main 与正式发布。本轮按开发范围归档，版本文件中的 0.0.4 为候选号。
- [开发认证与六项修复](../process_2026-12-05-program-issues-21-24-25/review-closure.md)。
- [独立 GPT 6.3 Astra xhigh 开发复核](../../../../../system/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md)。分票记录保留当时的过程状态，复核发现及后续结论以本页和批次结果为准。
- [复杂验证](../../../../changes/2026-12-13-seven-integrated-verification/plan.md)独立安排。Web 1280 动效预算未通过。未做人工手操。A01 第二台实体电脑与 G05 Android Chrome、iPhone Safari 真机证据当版豁免，同机独立网络与 Chromium 仿真均单列。
- 归档到 `feature_2026-12-05-issue-24-automations-refactor`。

[批次实测、失败、复验与未运行项](../process_2026-12-05-program-issues-21-24-25/evidence.md)。

## 分票记录

| 验收票 | 开发记录 |
| --- | --- |
| [01 区分同源计划，统一字段策略与写入契约](tasks/01-contracts-policy-engine.md) | [实施证据](evidences/01-contracts-policy-engine.md) |
| [02 按真实插件身份登记动作，幂等确保与更新计划](tasks/02-registry-builtin-plan-store.md) | [实施证据](evidences/02-registry-builtin-plan-store.md) |
| [03 以同一时钟预览、领取并从三个断点恢复](tasks/03-clock-journal-recovery.md) | [实施证据](evidences/03-clock-journal-recovery.md) |
| [04 为 Tasks 提醒、跟进和派遣交接执行权](tasks/04-tasks-chain.md) | [实施证据](evidences/04-tasks-chain.md) |
| [05 按账户确保 Mail 同步，按确认版本定时发送](tasks/05-mail-chain.md) | [实施证据](evidences/05-mail-chain.md) |
| [06 将其余生产消费者逐项接入统一调度](tasks/06-remaining-consumers.md) | [实施证据](evidences/06-remaining-consumers.md) |
| [07 移除旧读写与调度核心，补强私设时钟门禁](tasks/07-legacy-removal-and-lint-gate.md) | [实施证据](evidences/07-legacy-removal-and-lint-gate.md) |
| [08 统一工作台与 Tasks、Mail 来源视图](tasks/08-workbench-ui-and-source-views.md) | [实施证据](evidences/08-workbench-ui-and-source-views.md) |
| [09 验证注册即接入、规模基线与整合后的真实链路](tasks/09-registration-scale-e2e.md) | [实施证据](evidences/09-registration-scale-e2e.md) |
