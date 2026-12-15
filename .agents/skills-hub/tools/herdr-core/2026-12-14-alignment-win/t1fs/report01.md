# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1fs
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fs\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fs\report01.md
- 业务验收报告 — 无，本次仅只读咨询
- 执行结果 — done，待 Lead 验收

## 成果与运行指针

Windows 本机 Core，D:\Document\code\huhu，main 2c42d046a81a98f86bbb59464d567113140fdbf4。仅交本回执，无附件、代码改动或提交。

**首查 Linux 新建多层目录时遗漏对账触发。** 两轮 Ubuntu 失败与 Windows 通过来自派发单。静态分析能说明为何两项断言分离，尚不能确认 CI 实际事件序列。

- plugins/notes/test/knowledge-wiki.engine.test.ts:283–299 中，wiki.pages 走 plugins/notes/src/engine/wiki/read.ts:179、store.ts:145–151,212–222，当前文件缺失就过滤 A。directory() 直接读磁盘，需另行提交索引。compiler.ts:571–592 发布时主动发文件事件，可能在 rmSync 前已处理完。
- packages/vault/src/watch/watcher.ts:82–108,125–136,164–195,232–234 按 250 ms 合批。若收到 A 路径，有快照会报删除，无快照也会报缺失路径。若 Linux 只报新父目录，直接子文件枚举和重订阅后的 poll 都看不到从未入快照且已删除的 A。apps/engine/src/boot.ts:858–870 转发目录提示，notes 的 engine/index.ts:576–587 却仅处理已消失的 .md 目录提示。普通父目录提示被丢弃。
- knowledge/catalog.ts:124–128 串行调用 knowledge/documents.ts:239–286，已有祖先路径匹配、扫描及缺页传 null 的逻辑。wiki/store.ts:554–579,637–685 负责撤回 A、裁剪目录并提交。若事件已进队，另查 documents 的 catch 隔离与 pruneIndex 放弃改写的分支，避免误伤人工草稿。

**建议** 在 notes 订阅处合并受管根及相关祖先、子目录提示，保留缺失 .md 路径，复用 reconcile，避免每个目录重复全扫。重订阅完成后也应补发受影响子树提示，覆盖首次扫描后、监听恢复前的删除空窗。若已入队，记录处理异常和提交结果再决定重试。

**测试** 保留原生即时 rmSync、10 秒磁盘断言、B 授权检索、旧引用失效和两种重编断言。另仿 packages/vault/test/watcher.test.ts:71–96 控制 Parcel 回调，仅报新父目录，A 在首次 flush 前消失，B 留存。再覆盖重订阅间隙删除。核对提示、对账入队及索引落盘，不在原例注入事件、等待预热或延长超时。

## 阻碍与接续

无交回阻碍。未运行任何验证、GUI、安装或构建。待 Lead 在 Ubuntu 与 Windows 串行执行，确认实际事件及提交分支。

- pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts -t "external Wiki deletion"
- pnpm exec vitest run packages/vault/test/watcher.test.ts
- pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts

## Lead 验收
Lead 已读。按目录提示合并对账，补原生首次删除与目录级通知复验。
