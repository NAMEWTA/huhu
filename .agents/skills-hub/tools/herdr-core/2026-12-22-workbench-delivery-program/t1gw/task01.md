# Task A12 — 受限检索可见语料 BM25 等价索引、读模型与安全边界缓存

- **工单来源**：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\12-restricted-search-bm25-and-read-models.md`
- **必读设计依据**：
  - `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\performance-engineering.md`（第三、四节 K01/K09/K10/K12/F05/F07/F50–F51 与五类存储 × 七种故障验收表）
  - `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\spec.md`
  - `D:\Document\code\huhu\AGENTS.md`（零兼容直接替换、测试边界、禁止自行再派发子代理）
- **工作树与分支**：`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a12-restricted-search-and-read-models`（基线 `a4a190e3ea43e696263e3464df6e663187f1db19`）
- **回执文件**：完成后将详细回执写入 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gw\report01.md`

## 独占写入范围（严禁越界，A13 正在 `wt-slot-2` 并行）
- 允许修改：
  - `packages/vault/src/index/**`、`packages/vault/src/semantic/**`、`packages/vault/test/**`
  - `plugins/automations/src/engine/plan-database.ts`、`plugins/automations/src/engine/plan-scheduler.ts`、`plugins/automations/test/**`
  - `packages/kernel/src/dispatcher.ts`、`packages/kernel/src/knowledge-access.ts`、`packages/kernel/src/plugin-preferences.ts`、`packages/kernel/src/capabilities/define.ts`、`packages/kernel/src/capabilities/system.ts`、`packages/kernel/src/server/web-listener.ts`、`packages/kernel/test/**`
  - `apps/engine/src/boot-vault.ts`、`apps/engine/test/**`
- **绝对禁止修改**（归并行票 A13 或 K12 安全禁区）：
  - 禁止修改 `packages/workbench/**`、`packages/workbench-app/**`、`apps/engine/src/boot-home-summary.ts`、`apps/engine/src/boot-transport.ts`、`packages/kernel/src/server/ws-workbench.ts`、`packages/kernel/src/server/ws-events.ts`。
  - **K12 禁区**：严禁向 `packages/kernel/src/plugins/external.ts`（准入）、`packages/kernel/src/exposure.ts`（撤权）或 `packages/vault/src/write.ts`（写前真实路径校验）引入简单 `stat`/`mtime` 或静态根路径缓存。

## 必须交付的全部内容

### 1. 持久化增量 `.huhu/cache/search.sqlite`（K09）与可见语料等价 BM25 分区索引（K01）
- **文件真源与持久化缓存（K09）**：
  - 将全文检索语料持久化至 `<vaultRoot>/.huhu/cache/search.sqlite`（仅当库可写且可创建缓存目录时；只读库/只读介质/句柄占用/磁盘满时安全回退 `:memory:` 且绝不拿写锁或静默返回旧数据）。
  - 仅在存在连续未中断变更证据（如与持久化的干净会话标记/连续内容摘要一致）时才增量复用；停机重启无连续变更证据时（可能发生同大小同 mtime 外部改写），必须标记未追平并核对文件内容摘要（SHA-256）或全量重建后才发布完整代次。
  - 首建中断、崩溃、库损坏、换库、外部改名或遗忘墓碑清理时，绝不泄露旧结果或未提交残片；`close()` 显式关闭 SQLite 句柄。
- **K01 受限检索 BM25 100% 等价分区索引**：
  - **硬红线**：严禁全局 FTS5 查 Top-K 后过滤！隐藏文档对可见文档的 BM25 分数、词频、文档长度、排序、同分顺序和截断影响必须严格为 `0`。
  - 无 `allow` 限制时直查主 FTS5；受限查询按 `(corpusGeneration, visibilityStamp / allowKey)`（或等价隔离分区 FTS5 缓存，支持由调用方传入受限上下文键 `scopeKey`/`policyStamp` 复用，未传时保证严格等价且不串主体）维护隔离的可见语料 FTS5 分区，并在任何语料变更（`upsert`/`removePath`/`clear`/`applyChanges`）或 `knowledge.policyChanged` / 撤权事件发生时立即失效销毁对应分区并清屏。
  - 在 `packages/vault/test/search-restricted.test.ts` 扩展覆盖 **0% / 1% / 10% / 50% / 100%** 五档可见度：逐条比对分区索引返回与“仅由可见文档现建的纯净 FTS5”在候选集、BM25 分数、排序、同分与截断上 100% 一致，并验证撤权/权限收缩后立即失效清屏（0 条旧结果残留）。

### 2. `KnowledgeAccessGate` 不可变规则安全复用（F05）
- 审阅 `packages/kernel/src/knowledge-access.ts` 与 `packages/kernel/src/dispatcher.ts`：
  - **严禁删除或合并 `dispatcher.ts` 跨越 `await` 的多点权限检查（进入前、提交前、返回前、重放）！**
  - 仅当可证明 `state` 的版本/修订与规则集合未变且非重放绕过时，复用 `KnowledgeAccessGate` 的不可变规则描述与索引结构（`rules`、`exact`、`roots`、`sourceDirectories`、`registered` 等），动态检查（`allowScope`、`current()`、`externalRestricted()`、`permits()`、`realpathSync`/`lstatSync` 物理路径与硬链接检查）和撤权判定每次访问照常实时执行。
  - 补单测验证：策略/路径/删除代次变更立即失效规则缓存，在途失权调用在 `await` 后立刻被拒。

