---
name: tech-sqlite
description: 设计和验证 SQLite 迁移、外键重建、事务原子性、WAL 并发读写、FTS5 索引、sqlite-vec 向量表、备份全量导出及大行 OOM 防护。适用于旧库启动报 no such table/no such column、迁移打断外键损坏、写到一半旧数据消失、备份只剩 100 条、大行查询或驱动内存耗尽。操作对象须为授权测试库或隔离副本。
---

# SQLite 数据演进、事务与查询边界

先确定应用实际连接的数据库文件、SQLite 运行版本、驱动（`better-sqlite3`、Wasm SQLite 或其他绑定）、加载的扩展与迁移入口。在测试连接读取 `SELECT sqlite_version()`、`PRAGMA user_version`、`PRAGMA foreign_keys`、`PRAGMA journal_mode` 与 `PRAGMA auto_vacuum`（命令行自带 `sqlite3` 版本常与内置驱动不同）。操作前用一致备份机制建立隔离副本，活动 WAL 库**严禁只复制主 `.db` 文件**（会丢失 `-wal` 未检查点事务）。

## 按症状读取专项参考

| 遇到的现象 | 读取参考 | 优先取得的证据 |
| --- | --- | --- |
| 升级后报 `no such table: ..._old` 或 `no such column`、HMR/中断迁移丢主键、删父表后子表查不到、新库未来无法增量回收空间、切换嵌入模型向量维度不匹配 | [迁移、外键与模式演进](references/migrations-and-foreign-keys.md) | 真实旧库 `sqlite_schema`、中断恢复与 `PRAGMA foreign_key_check` |
| 并发切换看到半截覆盖状态、失败归档丢失原数据、JSON 数组悬空引用、局部更新删不掉旧键、流式写入被 FTS5/全表扫描卡死、WAL 缓存漏读新数据、SQL 拼接风险 | [事务原子性、并发、FTS 与安全](references/transactions-concurrency-and-fts.md) | 双连接隔离观察、单连接事务轨迹与 `EXPLAIN QUERY PLAN` |
| 备份静默截断成 100 条、扫描带大图 JSON 触发数 GB OOM、Wasm 驱动 256MB 崩溃整服、`json_valid AND json_extract` 仍报错、历史引用被 TTL 删空 | [导出、大行 OOM 与驱动边界](references/export-large-rows-and-drivers.md) | 空库全量还原主键比对、大行内存峰值与 `CASE WHEN` 校验 |

## 排查与改动原则

1. **用真实旧版库结构复现迁移，不拿现行建表语句伪造**：仅测试空库会跳过 `ALTER TABLE`、既有外键重命名与覆盖索引顺序问题。
2. **`PRAGMA foreign_key_check` 与 `integrity_check` 通过不等于业务保真**：重建表、合并归档与全量导出都必须对比主键集合、关键字段和关联完整性。
3. **不吞掉 `db.Exec` 错误或全量迁移异常**：静默忽略错误会让界面宣称成功却留下孤儿行或半成品状态。

## 验收与交接

在隔离副本上覆盖：空库创建、最老支持版本升级、中断后重开、双连接并发读、失败回滚、超大行与全量导出再还原。交回样本版本与驱动信息、失败注入点、恢复断言结果、未覆盖的扩展以及版本回退限制。本技能不新建独立技术资料目录。
