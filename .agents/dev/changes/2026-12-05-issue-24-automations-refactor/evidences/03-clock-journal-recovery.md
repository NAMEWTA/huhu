# 03 时隙与预览

提交 `8801d1a3be3af9800fcac4457b7740f9dd099dd5` 以一个时隙迭代器驱动预览与求下一次时刻。一次性和固定区间以 UTC 比较，cron 和日历沿工作台时区解析墙上时刻。缺口会跳过，同一墙上时刻重叠时取较早的 UTC。月末以原始日期为锚点，账本固定收支和贷款继续复用同一算法。六份受影响的 Linux 用例共 61 项通过，包括 12 项纯时钟用例。预览本身不会创建后台计时器。[原票](../tasks/03-clock-journal-recovery.md) · [逐文件回执](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report07.md)

真实库的事务领取、发生、效果、重启恢复、历史分页与生产消费者仍需 #24 02 的存储及 D10 决定。

## 2026-12-06 发生账本与调度核心

新工厂通过真实 Kernel 作用域与 Dispatcher 接入统一计划时钟和原 Vault SQLite。确认领取后重开、已发出未确认及已受理的三相恢复，含原引用重送门控、效果去重、只读零领取、当前范围核对和历史分页。五个定向文件共 58 项通过。实际外部命令绑定、生产消费者切换和规模验收待集成。 [03 实施回执](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2d5/report02.md) · [账本与恢复日志](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-journal-recovery.test.ts.1796513754790633324.log)
