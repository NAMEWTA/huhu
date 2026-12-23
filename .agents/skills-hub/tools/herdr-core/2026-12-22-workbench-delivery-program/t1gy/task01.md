# Independent Read-Only Diff Review — A12 (`feat/a12-restricted-search-and-read-models`)

- **审查对象**：工作树 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，提交范围 `a4a190e3ea43e696263e3464df6e663187f1db19..c2bd9a9a12ee67a418af39b042877930c98d8ee6`
- **参考规格与任务单**：
  - `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\12-restricted-search-bm25-and-read-models.md`
  - `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\performance-engineering.md`（第三、四节 K01/K09/K10/K12/F05/F07/F50–F51）
  - 实施回执：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gw\report01.md`
- **只读审查约束**：严禁修改任何仓库源码或运行写操作/重负载构建/全量单测；只读检查真实 `git diff` 与相关源文件，发现任何 Blocker / Major / Minor 逐条给出文件路径、行号、复现逻辑和精确修复建议。
- **回执输出路径**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gy\report01.md`（末尾给出明确结论：`APPROVE` 或 `REQUEST_CHANGES`）。

## 重点对抗性审查核对清单
1. **K01 受限检索 BM25 等价性（绝不妥协）**：
   - 检查 `packages/vault/src/index/search.ts`、`search-corpus.ts`、`vault-index.ts`、`packages/kernel/src/knowledge-access.ts`：
   - 是否存在任何全局 FTS5 查 Top-K 后过滤的捷径？
   - 受限分区缓存键是否可能发生跨主体串用、权限收缩/撤权后未失效、或同主体多 `purpose` / 动态回调 (`current()`/`externalRestricted()`/`permits()`) 变化时返回陈旧结果？
   - 0/1/10/50/100% 五档可见度单测是否真的逐条比对候选集、BM25 分数、同分顺序与截断？
2. **K09 `.huhu/cache/search.sqlite` 持久化与恢复**：
   - 无连续变更证据重启时（同大小同 mtime 外部改写）是否确实不盲信 mtime，而核对内容摘要或重建？
   - 只读库、只读介质、锁占用、磁盘满、首建中断、坏库、遗忘墓碑清理、`close()` 是否处理干净且绝不拿写锁或泄露旧结果？
   - 核查 `.huhu/cache/search.sqlite` 不会被打包进数据包或 Git 同步，且具备合理本机保护。
3. **F05 `KnowledgeAccessGate` 不可变规则复用**：
   - `dispatcher.ts` 中跨越 `await` 的多点权限校验（进入前、提交前、返回前、重放）是否完整保留？
   - 规则缓存键是否遗漏了任何可变输入（如 `roots`、`sourceDirectories`、`scopedSources`、`allowUnregistered`、`revision`、`policyEpoch`、`deletionEpoch`、单条规则字段变更）？动态回调与物理路径 `realpathSync`/`lstatSync` 是否每次实时执行？
4. **`SemanticRepository` 内存读模型**：
   - `packages/vault/src/semantic/repository.ts` 与 `apps/engine/src/boot-vault.ts`：
   - 未来 schema `readOnly`、`ID_CONFLICT` 全部冲突文件退出查询、`BAD_YAML`/`MISSING_ID`/`INVALID_SCHEMA` `problemList()`、条件写入 `expectedVersion`、`preparePatch` 落盘前实时磁盘核对是否 100% 保留？
   - 外部文件增删改/重命名/目录变更是否全路径精准失效（含嵌套目录、改名 `from`+`path`、`resolveDirectory` 变化）？
   - 返回给调用者的 `Entity` / `data` 对象是否可能被调用方意外就地修改污染缓存？
5. **K10 `PlanDatabase` & `PlanScheduler`**：
   - 确认保持 `DELETE` 模式、22 索引、`INDEXED BY plans_wall_clock`、挂起恢复、`pendingOccurrences` 与包排除；预编译 `Statement` 缓存关闭时正确清理、无跨连接泄漏或参数污染。
6. **K12 展示轻缓存与懒加载安全红线**：
   - 核对 `knowledge-dictionary.cjs` / `knowledge-lexical.ts` 懒加载在 ESM/Vite/Electron/Node 下打包与运行是否兼容（尤其 `createRequire` / `.cjs` 在 `electron-vite` 和 `ts` 产物里能否正确解析，不破坏 `pnpm build` 或 `pnpm typecheck`！）。
   - 核对 `PluginPreferences`、`capabilities/system.ts`、`capabilities/define.ts`、`web-listener.ts` 缓存失效准确无陈旧；核对 `external.ts`、`exposure.ts`、`write.ts` 未被削弱。
7. **5 类存储 × 7 种故障矩阵**：
   - 核实测试矩阵是否真的测到了 5 类存储 × 7 种故障（无空壳断言），明确验证 `OperationReceipts` 不与可删缓存混淆。
8. **写入范围与零兼容**：确认 27 个改动文件全部在 A12 授权范围内，无死代码/兼容垫片。