### 3. `SemanticRepository` 按 `kind` 的版本化内存读模型
- 在 `packages/vault/src/semantic/repository.ts` 为每个 `kind` 维护版本化内存读模型（缓存解析后的 `Entity[]` 与 `Problem[]`），由仓储自身写入（`create`/`patch`/`delete`）与外部变更失效回调（在 `apps/engine/src/boot-vault.ts` 的 `VaultWatcher` `onChanges` / `onDirChanges` 中联动 `repo.invalidatePaths(...)` 或按目录/类型精准刷新）共同维护。
- **必须 100% 保留既有语义**：未来 schema 版本 `readOnly: true` 只读保护、`ID_CONFLICT` 全部冲突文件退出查询并进 `problemList()`、`BAD_YAML`/`MISSING_ID`/`INVALID_SCHEMA` 诊断、条件写入 `expectedVersion` 与 `VERSION_CONFLICT`、以及 `preparePatch` 落盘前实时核对磁盘版本与 UTF-8。
- 补单测覆盖上述全部语义及外部改写/新增/删除/重命名失效准确性。

### 4. `PlanDatabase` 与 `PlanScheduler` 零风险优化（严守 K10）
- 在 `plugins/automations/src/engine/plan-database.ts` 复用预编译 `Statement`（关闭时清理缓存）、合并同类只读扫描，在 `plan-scheduler.ts` 增加重入保护与无语义风险的查询收敛。
- **K10 硬红线**：严禁切换至 WAL（继续显式拒绝 WAL 与 sidecar 并强制 `DELETE` 日志模式）；保持全部 22 条索引、`INDEXED BY plans_wall_clock`、挂起恢复、`pendingOccurrences` 以及数据包排除规则。
- 核对 `plugins/automations/test/registry-plan-store.test.ts`、`packages/vault/test/package.test.ts`、`plugins/versioning/test/sync.test.ts` 全绿。

### 5. 展示层轻缓存与 `knowledge-zh.json` 懒加载（严守 K12）
- `packages/vault/src/index/knowledge-lexical.ts`：将 83.4 KB 的 `knowledge-zh.json` 改为首次调用懒加载（移除模块顶层急加载，避免未检索启动开销；保持词典匹配结果 100% 一致）。
- 仅对展示用途元数据建立写入/stat 失效轻缓存：`PluginPreferences`（`packages/kernel/src/plugin-preferences.ts`）、`readSettingsFile`（`packages/kernel/src/capabilities/system.ts`）、`toJsonSchema`（`packages/kernel/src/capabilities/define.ts` 按 schema WeakMap 缓存静态描述）、`WebListener` 网卡展示（`packages/kernel/src/server/web-listener.ts`）。
- 补齐 **K12 安全边界单测**：
  1. 外部插件包内容被改动（即使同长度/同 mtime）时强制重信/拒用；
  2. 在途调用失权后被立即拒绝；
  3. 写前真实路径校验不被旧 stat 缓存绕过（符号链接替换立即拦截）。

### 6. 五类存储 × 七种故障完整测试矩阵
- 新增系统化的矩阵测试（例如 `packages/vault/test/storage-recovery-matrix.test.ts` 与/或 `packages/kernel/test/storage-recovery-matrix.test.ts`），覆盖 `performance-engineering.md` 第四节全部 **5 类存储** × **7 种故障条件**：
  - 5 类存储：① 自动化计划与执行（`PlanDatabase`）、② 账本与派生索引（验证清派生索引不删 JSON 账本且可准确重建）、③ FTS 与语义索引（`.huhu/cache/search.sqlite` 与 `SemanticRepository`）、④ 意图回执/幂等/审计（**显式证明 `OperationReceipts` 不与可删派生缓存混淆，未知写入按原键查回执**）、⑤ 邮件消息缓存（清缓存不删草稿与发件事实）。
  - 7 种故障：① 原库可写、② 原库只读且目录可写（不持写锁）、③ 介质只读或普通目录回退、④ Windows 文件句柄占用（`EBUSY`/`EPERM` 模拟或真实锁句柄）、⑤ 磁盘空间不足（`ENOSPC`）、⑥ 进程中途崩溃/取消中止、⑦ 重启重开回读。

## 工程与验证规则
1. 遵守 `AGENTS.md` 零兼容原则：直接替换旧实现，删除被替代的死代码。
2. 遵循 120 列 `.oxfmtrc.json` 格式：修改完毕后对改动文件运行 `pnpm exec oxfmt <改动文件列表>`，保证 `format:check` 无漂移。
3. **测试范围红线**：只运行定向单测，**每次一个文件**（`pnpm exec vitest run <单个测试文件>`）；**严禁**运行 `pnpm test`、`pnpm typecheck`、`pnpm build`、`pnpm knip`、全仓 lint 或 Playwright E2E（全部由 Lead 串行执行）。
4. 禁止自行派发子代理。
5. 将所有改动以清晰提交落在 `feat/a12-restricted-search-and-read-models` 分支，确保 `git status --short` 干净。
6. 在 `t1gw/report01.md` 中写明：最终提交 SHA、改动文件列表、K01/K09/K10/K12 逐项设计说明、逐文件定向单测命令与完整通过数、以及建议 Lead 在 E2 复测与审查时重点核对的清单。
