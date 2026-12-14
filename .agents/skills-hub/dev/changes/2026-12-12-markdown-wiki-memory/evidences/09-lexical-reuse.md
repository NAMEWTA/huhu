# W09 词法表复用 · 交回待验

[原票](../tasks/09-lexical-reuse.md) · [Windows 实施回执](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report06.md)

2026-12-14。已核对派遣、提交范围和 git show --check。64fc62c93、719e6cc62 按可见集合和修订限定复用，补充授权和排序差异测试。 仍须整合工作台、复验授权和 E2E，并独立审查。未签收。

### Windows 首轮验证

原件在 temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/tasks/09-lexical-reuse/。0dbb5fae0 的 win-search 5/5、win-lexical 23/23、win-lexical-reuse 5/5。实际引擎覆盖读回校验、打分期间换字节、过期和建表失败、切库重开，以及交付前撤权。普通 Vault 全文与知识库短导航仍分开。

win-search 对同一批 320 篇可见文档交替比较。冷查询 P50 从 15.88 到 16.50 ms，热查询从 17.20 到 3.62 ms，单页修改从 14.09 到 1.35 ms。对应 P95 从 18.38 到 17.73、20.55 到 4.24、21.19 到 1.55 ms。样本峰值索引字节 472630，进程 RSS 276176896，关闭句柄 24。冷查询中位上升，不能将微测量折算为全系统容量。长时压力、候选 E2E 与 P09 待验。

2026-12-14。[第二批复核交回](../../../../tools/herdr-core/2026-12-14-alignment-win/t1db/report01.md)，见 W04 同名报告，遗忘草稿、授权链和进度一致性待验证。
