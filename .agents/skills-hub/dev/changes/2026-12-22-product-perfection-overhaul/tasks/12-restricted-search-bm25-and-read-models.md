# 12 受限检索可见语料 BM25 等价索引、读模型与安全边界缓存

规格：[spec.md](../spec.md) 第一、三节（M2/第 5 条 5 类存储×7 故障）、[performance-engineering.md](../performance-engineering.md) 第三、四节（K01/K09/K10/K12/F05/F07/F50–F51）、[breakthrough.md](../breakthrough.md) 第三、四节。
共享上下文：[plan.md](../plan.md) 共享上下文与 [01](01-perf-baselines-e1-e3.md) 的 E2 实测基线（**K01 硬红线：禁止全局 FTS5 查 Top-K 后过滤；K12 硬红线：安全准入、执行、撤权与写前真实路径严禁依赖简单 stat/mtime 或根路径缓存**）。
影响关系：重构大库热路径的核心性能瓶颈（受限 `vault.search`、`SemanticRepository.scanKind`、非委派成功 `notes.read` 重复门控描述构建、`PlanDatabase` 语句编译与高频展示配置读取），在 100% 守住安全与恢复不变量的前提下向 M2 待验目标收敛。
交付：持久化增量 `.huhu/cache/search.sqlite`（仅当存在连续变更证据时增量复用，否则标未追平并校验内容或全量重建，解决 K09）+ 按主体/可见集合构建的可见语料等价 BM25 分区索引（通过 0/1/10/50/100% 等价测试）；仅在证明版本未变且非重放绕过时复用 `KnowledgeAccessGate` 不可变规则描述（保留 `dispatcher.ts` `await` 两侧多点复核与撤权即刻生效，解决 F05）；`SemanticRepository` 按 `kind` 维护版本化内存读模型（保留未来 schema 只读保护、`ID_CONFLICT` 与条件写入）；`PlanDatabase` 零风险复用预编译 `Statement` 与合并只读扫描（**严守 K10：保持数据包排除、`DELETE` 模式、22 索引、`INDEXED BY plans_wall_clock`、挂起恢复与 `pendingOccurrences`**）；展示用途轻缓存（`PluginPreferences`/`readSettingsFile`/`toJsonSchema`/`WebListener`）与 `knowledge-zh.json` 首次懒加载；完成 5 类存储 × 7 种故障完整矩阵测试。
直接依赖：[01](01-perf-baselines-e1-e3.md) 的 E2 大库热操作基线数据（用于双侧对比）；[10](10-engine-vault-and-transport-hardening.md) 的先订阅缓冲 `VaultWatcher` 与启动回滚底座。
边界：唯一写入者覆盖 `packages/vault/src/{index,semantic,plan}/**`、`packages/kernel/src/{dispatcher,knowledge-access,settings,plugins/preferences}.ts`（仅涉及安全版本证明缓存与展示缓存，严禁触碰 `external.ts` 准入、`exposure.ts` 撤权与 `write.ts:147-150` 写前路径校验的简单缓存禁区）；严禁将 `PlanDatabase` 切至 WAL 或纳入数据包。
当前代码指针：`packages/vault/src/index/search.ts:119-145`、`packages/vault/test/search-restricted.test.ts:19-49,56-80`、`packages/vault/src/semantic/repository.ts:55-117,157-165`、`packages/vault/src/plan/plan-database.ts:173-207`、`plan-scheduler.ts:194-231`、`packages/kernel/src/dispatcher.ts:161-163,537-565,641-704`、`knowledge-access.ts:131-176,287-292`、`external.ts:250-265,510,818-826`、`exposure.ts:49-64,77-80`、`packages/vault/src/write.ts:147-150`；实施前复核行号。

## 实施要点
- **K01 绝对等价性**：对任意可见度（0/1/10/50/100%），受限 `vault.search` 返回的候选集、BM25 分数、同分排序与截断必须与“仅由可见文档现建的纯净 FTS5”100% 一致；撤权发生时立刻失效对应分区并清屏。
- **K09 无连续变更证据处理**：停机期间可能存在同大小同 mtime 外部改写；无连续变更证据时不得盲信 mtime 跳过校验，必须显式标未追平并核对内容摘要或重建 `.huhu/cache/search.sqlite`。
- **K12 缓存白名单边界**：仅展示层元数据可用写入/stat 失效缓存；任何安全准入、执行、撤权、外部包摘要信任与写前路径校验仅允许基于加密摘要或单调版本证明，包内容一经改动强制重信，在途失权调用立即拒绝。

## 验收
- [ ] `packages/vault/test/search-restricted.test.ts` 及新增 0/1/10/50/100% 五档可见度等价性与撤权清屏测试 100% 通过（隐藏文档对可见文档 BM25 分数影响为 0）。
- [ ] `SemanticRepository` 读模型保留未来 schema 只读保护、`ID_CONFLICT` 与条件写入，外部改写经 watcher 增量失效准确；`PlanDatabase` 现有测试（含 `package.test.ts:92`、`sync.test.ts:270`、`registry-plan-store.test.ts:508`）全绿，`INDEXED BY plans_wall_clock` 与 `pendingOccurrences` 行为不变。
- [ ] 新增 5 类存储 × 7 种故障（可写、只读库、介质只读回退、Windows 句柄占用、磁盘不足、中途崩溃、重启回读）测试矩阵全绿，证明 `OperationReceipts` 不与可删派生缓存混淆。
- [ ] 核对 K12 安全边界单测：外部包改动内容强制重信、在途失权调用拒绝、写前真实路径不被旧 stat 缓存绕过；并在 L3（10,000 笔记）重跑 E2 与 [01](01-perf-baselines-e1-e3.md) 同条件双侧对照，记录 p95 延迟、成功/失败数与 RSS。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run packages/vault/test/<文件>` 与 `packages/kernel/test/<文件>`。
- Lead 串行执行 L3 E2 双侧性能复测（RAM ≥ 20 GiB），将实测数据与基线对照写入票据报告。
