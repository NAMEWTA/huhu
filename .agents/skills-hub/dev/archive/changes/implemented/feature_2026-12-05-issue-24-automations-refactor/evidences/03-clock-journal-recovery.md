# 03 时隙与预览

提交 `8801d1a3be3af9800fcac4457b7740f9dd099dd5` 以一个时隙迭代器驱动预览与求下一次时刻。一次性和固定区间以 UTC 比较，cron 和日历沿工作台时区解析墙上时刻。缺口会跳过，同一墙上时刻重叠时取较早的 UTC。月末以原始日期为锚点，账本固定收支和贷款继续复用同一算法。六份受影响的 Linux 用例共 61 项通过，包括 12 项纯时钟用例。预览本身不会创建后台计时器。[原票](../tasks/03-clock-journal-recovery.md) · [逐文件回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cx/report07.md)

真实库的事务领取、发生、效果、重启恢复、历史分页与生产消费者仍需 #24 02 的存储及 D10 决定。

## 2026-12-06 发生账本与调度核心

新工厂通过真实 Kernel 作用域与 Dispatcher 接入统一计划时钟和原 Vault SQLite。确认领取后重开、已发出未确认及已受理的三相恢复，含原引用重送门控、效果去重、只读零领取、当前范围核对和历史分页。五个定向文件共 58 项通过。实际外部命令绑定、生产消费者切换和规模验收待集成。 [03 实施回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d5/report02.md) · [账本与恢复日志](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-journal-recovery.test.ts.1796513754790633324.log)

## 统一发生日志的有限状态验证

`93c6bfe4` 将模型映射到生产 PlanDatabase 及发生日志。可达 25 个状态、175 条边，五个独立变体分别暴露重复计划或手动领取、陈旧回执阶段或状态、替换已登记效果身份。整合开发提交 `e1d3f79f` 通过领域检查及变体回验。T3 的受理模型仍依赖当前扫描入口，C01 切换时须同步复核。[发生检查](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plan-journal-93c6bfe4.log) · [领域检查](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/domains-e1d3f79f.log)

`2f9b9955` 校准了两处验证漂移。故障变体加载新增的事务事件依赖，暂停门控检查现役的最近变更时刻、严格恢复边界、过期修订和重开。16 种历史包含 64 次持久转换、384 次时隙判定。再次实跑默认入口，发生日志仍为 25 状态、175 边，全部直接变体与 T2/T3 反例得到预期拒绝。[校准前缺失依赖](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/domains-79bc4620.log) · [校准后领域验证](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/domains-unified-gate.log)

`ecbbf6f2` 的 P02 使用统一计划创建、预览、改期、读取及发生历史，在 Linux Electron 上从 UTC 切到 Asia/Taipei，核对旧时刻没有投递、新时刻仅一个已确认完成的记录，再切回 UTC 仍读得原发生和操作引用。实跑 1/1。[P02 运行日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plan-zone-contract.log)

Linux Electron 的每分钟提醒跨过 70 天后打开资料库，在发生历史中核对原计划点，再次重启后仍是同一条发生。桌面用例 1/1。[调度与重启](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/missed-slot.log)
