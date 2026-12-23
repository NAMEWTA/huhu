# t1hp · A12 S8 第五轮独立复审

**APPROVE，限 S8 四文件差异。** 现存文件更新后取消重建的漏报警已关闭。未发现新的实质阻断。未裁定 S4 或 A12 整票。

2026-12-23 Windows。首查 `git status --short --branch`，主检出 main 领先 1，已有编排改动。t1hp 与主检出 topic、manifest 的 task03 active 相符。核对根 AGENTS、dev-review、A12 原票第 6、13–14 行、[前轮复审](../t1hd/report06.md)、[复核意见](../t1hn/report01.md)和[实施单](../t1gw/task05.md)。在 wt-slot-1 比较 `b393e917b6042b9c7dab9ca34b4ded5ef2734da5..926c6af1103d52c294bfd5ec6b7ad4f65b55318a`，单提交、四文件、+224/−1。调用链与测试按固定对象读取。

## 规格

**通过。** 下文 V 指 `packages/vault/src/index`，K 指 `packages/kernel/src/capabilities`。

- `K/vault.ts:468–484,516–520` 取消只置位，须等重建返回未完成。55 文件在第 50 项前让出时，`apps/engine/src/boot-vault.ts:66–69,100–106` 的写后刷新与监听更新均可改写在用索引，词项写入共享候选事务。原版正常回滚会保留内存新词、磁盘旧词且无 I/O 错误。新版 `V/vault-index.ts:285–323,474–484` 在首次改写前留存来源，未发布时即使事务已提前回滚也结算。回滚成功不会充当提交确认。
- `V/search-corpus.ts:49–52,69–98,195–229` 将最终仍存活且内容变化的路径并入未写集合，保留整代失败标记。独立删除提交并回查后才扣除对应项。撤回 A 或只提交 A 均保留 B 的告警。无关刷新、锁忙重试失败和再次空取消不消警。原路径提交、完整重建或确认清理可按范围解除。
- `V/vault-index.ts:137–160` 与 `K/health.ts:105–117,144–158` 区分清理与未同步。取消结算后清理标记为假，持久失败有值，工作台 `health.run` 的 index 给出固定 warning。空取消、同内容回声、改后还原均不新增告警。只读不构造磁盘语料库。

## 规范

**通过。** 复用已有来源摘要、路径集合及健康提示。仅遍历本轮触及的路径，未新增全库扫描、业务重写、授权缓存、接口或磁盘格式。原有锁忙整代告警见 `packages/kernel/test/kernel-exposure.test.ts:1207–1250`，本轮修复的是正常回滚漏记。

## 证据与边界

主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r5/` 的四份已结束日志均为实施方记录。

| 日志 | 结果 |
|---|---|
| 01-S8-red | 首败 1，筛掉 34。存储矩阵第 665 行持久失败值为空 |
| 02-health-red | 4 败、4 过。refresh、watch、pair、withdraw 误报 ok |
| 04-S8 | `packages/kernel/test/index-health.test.ts:16–134` 九种模式 9 过，含新增 idle |
| 05-matrix | `packages/vault/test/storage-recovery-matrix.test.ts` 36 过。637–668、880–935 核对独立 SQL、内存命中、重复更新、锁忙恢复及提前删除 |

本轮仅静态复审，未运行验证或服务。日志未标提交哈希。健康测试直接调用已注册处理器，监听由注入变更驱动，未覆盖真实系统事件时序。只读对照验证未创建缓存文件，未监测既有缓存的全部写操作。两项覆盖限制均不影响本次固定差异的判定。

规格 0 项发现，无阻断。规范 0 项发现，无阻断。
