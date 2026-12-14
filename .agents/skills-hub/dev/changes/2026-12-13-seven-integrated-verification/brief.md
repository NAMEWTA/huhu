# 七项开发合并后的复杂验证

2026-12-13 用户决定按开发范围关单和归档，把复杂验证独立保留。[原批结论](../../archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/evidence.md)对应复核前候选 `6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d`。其后[六项修复](../../archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/review-closure.md)为 `d740dfbeb6c482dcbe91c8e34face0c14472f11e`，必须进入被测版本。已核实它是本轮检出 `main@bb0e2d7c4` 的祖先。历史分支、测试包及远端记录只说明各自当时的状态。

本项在[整体编排](../2026-12-13-program-system-alignment/program.md)中负责复现、归因和按证据修正缺陷。先保存原交互的失败条件，整合后按新候选重验。工作台负责目标体验，#30 另行衡量优化收益。#29 已拒绝。当前交付为文档，无合并、发布或改变外部状态的授权。
