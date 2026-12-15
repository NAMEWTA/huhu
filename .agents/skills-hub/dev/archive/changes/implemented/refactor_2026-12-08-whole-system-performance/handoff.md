# 整体性能 · Issue #30

**下一会话重点：区分固定前序超时和真实检索瓶颈。** 仍为 [原计划](plan.md) 0/9 签收。先核对 [规格](spec.md) 与 [放行口径](validation.md)，使用 main@087347b99 及保留的 A 端 alignment/integration@f31bb5925，不能默认两者可直接比较。

1. [P01](evidences/01-baseline-and-invariants.md)：旧机万篇单独启动 5/5，固定前序后 4/5，第 3 对打开文档 517 ms 超 500 ms，第 5 对编辑 60 秒超时并出现无法确认退出。先重建开工基线和固定种子，隔离窗口、前序退出与进程树；不要扩大超时或丢失败对。
2. [P02](evidences/02-scoped-search.md)：在各自受控条件下分别设 HUHU_RESTRICTED_PERF=plain 和 stages，运行 `pnpm exec vitest run packages/kernel/test/search-restricted-perf.test.ts`。先查请求内重复 realpath 与规则筛选，不能跨调用缓存授权。内核服务时间不是客户端吞吐；仍需同 Engine 并发编辑、后台任务与撤权。
3. [P03](evidences/03-vault-watch-receipts.md)：B=213f6ede7 对无回执路径减少读取，但有效、错版 8 MiB 有回退。先按状态隔离前序分配、GC 与检出差异再配对，不签收 B。归档包含主检出与 integration 两处样本，按 manifest 的 arm、pair、版本读取，不按目录猜分组。

## 建议使用的技能与接续提示

2026-12-14 10:15 +08:00，wta-ubuntu 换机暂停，未签收。使用 dev-handoff 读取 main 的 .agents/skills-hub/dev/archive/changes/implemented/refactor_2026-12-08-whole-system-performance/handoff.md 和 [批次交接](../process_2026-12-13-program-system-alignment/handoff.md)，按其恢复检出、历史索引与[原件包](../process_2026-12-13-program-system-alignment/source/pause-20261214.zip)核对版本，重查资源后使用 dev-program、dev-verify 继续原票。
