# SQLite 迁移、外键与模式演进陷阱

## 表重建迁移改写他表外键与 HMR 中断损坏

- **SQLite 3.25+ `ALTER TABLE RENAME` 自动改写外键陷阱**：默认 `legacy_alter_table = OFF` 时，执行标准多步重建（把被引用表 `chat_messages` 改名为 `chat_messages_old`）会**自动把所有其他表里引用它的 `FOREIGN KEY REFERENCES chat_messages`** 改写成 `REFERENCES chat_messages_old`！一旦随后 `DROP TABLE chat_messages_old` 或迁移因开发期 HMR/进程崩溃中途打断，所有子表永久报 `no such table: main.chat_messages_old`，且按修改后 DDL 重建还可能丢失 `PRIMARY KEY`。
- **正确做法**：
  - 能用最小改动解决（例如放宽 `NOT NULL`、补历史空值）就做**原地数据回填**（`UPDATE ... SET col = '{}' WHERE col IS NULL`）+ 修正新库建表 DDL，绝不为了小改动频繁整表重建，并清理残留 `*_new` 临时表。
  - 确实必须整表重建或修复已损坏的 `*_old` 外键时：在专用连接、事务外切 `PRAGMA foreign_keys = OFF`（回读确认），扫描 `SELECT name, sql FROM sqlite_master WHERE type = 'table' AND sql LIKE '%_old%'`，在同一事务内建新表、显式列映射拷数、替换、恢复索引/触发器/视图与缺失唯一索引、更新版本再提交，`catch` 中 `ROLLBACK` 并在 `finally` 恢复 `PRAGMA foreign_keys = ON` 后跑 `PRAGMA foreign_key_check` 与 `PRAGMA integrity_check`。切忌靠永久关闭外键掩盖错误。
- **迁移与覆盖索引先后顺序**：在旧库上先跑引用新增列的 `CREATE INDEX`、后跑 `ALTER TABLE ADD COLUMN` 会直接启动崩溃；所有索引创建必须严格排在全部列迁移之后。
- **中断恢复验证**：在复制中途、替换后、版本号落盘前与提交后分别注入异常退出，重启应用验证幂等、无孤儿行、无主键/唯一约束丢失。

## 外键级联、增量回收与向量扩展

- **`ON DELETE SET NULL` 删父后查不到子行**：当子表外键为 `ON DELETE SET NULL` 时，先删父行（如删除工作区）会立刻把所有子行外键置 `NULL`，随后执行 `getChildrenByParentId(id)` 永远返回空数组导致子行全部泄漏。必须在同一事务内**先查出子行 ID、再删父行与子行**。
- **`PRAGMA auto_vacuum = INCREMENTAL` 必须在建表前设置**：SQLite 默认 `auto_vacuum = NONE`，**无法在已有数据的库上直接切换为增量回收**，事后开启只能执行阻塞全库的 stop-the-world 全量 `VACUUM`。所有新建库必须在创建第一张表之前立即执行 `PRAGMA auto_vacuum = INCREMENTAL`，随后在低频 `.unref()` 定时任务中分片执行 `PRAGMA incremental_vacuum(256)`。
- **`sqlite-vec` `vec0` 固定维度限制**：`DELETE FROM vec_table` 不会改变建表时写死的 `FLOAT[1536]` 维度；切换嵌入模型（如 1536d → 3072d）后直接插入会报维度不匹配错误。切换模型时先用单次嵌入探测目标维度，随后 `DROP TABLE IF EXISTS` 并以新维度重新 `CREATE VIRTUAL TABLE ... USING vec0(...)`；注意签名的桌面端加载 `.dylib` 扩展还需对应平台解包与权限配置。
- **SQLite `NULL` 与 JS `undefined`**：SQLite 未赋值可空列返回 `null` 而非 `undefined`，用 `val === undefined` 判缺省会静默失灵，统一用 `val == null`。
