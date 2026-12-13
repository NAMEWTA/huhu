# #24 03 确认触发契约下的纯排期

已交接 #24 01 的动作与四类计划契约 `8bfa7eef0ac67682e8931f26eaa317787086f4cc`，02 的作用域与格式化后的固定扩展 `1be283079e0ccffa370c592e56f0314a7cde7d47`。批次 program 规定每条边按实际消费产物交接，本阶段只做[03](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md)实施要点第一项中不读取权威库、不创建心跳的纯时钟与到点预览部分。后续领取、推进时间与恢复仍须 02 同库事务和 D10。不要改 SQLite、boot 或提前切换生产动作。

复用 plugins/automations/src/shared/cron.ts、croner、仓内日历/月末/区间计算与公开的 01 契约，不复制两份 cron/时区语义。覆盖 once、interval、calendar、cron，对照 UTC 纪元边界、工作台时区、DST 缺口/重叠与月末锚点，以及无后续时刻的情况。以真实现有排期函数的消费关系交付单一计算实现，记录哪个入口可由将来的领取和预览直接复用；实际审核既有代码已满足的部分，只补缺口。如发现时钟对实际表 schema 有无法隔离的依赖，具体报告。请用实际文件名修正本派发原票链接；不要改原票范围。写入 Automations 纯时间/预览实现、必要的既有调用行、定向测试；共享根为 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery。每次一个定向文件，经 runs/unit-one。由 Lead 验真实 Engine、E2E 和组合旅程。禁止操作 Git 或再派发，回执 t2cx/report07.md。
