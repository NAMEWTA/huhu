# #24 / 03 纯时钟与排期预览

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task07.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task07.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report07.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/evidences/03-clock-journal-recovery.md`，由 Lead 写入
- 执行结果 — `done`，本次允许的纯时钟、预览投影和定向回归已完成

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu`。沿用 01 `8bfa7eef0ac67682e8931f26eaa317787086f4cc` 的四类排期契约和 02 `1be283079e0ccffa370c592e56f0314a7cde7d47` 的交接边界。原票的来源、实现与已交付测试链接已核对。阅读 Modern Web Guidance 的 IANA 时区与日历规则后，沿用仓库已有的时间工具和锁定依赖。 [03 原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md)

- `planSlotsAfter` 按顺序返回严格晚于查询基准的时隙和稳定键。`once` 保留契约提供的 UTC 时刻，`interval` 复用 Unix 纪元边界算子。月历每次按原月日夹到实际月底，短月过后恢复原锚点。账本的月末函数移至 Contracts，与周期收支和贷款共用。 [纯时钟](../../../../../../plugins/automations/src/engine/clock.ts#L59) · [时间算子](../../../../../../packages/contracts/src/ledger.ts#L178) · [周期收支](../../../../../../plugins/ledger/src/engine/recurring.ts#L1) · [贷款](../../../../../../plugins/ledger/src/domain/loans.ts#L1)
- Croner 计算名义墙上时刻，日历和 cron 共用工作台时区的现有精确匹配。缺口跳过，重叠选较早的 UTC 时刻，墙上时隙以本地时刻加时区为键。现役 Croner 调度沿用其已验收行为，新计划的字段策略使用与纯时钟相同的 Cron 表达式校验。 [Croner 算子](../../../../../../plugins/automations/src/shared/cron.ts#L21) · [字段校验](../../../../../../plugins/automations/src/engine/policy-fields.ts#L128)
- `previewPlanSchedule` 从同一时隙入口取最多三次，结合调用方已经校验的目标、前提摘要、时区、错过策略和字段策略，输出 01 的预览契约。测试从逐槽调用对照同组预览结果，确认无后续返回空、一次性最多一次、预览和求下一槽都不创建定时器。 [预览入口](../../../../../../plugins/automations/src/engine/clock.ts#L91) · [定向用例](../../../../../../plugins/automations/test/plan-clock.test.ts)

以下六份文件各自经 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 串行运行，均退出 0，共 61 项通过。

| 测试文件 | 通过 | 日志 |
| --- | ---: | --- |
| `plugins/automations/test/plan-clock.test.ts` | 12 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-clock.test.ts.1796477372265560609.log) |
| `plugins/automations/test/plan-policy.test.ts` | 17 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-policy.test.ts.1796477373782123933.log) |
| `plugins/automations/test/scheduler.test.ts` | 14 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_scheduler.test.ts.1796477375376411355.log) |
| `packages/contracts/test/ledger.test.ts` | 13 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_contracts_test_ledger.test.ts.1796477401162514531.log) |
| `plugins/ledger/test/recurring-engine.test.ts` | 3 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ledger_test_recurring-engine.test.ts.1796477402653545823.log) |
| `plugins/ledger/test/loans.test.ts` | 2 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ledger_test_loans.test.ts.1796477405664494128.log) |

## 阻碍与接续

纯计算没有表结构依赖。新预览在完成字段、权限与对象核对后可直接调用 `previewPlanSchedule`。计划服务可用 `nextPlanSlot` 计算 `next_at`，到期及有限补跑窗口直接遍历 `planSlotsAfter` 并采用返回的 `slotKey`。推进、唯一领取、并发校验、断点恢复及真实动作交付仍依赖 02 同库事务、D10 和 Engine 装配，由 Lead 按原票继续。 [时钟入口](../../../../../../plugins/automations/src/engine/clock.ts) · [D10](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/decisions.md#d10-计划存储位置与旧规则文件)

### 未运行的验证

未运行类型检查、Lint、构建、全量单测、E2E 或真实 Engine 装配。本分项未添加 E2E。真实领取与组合旅程待 D10 和 02 存储到位，由 Lead 串行验收。

## Lead 验收

纯时钟和共享月末算子提交 `8801d1a3be3af9800fcac4457b7740f9dd099dd5`。原账本私有算子的两个生产调用方已一次切换，六个定向文件通过。03 的持久领取和恢复等待 D10 和 02。
