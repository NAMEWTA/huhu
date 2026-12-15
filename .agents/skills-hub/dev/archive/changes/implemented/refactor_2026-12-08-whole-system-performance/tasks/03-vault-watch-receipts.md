# 03 外部文件回执与启动索引

[回执分支对照中](../evidences/03-vault-watch-receipts.md)。分别判断外写回声核对能否少读文件、启动期间能否减少前台阻塞。两项收益与失败各自结算。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　Vault 监听和索引拥有者负责。沿用既有事件、快照和索引交换语义。只有 01 定位到启动中的阻塞才开展第二项。

**接手资料**　[研究取舍](../breakthrough.md) · [12 月 12 日样本](../research/2026-12-12.md) · [行为规格](../spec.md) · [验收协议](../validation.md) · [交接表](../coordination.md)

**当前判断**　`isEcho` 先读文件再消费回执，回执有效期 10 s。空回执的 32 MiB 旧样本中位 44.19 ms。启动路径另有建树、监听基线和订阅后对账三次快照，免读回声不会省掉这三次遍历。

**实现与验证入口**　`packages/vault/src/watch/watcher.ts`、`packages/vault/src/receipts.ts`、`packages/vault/src/write.ts`、`packages/vault/src/watch/snapshot.ts`、`packages/vault/src/index/vault-index.ts`、`apps/engine/src/boot.ts`。用 `packages/vault/test/watcher.test.ts`、`packages/vault/test/vault-index.test.ts` 及 01 的万篇旅程核对。

## 可观察的交付与验收

- [ ] 复用当前回执表，比较仅在有待匹配记录时才求内容版本。对同路径多次自写、过期前后、版本不符再匹配、删除重建、临时文件、外部覆盖和跨批改名验消费次数、事件次序、遗漏与重复。
- [ ] 同一组 1/8/32 MiB 临时文件，无回执时回声判定目标为 0 B。有回执时核对精确版本。另报快照散列、改名暂扣、索引和另一客户端读回的总读取、峰值与尾延迟。
- [ ] 若 01 命中启动分支，单独对齐三次快照、每批索引与前台请求。只比较已证实的重复遍历或未发布索引内的分批事务。保留订阅前后时间差的对账和构建中的脏路径，不能用索引覆盖真实目录。
- [ ] 在订阅间隙、重建中和切换前后穿插写入、改名、删除、取消、故障与重新打开。核对磁盘、命中、标签、反链及另端可见结果。漏发、早报、错误吞掉外写、延迟首搜或弱化校验均否决。按两条路径分别登记取舍。

实际执行后的正式结论归 `evidences/03-vault-watch-receipts.md`，逐次样本、追踪及故障夹具置于项目根 `temp/skills-hub/dev/2026-12-08-whole-system-performance/`。记录实测与未验证范围。
