# A12 Round 2 五项残留诊断与 Round 3 实施方案

2026-12-23 · Windows / PowerShell · 只读顾问 · 结论 **REQUEST_CHANGES**

五条反例在指定源码上均成立。建议分三组直接替换，先把任务写入和删除核实统一到同一次按类型扫描，再收敛持久语料清理和手动清除的结果，最后将每条参与评分的记录绑定到入库源。**不需要修改工作台。** 以下为源码推演、拟定接口及验收要求，未修改产品、测试或派单，未执行故障注入，不能据此签发通过结论。

## 对象、依据和改动范围

- 主检出 `D:\Document\code\huhu` 在 `main`，初查已有其他回执和派单未跟踪。指定检出 `temp\skills-hub\worktree\wt-slot-1` 在 `feat/a12-restricted-search-and-read-models`，工作区干净。用 `git rev-parse HEAD HEAD^ HEAD^^ 'HEAD^{tree}'` 核对，基线 `a4a190e3ea43e696263e3464df6e663187f1db19` → 首轮 `c2bd9a9a12ee67a418af39b042877930c98d8ee6` → 本轮 `da184713ca6325f52ef6516c17bd8b3bb3e24ecc`，树 `0ef33d1f23cbf25d6e65b65037e3a0c6238f1c78`。下文源码行号均指本轮。
- 对照 [首审](../t1gy/report01.md)、[二轮实施](../t1gw/report02.md)、[复审](../t1gy/report02.md)、[顾问派单](task01.md)、[A12 范围](../t1gw/task01.md)、[二轮扩围](../t1gw/task02.md) 与 Change `2026-12-22-product-perfection-overhaul` 的 `tasks/12-restricted-search-bm25-and-read-models.md`、`performance-engineering.md` 第 3.2–3.3 节、第四节。沿用现有强制扫描、写前钩子、SQLite 事务、FTS5、动态守卫和恢复记录，无新依赖、表、迁移、双写或旧入口。
- [A13 原派单](../t1gx/task01.md) 和 [二轮扩围](../t1gx/task02.md) 列出的 `SettingsModule.tsx`、`packages/workbench/test/**`、引擎客户端、Notes UI、HTTP/WS、首页等一律不写。`git diff --name-only a4a190e3 1ab421c1` 核实 `wt-slot-2` 在 `1ab421c1d9ec03f1ce7db59dbc18aae116aeda23` 的实际改动。`StoragePage.tsx` 未出现在 A13 差异中，但 A12 首单明确禁写 `packages/workbench/**`，二轮未解除该禁令。第 3 节走现有错误分支。逐个比较 11 个拟改产品路径和 17 个相关测试路径，均未命中 A13 本轮差异。此结果只覆盖上述两个提交，实施前应重新比对实际分支。
- 建议 Lead 将下表列为 Round 3 精确范围。相对仓库根，V = `packages/vault/src`，K = `packages/kernel/src`，T = `plugins/tasks/src/engine`，N = `plugins/notes/src/engine/knowledge`。新点名的 T 文件与 N 的两个摘要接入点应明确写入派单，不把“与 A13 不相交”视为已有写权限。

| 问题 | 建议修改的产品文件 | 入口、输出和保留项 |
| --- | --- | --- |
| B1、M1 | V/semantic/repository.ts，T/task-dependencies.ts、service.ts、task-deletion.ts | 依赖增删、含前置的新建、模板复用、单删、批删、分类删除和原操作恢复。保留任务写队列、文件版本、只读、确认与通知 |
| B2、#3 | V/index/search-corpus.ts、vault-index.ts、search.ts，K/capabilities/vault.ts | 墓碑快照、监听变更、自写刷新、遗忘、清理与重建。保留只读内存模式、取消、健康告警、外部版本和意图回执 |
| B3 | 同一组索引文件和 K/capabilities/vault.ts，K/knowledge-access.ts，N/access.ts、document-policy.ts | 受限 `vault.search` 的全体评分输入和两次交付核验。保留逻辑路径与实际路径授权、四种回调、原权重、行号、分区与 DTO |

只读跟踪 V/operations.ts、V/write.ts、`apps/engine/src/boot-vault.ts`、K/dispatcher.ts、K/capabilities/health.ts、N/forget.ts、工作台和 Dialog。实施时不改上述文件即可接通下述主方案。测试路径见各节，新增 Notes 引擎验证可放在 `apps/engine/test/storage-recovery-matrix.test.ts`，直接复用现有 Notes 用例时不改其断言。

## 1. B1 · 单文件写入的最后一次图校验

### 时序与根因

T/service.ts:378–405 的 `editDependency` 在图写队列和后置任务写队列中先取图，再写 B。V/semantic/repository.ts:270–285 的 `lookup(..., true)` 在准备时核盘，随后 `scanKind` 把这份结果以稳定修订存回模型。路径不改就直接 `files.write`。V/operations.ts:294–300、365–372 的 `running` 没增加，成功通知 `written` 又在 await 之后。监听批次尚未来时，T/task-dependencies.ts:73–95 的 `assertVersion` 从 `list + problemList` 重算出来的仍是旧图。B 自身的条件写挡不住 A 变化。

两种直写的回调时点不同。V/write.ts:397–420、486–535 中，带回调的创建在建目录后、开暂存文件前同步授权，随后同步发布。已有文件替换在异步暂存结束后、每一次发布尝试前授权，Windows EPERM 延时重试会重新进入回调。T/service.ts:423–450 的创建仅在有前置时有图版本。不能把最后一次扫描提前到排队前或 `preparePatch`，也不能只在首次尝试时置脏。

### 写入决定与发布前的核盘边界

拟定接口如下。`KindSnapshot` 仅返回副本，内部的 `Map` 和解析缓存不外泄。

```ts
type KindSnapshot = { entities: Entity[]; problems: Problem[] }

// SemanticRepository
snapshotKind(kind: KindName, mode: "read" | "verify"): KindSnapshot
private writeDirect(path: string, bytes: Uint8Array, expectedVersion: string | null,
                    beforeCommit?: () => void): Promise<{ version: string }>

// TaskDependencies
snapshot(now = this.clock(), parsedBodies?: Map<string, TaskRegions>, mode: "read" | "verify" = "read")
snapshotForWrite(): DependencySnapshot
assertVersion(expected: string): void
```

1. `snapshotKind` 调用 **一次** `scanKind(kind, mode === "verify")`，对 `entities` 做 `structuredClone`，对 `problems` 逐项复制。用同一枚举结果构造节点和不可用项。删除任务图对全库 `problemList()` 的依赖，保留该方法给健康页。`scanKind` 仍解析当前目录，读每个文件的内容版本，版本相同才复用解析结果。强制核盘开始前将旧模型标脏，异常不得退回旧干净模型。枚举到了文件却读不到时，强制核盘应报冲突或无法核实，不能当作已确认缺失。`checking > 0` 或 `settledRevision === undefined` 时也执行这条严格读取规则。
2. `create` 和原路径 `patch` 只经 `writeDirect` 访问 `files.write`，保留 `expectedVersion: null` 和实际版本两种条件。包装现有同步 `beforeCommit`，在每次调用期间用仓储私有计数 `checking++` 和 `finally { checking-- }`。`scanKind` 取 `const revision = this.checking ? undefined : this.operations.settledRevision`，判断可复用和存回模型都用此值。回调里的普通 `read/list/problemList` 也无法取干净快照，回调内先读再外改再读仍会核盘。不能把本次强制核盘结果以稳定修订发布给回调外。没有回调时不凭空传空函数，保留原异步创建行为。等待直写结束的 `finally` 内失效目标路径，成功后只通知一次 `onWritten`，失败不发写成事件。保留原有改名、删除走 `OperationLog.run` 及回滚修订的逻辑。验收时仓储内 `this.files.write(` 只剩这一处。
3. `snapshotForWrite()` 直接调 `snapshot(this.clock(), undefined, "verify")`。`snapshot` 从 `repo.snapshotKind("task", mode)` 取实体和诊断，内部返回值带上 `problems`，不向 TaskDto 或能力响应展开。`assertVersion` 固定调用 `snapshotForWrite`。需复用同一份结果时，抽出 `assertSnapshotVersion(graph: DependencySnapshot, expected: string): void` 仅做比较，由 `assertVersion` 和带预留 ID 的创建共用。T/service.ts:383、423 用写快照做首次判断，防止旧缓存提前走 `changed:false` 或拒绝合法前置。保留 399–400、448–449 **先执行调用方授权，再核图** 的顺序，不在其间增加 await。最后判断使用的快照不得复用首次写快照。写后仍从新模型取得 `graphVersion`。没有前置的普通创建不做无关的全图校验。预留 ID 的重试另按第 5 节查身份。
4. 图版本仍按有序的 `[id, prerequisiteIds, folderId, problem]` 计算。不可用项改为稳定排序的 `[path, code, entityId ?? idFromFilename(path) ?? null]`，避免自定义文件名的冲突被 `filter(null)` 吃掉。不要把每个实体的文件版本、标题、时间或状态塞进图版本。`plugins/tasks/test/service.test.ts:956–967` 明确要求仅重开前置不改图版本。B 自身仍做文件版本与 UTF-8 校验。有效文件同目录仅改名且图语义未变可以保持图版本，移出任务目录、失去节点、出现诊断或改依赖必须改变它。
5. T/task-batch.ts:69–107 与 T/task-deletion.ts:492–498 继续共用强制核盘的 `assertVersion`。批量重排的 `beforeFinalize` 继续对照本操作写成后的版本，不能用写前图去否定自己的合法发布。保留 V/operations.ts:464、494、531–555、811–814 的回滚与恢复行为。

**证明边界。** 设旧图 G 中 A、B 无边。外部在 399 行回调中把 A 改成依赖 B，后续强制核盘必读到 A 的新内容，得到 G′≠G。抛 `errors.versionConflict(G′)` 后到不了目标发布，B 字节不变，A 的外改保留。创建同理。图写队列约束同库的合作调用，目标版本和路径校验保护实际写入文件。独立外部进程仍可能在最后读完邻项后另写邻项，本方案没有跨文件系统原子快照，不承诺锁住外部编辑器。

### 定向验收

- `plugins/tasks/test/service.test.ts:25–60、670–714` 复用 `setup(undefined, { watched: true })`。预热图并保存 B 原始 Buffer，在 `svc.editDependency({beforeId:A.id,afterId:B.id,expectedGraphVersion:G}, "add", hook)` 的 hook 内用 `patchFrontmatter` 和 `writeFileSync` 直接改 A。分别设反向边、移出目录、破坏 YAML、复制同 ID。不要手工失效、等待 watcher 或调用仓储写接口。期望 `VERSION_CONFLICT`、B 逐字节不变、A 现场保留、无 B 成功事件，新图及诊断正确。追加旧缓存会误走 no-op、正常 add/remove 与重复 add。
- 同文件用 `svc.create(w({prerequisiteIds:[A.id]}), desktop, reservedId, hook)`，让 A 在 hook 内消失或变化，断言无新文件、无创建事件。正常创建可按 ID 回读。`packages/vault/test/repository.test.ts` 覆盖两条直写回调内先读后外改再读、抛错后回读、普通监听热读不增加 `files.read` 次数、别的 kind 不扫描。模拟第二次调用发布钩子，证明每次重新核盘。
- 保留 `plugins/tasks/test/persistence-http.test.ts:426、568、1383、1434` 的真实 Engine 排序、移动、准入及撤权，`packages/vault/test/storage-recovery-matrix.test.ts:426–510` 的临时坏文件、回滚、监听降级与重开。另在 HTTP 夹具按实际服务的写前钩子注入邻项外改，核对冲突响应与第二次独立读图。

## 2. B2 · 清理回执只能来自提交后的磁盘核对

### 反例与另外三条入口

V/index/search-corpus.ts:49–88、103–169 的实际字段名是 `pending`。V/index/vault-index.ts:105–128、394–409 中，已建库且撤回集为空时，`invalidateVisibility(null)` 持锁失败留下 `verified=false, clearPending=true`。解锁后刷新仍存在的 `a.md`，`withdrawals` 为空，`retry → connect` 清掉 `failure`，`terms` 却因未核实而直接退出，`refreshBatch` 只更新内存，结果为空失败集。接着 `invalidateVisibility(new Set())` 也跳过全清。N/forget.ts:527–544、581–595 正是按失败集的 `size` 把 `index` 写成 `failed/cleared`，含仍存在的共享导航文件。

还要封住三个旁路。其一，已有明确待清路径 P，下一次只传另一条或空集，不能遗失 P。其二，已建库后普通缺失路径现在可能只走 `SearchIndex.removePath → corpus.remove`，没有独立的提交后确认。其三，重建期间 `batch` 见事务已开便直接运行，仍存在的投影可能只写入可撤销事务。单改第 407 行或仅保留错误标志都不足以解决这些情况。

### 唯一的清理状态和转换

采用下列职责划分，直接删除旧的 `setVerified + retry + purge(本批)` 调用组合。`SearchCorpus` 独占磁盘义务，`VaultIndex` 独占可见性与内存。下表中 V 是最新快照有效性，F 是必须全清，P 是待核实删除集合，W 是实际屏蔽集合。

| 字段 | 所有者和不变量 |
| --- | --- |
| `requested: ReadonlySet<string> \| null` | VaultIndex 保存最新有效集合的副本，初始空集，null 表示无法核实。`verified = requested !== null`。重连、普通刷新和清空磁盘都不能把它置真 |
| `withdrawn: ReadonlySet<string>` | VaultIndex 的 W。撤回先并入并立即移除 notes、主 FTS 行和分区，只保留原 rowid。解除撤回须等待磁盘对账，再从当前文件恢复 |
| `clearPending: boolean`、`pendingPurgePaths: Set<string>` | SearchCorpus 的 F、P，后者直接替换原 `pending`。`mandatoryPending = F || P.size > 0`。新请求取并集，F 优先于任何路径清理。只有同一次独立提交且核对通过才可减去相应义务 |
| `cleanupFailure?: unknown`、`ioFailure?: unknown` | 分别记强制清理与普通 I/O 失败。`failure` 改只读 getter，优先返回清理错误，再返回第 3 节的手动失败和普通错误。`connect` 只负责取得连接，不能据此清理失败。成功完成对应操作才复位对应错误 |
| `manualClearFailure?: unknown` | 手动清除失败的可重试告警，独立于 F。`cleanupPending = mandatoryPending || manualClearFailure !== undefined`。不让无关的自动刷新继续执行一次已经向用户报错的管理操作 |

建议接口，布尔返回均指本次动作是否得到确认。无持久实例时沿用纯内存模式，不能把“有实例但本次打不开”降格成无实例。

```ts
// SearchCorpus
constructor(files: VaultFiles, verified: () => boolean)
requestPurge(paths: ReadonlySet<string> | null): void
reconcileCleanup(): boolean
private deleteAndConfirm(paths: ReadonlySet<string> | null): boolean
clearExplicitly(): boolean
begin(): boolean
finish(commit: boolean): boolean

// VaultIndex
private reconcileVisibility(): boolean
invalidateVisibility(withdrawn?: ReadonlySet<string> | null): boolean
refreshPaths(paths: string[]): Set<string>
```

- `requestPurge(null)` 置 F，传集合则逐项并入 P。不得先清旧集合。`reconcileCleanup` 无义务直接返回 true，有义务先冻结本次目标 `F ? null : new Set(P)`。在 VaultIndex 层先取消任何持有相关事务的构建，SearchCorpus 的 `finish(false)` 确认回滚或关闭丢弃原连接。回滚异常时保留义务和失败，本次返回 false。禁止在 `batch` 内重入清理。
- `deleteAndConfirm` 复用原 `openCorpus` 的写锁、文件身份、模式和表结构检查。独立 `BEGIN IMMEDIATE`，删全部或逐个 `remove.run`，提交前再 `files.assertWritable()`，`COMMIT` 后要求 `!db.isTransaction`，全清查 `SELECT 1 FROM corpus LIMIT 1`，部分清逐个 `read.get(path)`。仅当全部为空才成功。打开、开始、删除、提交、提交后查询任一步抛错或查到残留都关闭失败连接，保留完整义务。提交已生效但确认失败也可安全重删。全清成功同时清 F、P，路径批次全部查空才减本次集合，不能清 F。若允许同步重入，冻结期间新增请求留在下一批，返回前再次检查是否还有义务。
- `verified() && !mandatoryPending` 才可在 `begin/batch/terms` 使用持久语料。失败时仍可分词到内存，`applyChanges`、脏路径补读、普通 `remove` 和重建都不得绕过此门。`begin` 无法开事务时只构建内存，不能在这次构建途中悄悄重连并零散写入。`finish(true)` 只处理自己成功启动的事务与 `stale`，移除 111–115 行无条件清义务的分支。`finish(false)`、`close`、启动失败均无权结清义务。`attempt` 当前未连接会返回 undefined，成功动作必须显式 `return true`，严格比较 `=== true`。
- 将 `SearchIndex.removePath` 的磁盘副作用与内存删行分开。由 VaultIndex 在 `refreshBatch/applyBatch` 收集本次**实际**失去投影的路径，包括目录展开、改名旧端、大小写别名和读失败清旧行。批内先结束普通写事务，再统一登记并对账。删除后同批又有同名合法新文件时，以最终状态为准，强制撤回始终优先，先删旧行再写新行。读错即使已删缓存也仍返回该路径失败。不要仅凭第 399 行的 `!built || _indexing` 或一次提前 stat 决定删除。普通 watcher 删除可批量执行，不为每个文件单开事务。
- `reconcileVisibility` 先执行全部义务，失败不恢复旧行。成功且 V 为真时，取 `W − requested` 中仍在树中的项，切换屏蔽集合后调用内部 `refreshBatch` 重读，避免递归 `refreshPaths → reconcileVisibility`。`searchCleared` 时不得恢复搜索行。恢复失败的项保留失败标记和待恢复路径，下一次相同快照也要重试。普通批写 I/O 出错需在 `finish` 后判定，不能用旧的 `failure` 是否为空推导本批提交结果。对账和恢复放在普通批次外，同一路径一次回调只尝试一次失败的清理。

| 输入及顺序 | 必须执行的转换 | 返回和可观测结果 |
| --- | --- | --- |
| `invalidateVisibility(undefined)` | 仅销毁分区，不改变 V、W、F、P，不替普通事件确认清理 | 强制义务未完返回 false。`applyChanges` 自身仍为 void，健康告警保持 |
| `invalidateVisibility(null)` | V 置假，保留 W，取消可撤销构建，登记 F，独立全清。旧的在途评分证明立即失效 | 核实空表才 true。失败 F 保持，禁止写回。未知期阻断受限评分，不把 null 当作空授权规则 |
| `invalidateVisibility(S)`，含空集及重复集 | 复制 S，V 置真，W 先并 S，新撤回立即隐藏。登记全部 S 并对账 F、P、S，成功后才恢复差集 | 若 F 为真，即使 S 为空也全清。清理或恢复任一步失败返回 false。失败时保留 W 和最新请求以便重试，不提前放行 |
| `refreshPaths(R)`，F 或 P 未完 | 先重放义务。失败时可更新内存或撤行，但不得回填磁盘。再收集本批新义务 | 未确认时至少返回 `new Set(R)` 并保留本批读失败。R 为空且仍有义务时抛可重试的脱敏错误，避免 `size===0` 被遗忘流程当作成功，不伪造路径 |
| 解锁后 `refreshPaths(["a.md"])`，V 仍假 | 全清并核实空表，F、P 归零，清强制错误。V 保持假，`terms` 仍禁止落盘 | 若投影自身刷新无误，清理失败集可为空，独立连接必须为空。后续给出有效快照才允许持久写。未核实期间不交付历史受限页 |
| 只剩 P，下一次传不相交的 R 或新的 S | 先处理全部 P，不能用清掉 R 代替清掉 P。若 P 中路径已合法恢复，清旧后才从当前字节重新入库 | 失败保留 P 且本次失败。成功检查旧词项消失，仍撤回者必须零行，已恢复者只允许新词项 |
| 正在重建时刷新 | 需要独立删除时先 `cancel → finish(false)`。普通存活投影若只进入可回滚事务，继续登记 dirty，但不得发出持久成功回执 | 已独立清掉的撤回项可成功。仍依赖未提交事务的投影返回失败，构建结束后按原路径重试。普通刷新不能无条件取消用户重建 |
| 重建、取消、关闭和重开 | 开始前重放未结义务。重建失败可退内存并保留警告，取消只关候选库。重开先由 `boot-vault.ts:40–54、99–116` 读当前墓碑，再从真文件全建并清 stale | 无有效快照仍全清。有效快照先清当前 W。没有连续证据时不能凭上次进程的内存标志宣布对账完成 |

**启动及边界。** `this.search = new SearchIndex()` 在首次换代前没有 corpus，已存在的持久库仍须通过独立清理入口处理。重启不能恢复只在内存中的 F/P。旧库在本次首次完整对账前以未核实处理，按当前墓碑、原遗忘记录及全量内容摘要核对存活行并清多余行。若启动时旧库打不开或重建提交失败，保留“未对账”状态，对要求持久确认的调用执行独立全清或返回失败。不得把一次失败的首次构建当成已核实旧磁盘，也不应每次正常重启先删全库，否则破坏 `storage-recovery-matrix.test.ts:209–247` 的无变化不重写保证。`watch/watcher.ts:83–87` 会把首次 build 返回 false 当作启动取消，保留“内存建成”和“磁盘清理已确认”两个不同结论。

**实现时的三个顺序约束。**

- `refreshPaths` 先把请求中仍属 `requested` 的项重新并入 P，即便本地 W 已包含它。打开或清理失败须记住本次失败，后续普通 I/O 成功不能覆盖。普通 I/O 没有历史清理义务时允许重新连接，重连后以本批实际执行并提交的结果复位 `ioFailure`。手动清除失败只由管理调用报告，不能让独立的正常刷新永久失败。
- 用 `pendingRestore: Set<string>` 记解除屏蔽后读失败的路径。新撤回、确实删除、成功恢复或完整重建覆盖该路径时移除。W 已切到新集合后，下一次对账仍须并入这些待恢复项。恢复失败继续隐藏错误行，保留 rowid，不能从上一版正文恢复。
- V/index/vault-index.ts:218–235 在 `refreshBatch(touched)` 后才结束事务。让内部批次返回 `{failed:Set<string>, removed:Set<string>}`，等外层 `finish` 后再核实 removed。若在构建内发生过必须独立删除的事件，先取消构建，不允许旧 finally 提交清理连接。可用 `const started = corpus?.begin() === true` 及是否仍持该构建的 `stale` 判定所有权。已回滚或连接已换时 finally 不再操作事务。

### 定向验收

在 `packages/vault/test/storage-recovery-matrix.test.ts:269–388` 复用 `persisted(root)`、第二连接与 55 篇让出夹具。每一步同时核返回值、`searchCleanupPending`、`searchCacheFailure`、内存命中和第三方只读 SQL。持 EXCLUSIVE 时先验证失败，解锁后再查残留。

1. `a.md`、`b.md` 均存在，原 W 为空。持 IMMEDIATE → null 为 false → 同锁刷新 a 返回含 a → 空快照仍 false → 独立读仍有旧行。分开重置夹具测解锁后先刷新、先空快照、先非空快照三种出口。第一种要求两条旧行皆消失且未核实期不得回填。其余两种核对全清先于任何可合法恢复的写入。
2. 持锁撤回 a，接着撤回 b 或只刷新 b，旧 a 不得遗失。补已建库后物理删除、目录移除、同名重建、仍在的投影和 `refreshPaths([])`。模拟独占打不开、删除失败、COMMIT 前 ENOSPC、真实 COMMIT 后确认查询抛错。即使磁盘已空也要等成功复查再消警。
3. 在 `reindex` 让出时撤回、null、刷新存活投影、取消，分别核对旧内存代次和独立 SQL。按当前墓碑重开、未知快照重开、有效空集重开且仍锁忙，核实无残片发布和无错误成功。保留只读、普通目录、损坏缓存、同分撤回恢复及无变化 `PRAGMA data_version` 用例。
4. 复用 `plugins/notes/test/knowledge-forget.engine.test.ts:398–461` 共享导航场景。对仍存在的 index 投影制造待清失败，`memory.cleanup.read` 的 index 项保持 failed，原 `cleanupId` 走 `memory.cleanup.retry`，独立读确认无旧词、保留其他条目和 Independent annotation 后才 cleared。不要通过换业务键再执行遗忘。

## 3. 新回归 · 手动清除失败、外部版本与提示

**选定契约为磁盘确认后再切换内存。** V/index/vault-index.ts:155–165 当前先 `search.clear()` 和 `searchCleared=true` 再 `purge`。K/capabilities/vault.ts:134–140、159–166、451–514 只在成功时推进外部版本。调用者看见 G 未变，搜索结果却已经消失。`searchGeneration` 是内存搜索对象的 Symbol，`indexGeneration` 是管理操作的外部 UUID，`treeRevision` 属于路径树，三者不能互代。

| `VaultIndex.clearSearch(): boolean` | `vault.clearIndex` 的实际响应 | 内存、代次和工作台 |
| --- | --- | --- |
| 已关闭，抛 `HuhuError("ENGINE_CLOSING", …)` | `ok:false` | 不改状态，不冒充重建 |
| `_indexing` 为真，返回 false | `ok:true, data:{cleared:false}`，只代表建立索引占用 | 不取消构建，不动 G，不清库。现有“正在重建索引”只在此时可达 |
| 可写持久实例未能确认全清，抛下述错误 | `ok:false, error:{code:"WRITE_PARTIAL",retryable:true,details:{reason:"SEARCH_CACHE_CLEAR_FAILED"}}` | 原查询、分区、`searchCleared`、`searchIncomplete`、两个代次均保留，健康 warning。弹窗报错，允许重试 |
| 独立全清确认，或原本是纯内存索引，返回 true | `ok:true, data:{cleared:true}` | 切换空 FTS，`searchCleared=true`，搜索 Symbol 更新，G 仅推进一次。树、notes、标签、反链保留。原能力的只读门禁不变 |

拟在 V/index/vault-index.ts 从 `@huhu/contracts` 引入 `HuhuError`。错误使用固定文字，不传底层异常、路径、词项或 SQL。

```ts
throw new HuhuError("WRITE_PARTIAL", "未能确认磁盘搜索索引已清除。请检查文件占用和可用空间后重试。", {
  retryable: true,
  details: { reason: "SEARCH_CACHE_CLEAR_FAILED" },
})
```

- 先检查关闭和占用，预建 `new SearchIndex(undefined, this.corpus)` 作为空候选，分配失败不动旧对象。`clearExplicitly` 共用第 2 节独立全清与确认逻辑，失败关闭候选，保留已有强制义务，单独记录 `manualClearFailure`。不能在失败的 finally 清旧库。即使 COMMIT 已成功但确认失败，也只说“未能确认”，不能承诺磁盘仍有原行。
- 成功则一次同步交换 `this.search` 并置 `searchCleared`，清相应强制义务和手动警告。旧库退役关闭若报错应单独记录，不能让已交换的状态通过异常逃过版本更新。不存在 await 或调用外部回调的窗口。手动告警还可由**完整、已核实、持久提交成功**的重建解除，单纯重连、刷无关文件、内存重建或取消均不能解除。手动失败绝不能回滚强制撤回，若此前 a 已撤回，仍保持不可见。
- K/capabilities/vault.ts:481–495 保留 admin、high、`durableExternal`、默认不开放、原输入和布尔输出。先 `checkIndexGeneration`，再 `if (!index.clearSearch()) return {cleared:false}`，成功后 `indexGeneration=randomUUID()` 并返回 `{cleared:true}`。让业务错误直接上抛，不要包成 false。保留重建的 runId、开始和结束换代、取消条件。此处 G 保护管理操作，普通文件刷新不借机改写管理版本。外部 G 在失败且内存没变时仍有效，**首次成功之后**旧 G 才应冲突。
- K/dispatcher.ts:366–413、996–998 对普通持久调用保存已知业务失败，`INTERNAL` 可能被归为 unknown。不要自造错误码或把未知写入说成已拒绝。状态未知按原 `intentKey / operationId` 查询，原意图重放不得重复清除。已确认失败后用户主动重试是新的明确操作，不能期望重放已终结失败的原键会重新执行。

**工作台零改动依据。** `packages/workbench/src/engine-client/client.ts:107–164、200–214、242–250` 识别 JSON 中的 `ok:false` 并抛 `CapabilityError`。`StoragePage.tsx:119–120、148–165、272–278、325–357` 的 `setConfirmClear(false)` 仅在正常返回后执行。异常走 `fail`，`finally` 解忙，原确认框持续显示 `error`，`packages/ui/src/components/Dialog.tsx:351–353` 渲染 `role="alert"`。这条链能直接保留“取消”和“确认清除”。按 Modern Web Guidance 核对模态内可读的错误、原生键盘操作与焦点，不增加被模态遮蔽的通知或新 API。只加 `reason` 到成功对象会继续误报。

**精准回归。**

1. `packages/kernel/test/kernel-exposure.test.ts:75–82、118–120、209–224、318–337、858–882` 用 `setup("http", true)`，向外部开放所需能力，取 `vault.info({includeVersions:true})` 的 G 和 `vault.search({query:"kernel"})` 非空结果。桌面在第二连接 IMMEDIATE 下清除，直接断言失败 Result，不能先 `data(...)`。核对第三方 SQL、查询完整数组、G、搜索 Symbol 均未变。解锁刷无关项后仍 warning，手动重试成功后 SQL 空、命中空、计数不变、健康 ok、G′≠G。另一外部请求以旧 G 和独立已授权意图提交必须 `VERSION_CONFLICT`。按新版本重建可回读原结果。
2. 真正建立索引时用可控让出点暂停，只有此时 false。另测关闭、ENOSPC、提交后读回失败、已撤回项叠加手动失败、只读拒绝。替换 `packages/vault/test/storage-recovery-matrix.test.ts:353` 旧 false 断言为抛错，保留 363 行成功及 `packages/vault/test/vault-index.test.ts:621–655` 的重建取消和元数据断言。`plugins/notes/test/knowledge-local-search.engine.test.ts:319` 的成功 DTO 不变。
3. Lead 在 `tests/e2e/shell.spec.ts:2461–2504` 的“设置：数据与存储”流程复验。用测试库完成索引后持锁，键盘打开“清除搜索索引？”并确认，限定 dialog 内断言 alert 含“重试”、无重建或清除成功提示、按钮恢复可用。释放锁后原弹窗重试、读回、重建、取消还焦。真实重建竞争另测。窄屏、Web 和 Electron 分开记录。此 spec 由 Lead 持有，A12 不改工作台测试。

## 4. B3 · 先核实入库源，再决定哪些行参与 BM25

### 缺失的比较

V/index/vault-index.ts:239–290 将当时的原始字节解析成标题、类型、ID、正文、标签。V/index/search.ts:114–121 只保留路径到 rowid 的映射。K/capabilities/vault.ts:386–408 的两次身份都从**查询时**的磁盘取得。若入库为 X，此后落盘 Y，规则改为允许 Y，查询和交付两侧都得到 Y，代次也没变。`SearchCorpus.terms` 的联合摘要仅在 upsert 时执行，且 `search-restricted-fixture.ts:105–114` 用的是完全没有 corpus 的内存索引。只改 SQLite 表、只比较两次 guard 或只过滤 hits 都挡不住 X 进入评分。

### 建议的数据结构和最小接线

采用“每行一份入库凭据，查询复用授权已有的物理身份和本次实际读取的摘要，证明失败直接拒绝整页”。不在读能力里触发写盘，不在遍历 Map 时改索引。以下类型放在 V/index/search.ts 或 vault-index.ts，沿用 V/index.ts:16–18 的导出。

```ts
export type SearchSource =
  | { kind: "text"; fileKey: string; sha256: string }
  | { kind: "path" | "oversize"; fileKey: string }

export type SearchAccess = {
  realRelative: string
  fileKey: string
  strongIdentity: boolean
  dynamic: boolean
  liveSha256?: string
}
export type ObserveSearchBytes = (relative: string, sha256: string) => void

// SearchIndex
upsert(doc: SearchDoc, source?: SearchSource): void
sourceOf(path: string): Readonly<SearchSource> | undefined
// SearchCorpus
terms(doc: SearchDoc, compute: () => string[], sourceDigest?: string): string[] | undefined
// VaultIndex
matchesSearchSource(path: string, access: SearchAccess): boolean
// KnowledgeAccessGate.guard() 返回对象
searchIdentity(relative: string): SearchAccess | false
```

**入库。**

1. 在 Vault 包导出统一的 `searchFileKey(stat: BigIntStats): string`，顺序固定为 `[dev, ino, size, ctimeNs, mtimeNs, birthtimeNs].join("\0")`。两端用 bigint，文件类型、链接数单独核实。逻辑路径由 Map 键绑定，授权取得的库内实际相对路径另存，跨请求不能把别名当成原文件。沿用 V/identity.ts:4–8 对 `ino===0n` 的弱身份判断，时间精度不足或身份不可信时走下文摘要核对。该键不参与准入、撤权或跳过动态规则。
2. V/index/vault-index.ts:14–43、239–290、334–376 统一 build、applyChanges、refreshPaths、dirty 补读和撤回恢复的采集。`readIndexBytes(abs: string, expected: BigIntStats)` 返回 `{bytes: Buffer, source: SearchSource} | null | undefined`，null 仍代表超限，undefined 代表不稳定。首建获取真实 stat，增量用本次已有 stat。删除 `updatePath` 的 `verify=false` 分叉，让事件更新也传 `stat`。打开前核对常规文件与单链接，沿用 NOFOLLOW、NONBLOCK、10 MiB 上限和多读一字节。读取前后 fstat 与最终路径 lstat 必须同一身份、尺寸、时间、类型和链接数。变化或读错走现有失败删行路径，不能给旧字节贴读取结束时的新身份。增长超限只用**重新确认当前已超限**的路径元数据，不能索引截断正文。已超限文件、非文本文件不为摘要打开正文。
3. 正文由实际用于解析的同一个 Buffer 算完整 `createHash("sha256").update(bytes).digest("hex")`，含 BOM、frontmatter 和原换行。不能用 V/write.ts:34–39 截成 16 个十六进制字符的 `versionOf`，也不能只哈希正文。V/index/search-corpus.ts:168–189 用 `Buffer.from(sourceDigest, "hex")` 复用同一 32 字节值，再按原顺序联合 metadata 与 terms。路径型仍按原空正文处理，无需改磁盘 schema 或增加落盘副本。
4. `SearchIndex.ids` 的值直接改为 `{id:number; source?:SearchSource}`。同步修改 `upsert/drop/withdraw/visible` 取号及插入逻辑，FTS 插入成功后才登记相同记录，`sourceOf` 只返回只读凭据。`drop/removePath/withdraw/clear/close` 与行一起释放，`reserved` 永远只留数字。`nextSearch` 自有凭据，一起发布或一起丢弃。`KnowledgeLexicalIndex.add` 和合成 FTS 测试仍可只传 doc。实际 Vault 受限查询遇到无凭据行必须拒绝。保留 `SearchOptions.allow(path):boolean`，无需改变现有通用分词和纯可见库接口。

**授权。** K/knowledge-access.ts:20–49、287–388、426–432 的 `aliases` 已取得实际路径和 BigIntStats，在已有遍历中填充 `SearchAccess`，继续执行逻辑名和实际名双重检查、目录、硬链接、scope、purpose、owner 例外和全部动态判定。`false` 只代表当前拒绝。对当前文件实际执行过 `current/externalRestricted/permits/allowUnregistered` 的路径标 `dynamic=true`。不能把 `revision`、函数对象或“曾经允许”缓存成授权。

- 为 `KnowledgePathRule.current?: (observe?: ObserveSearchBytes) => boolean` 和 `KnowledgeAccessState.allowUnregistered?: (path: string, linked: (path: string) => boolean, observe?: ObserveSearchBytes) => boolean` 增加本次搜索内部的摘要接收器。只有实际核对当前文件的逻辑传入结果。N/access.ts:124–129 的 `verified` 用 `files.read(relative, "sha256")` 同时取得原字节和完整摘要，校验预期摘要后报告。N/access.ts:103、269 两处把接收器传给 N/document-policy.ts:76–90 的 `allowOrdinaryFile(..., linked?: CheckLink, observe?: ObserveSearchBytes)`，复用 `view.live(relative)` 已计算的 `file.sha256`。N/publication.ts:100–106 已做链接和大小校验。保留所有回调结果与检查顺序。只采信本次守卫中**同一路径**的实际读取，不采信用户输入、静态规则摘要、历史内容、祖先和递归 linked 目标的摘要。同一路径出现相互矛盾的证据，按无法核实处理。
- `aliases` 先记录候选身份。若调用动态规则，完成后重新取实际路径和身份，发生变化时在 `allowPath` 返回后抛脱敏拒绝。接收器限定在 `searchIdentity` 一次调用的闭包，不能写进规则描述缓存或跨 await 复用。`allowPath` 现有 catch 会把异常转成 false，因此**源不匹配的抛错必须放在它外面**。若回调读到文件消失、证据冲突或核实时路径发生变化，不能自动当成合法的空行。动态回调没有提供摘要时，走下述单路径核盘。此设计只为共享已经发生的读取新增两个 Notes 后端触点，不改发布格式、Notes UI 或 Dispatcher。

**评分前的决定。** 在 K/capabilities/vault.ts:395–400 的 allow 闭包内按下列次序执行。V/index/search.ts:175–189 必须在检查所有候选后才决定复用旧分区、返回主库或建立新分区。`visible` 的 catch 会销毁原分区并上抛。以统一的 `errors.notFound("资料不存在或不可访问")` 拒绝，不在错误中返回路径、词项、摘要或部分结果。

```ts
const check = (current: NonNullable<typeof guard>, path: string) => {
  const access = current.searchIdentity(path)
  if (access === false) return false
  if (index.searchGeneration !== generation || !index.matchesSearchSource(path, access))
    throw errors.notFound("资料不存在或不可访问")
  return access.realRelative + "\0" + access.fileKey
}
// 初次 allow 保存 Map<string, string | false>，严格用 !== false 判断。
// 交付时同样调用 check，和初次保存的值逐项比较，包括当时为 false 的路径。
```

| 当前状态 | `matchesSearchSource` 的决定 |
| --- | --- |
| 身份缺失、源缺失、逻辑文件已变成链接或实际相对路径与入库路径不符 | 不能用新目标给旧行背书。拒绝整页，等正常监听或显式刷新后重查。已经被守卫拒绝的路径照常排除 |
| 路径型或超限型 | 核实当前仍是相同索引类别。后者必须仍超限。此类行从未使用正文，文件改成可索引文本时不得沿用元数据行 |
| 正文、动态授权已提供本次摘要 | 每次都与行的 SHA-256 比较，即使 stat 完全相等也不能跳过。不同即拒绝。文件身份变化时还须把当前身份和本次读取绑定 |
| 正文、动态授权无摘要，或不可信身份，或 fileKey 与入库不同 | 只对这条已经获准的路径按上述有界读取核验，读取前后身份必须匹配本次 access，完整摘要相等才放行。缺失、超限、不可核验或不同均拒绝。对动态读在授权前后再核对物理身份，拒绝回调内同步换文 |
| 仅静态路径授权，身份可信且与入库完全相同 | 复用本轮守卫已实时取得的文件身份，不再读正文。全库未变时这一支不产生新的正文 I/O |

`fileKey` 是检测变化的证据。它不能在任意文件系统上证明字节恒等。动态内容授权始终校验真实摘要。对不能保证稳定身份或时间可区分性的卷，降级核读或拒页，不许把弱 stat 当作证明。若要求在可伪造**全部**身份字段的匿名静态卷上也保证逐字节一致，且同时禁止核读、没有可信变更序列，则这两个要求无法同时证明。需把该卷列为降级场景，不可宣称全平台零成本保证。

**交付。** 初次取 `generation`，扫描中及入选分区前核对仍为该代，任何同步重入导致换代都终止。保留 K/dispatcher.ts:194–201、237–255、922–929、960–995 的执行后和最外层投影，以及 K/knowledge-access.ts:569–593 的整页投影防线。`bindSearchVisibility` 每次以新守卫重新执行同一核验，检查 active/filterSearch、所有路径的允许或拒绝、实际身份与代次，开始和结束各核一次代次。不得在交付阶段自动改用新身份。授权由拒变允也会改变语料。`invalidateVisibility(null)` 应使在途证明失效，可复用 `SearchIndex` 的代次失效机制。不能因分区内部淘汰而无条件换代，否则并发主体互相误杀。

**时序证明。** X 入库，评分前换 Y，新授权命中 Y → 动态摘要不同，或身份改变后复读不同 → `visible` 尚未取行、复用分区或执行 MATCH 就失败。换成相同内容的新文件 → 新查询能用相同摘要证明本次内容；若替换发生在本次评分后，保存的物理身份不同，仍拒绝旧页。后一次新查询重新绑定新身份才可交付。若 Y 被拒绝，X 在评分前自然排除，不应因隐藏文件变化向无权主体暴露错误。保留 `ORDER BY score DESC, rowid`、kind 在 MATCH 阶段过滤、主库全可见直查和部分可见独立 FTS5。

### 定向验收和性能边界

1. `packages/kernel/test/search-restricted.test.ts` 使用 `fixture`。先拒旧 X，再把 `f.docs[0]` 改成无 rare 的 Y，在**替换后**创建 `verifiedRule` 并追加到 `policy(50)`，不刷新查 CLI。分别测原地等长还原 mtime、原子替换、标题和标签变化、固定 fileKey 的动态摘要变化。断言 `NOT_FOUND`，无路径或旧标题。用 `DatabaseSync.prototype.prepare` 计实际 BM25 执行，失败路径为 0。随后显式刷新目标，按 Y 新建纯可见 FTS，逐项比对完整结果。不能用只适用于等长语料的 fixture `expected` 计算任意改文后的分数。
2. 重复位置 `21/rare`（非命中）、`21/wide`（limit 5 外）、`0/wide`（命中），另加 kind 过滤外、50% 热分区和 100% 主库。覆盖动态普通副本从受管标记变普通、授权回调中同步换文、静态同长同时间替换、丢失、跨域链接、硬链接。保留原 28–87 行四回调 × 三位置、同内容在途替换后下一次成功，135–181 行拒绝再恢复。CLI 与 MCP 交替，不串集合。
3. `packages/vault/test/vault-index.test.ts` 覆盖首建读取中换文、监听增量、自写、超限跨界、撤回恢复、取消换代、清空重建。原 257–259、278 行限定每个路径一次 lstat 或 fstat，增加读后身份核对时，改成逐路径断言**仅访问变更文件、每个正文只打开一次、额外检查只做身份核对**，保留不枚举无关目录、超限不打开、增长不索引截断文本。`packages/vault/test/search-restricted.test.ts` 五档可见度、等分与截断继续按纯库 `toStrictEqual`。
4. Lead 复测 `packages/kernel/test/search-restricted-perf.test.ts:124–210` 固定 10,000 篇、498 条审计种子、limit 5、一次预热五次采样，记录原始成功、失败、超时、p95、RSS 和正文 open/read 字节。`policy(percent)` 仅四个目录规则，0/1/10/50/100% 热查询新增正文读取应为 0，仍允许 O(N) 授权与身份核对。`current-bytes` 仅前 100 条有动态规则，分别计规则已有读取和无摘要回退，禁止扩到其余 9,900 篇。真实 Notes 的 `allowOrdinaryFile` 本身会读文件，单列其原有 I/O，不能把合成基准的零新增读取当成整个 Engine 零读取。
5. 提前核对两项旧测量假设。该 perf 文件 29–52、182–186 行 Linux 将第 1 号文件换成第 3 号文件的同域符号链接，却仍按旧文档入选。新增独立反例验拒页，正常回读在刷新后按实际可索引集合另建对照，不能为保旧基准放行旧行。`search-restricted-stages.ts:105–155、162–187` 仍拦截旧 SQL iterate 和 allowPath，且未透传 guard 的 executing 参数。perf:254–276 仍固定每次全扫和全量插入，和现有 rowid 分区复用不符。由 Lead 保留 A01 原始对照，单独校正诊断探针，透传参数、计实际 source 校验、分区冷建与热命中、空集零评分，不能将旧探针失败算作产品性能，也不能削弱结果、分数与审计断言。

## 5. M1 · 冲突实体退出列表仍代表任务可能存在

### 以声明身份判定存在性

V/semantic/repository.ts:155–175 对一个 ID 的所有合法冲突文件仅产生诊断。T/task-deletion.ts:315–324 使用原路径、可查询实体和 `idFromFilename`。V/semantic/filename.ts:23–26 只识别 `--id.md`。因此原文件改名为 `returned1.md` 再复制到 `returned2.md` 后，两者既不在实体表，也没有可解析的文件名后缀。plugins/tasks/src/shared/dependency-index.ts:17–30 的 `before` 在查找目标存在性之前已保存全部前置 ID，故 `edges` 看不到 A 并不能证明 B 没有保存 A 的引用。

把 `Problem` 改为带判别字段的联合类型，不解析中文消息。在 V/semantic/repository.ts:163 用每个冲突实体的 `e.id` 填充。同一 kind 下每个路径仍各有一条诊断，全部退出 list 和 read。对已读出同 kind 合法声明 ID 但其他字段无效的 `INVALID_SCHEMA` 也保留该 ID，不从错误文本猜 ID。

```ts
export type Problem = { path: string; kind: KindName; message: string } & (
  | { code: "ID_CONFLICT"; entityId: string }
  | { code: "INVALID_SCHEMA"; entityId?: string }
  | { code: "BAD_YAML" | "MISSING_ID"; entityId?: never }
)

export function problemReferencesTask(p: Problem, id: string): boolean {
  return p.kind === "task" && (p.entityId === id || idFromFilename(p.path) === id)
}
```

`problemReferencesTask` 放 T/task-dependencies.ts，复用结构化 ID，保留旧有文件名作为损坏文件的独立保守证据。`snapshotKind` 和 `problemList` 返回副本，健康中心 K/capabilities/health.ts:86–98 仍只用路径和消息。无需改公开 DTO 或删除日志格式。

- `private taskPresent(item: TaskDeleteItem): boolean` 每次强制 `repo.snapshotKind("task", "verify")`，任一原路径存在、有效或只读实体同 ID、`problems.some(p => problemReferencesTask(p, item.id))` 即为 true。枚举/读取失败也不能证明消失，应返回待核实或中止本次核实。原路径检查不能依赖可能吞错误的 `existsSync` 作为唯一否定证据。按类型强制核盘替换旧 `invalidatePaths + list + problemList`，保留 Engine 的同步 removal 订阅。批量同一同步检查点可共享一次扫描，跨 await 或外部钩子必须重取。
- T/service.ts:455–489 的 `createFromRule` 处理冲突时也只看文件名。用同一次强制核盘的结果区分已有、冲突、确实缺失。合法已建任务仍核对来源和输入后返回，冲突按原 `WRITE_PARTIAL` 停止，不能创建第三份。同一预留 ID 在等待写入期间可能重现，在 `createTask` 的调用方授权之后、创建发布前也核对预留 ID 未被其他路径占用。若还有前置图校验，复用这一时点的同一份写快照。保留退休模板检查。
- T/task-deletion.ts:401–436 的删除前钩子在 `options.beforeCommit` 后重新确认当前实体唯一、路径和版本一致、后续项可写，不能对同 ID 冲突继续调用系统删除。收到 removed 后只要 `taskPresent` 为真，保留 `phase:"attempting", result.status:"uncertain", cleaned:false` 并持久化。单删 183–186 行抛 `WRITE_PARTIAL`，`details.deletionId` 指回原记录，批删或分类返回 `needs_attention`。T/task-recovery.ts:81–115 持续冻结相关项。无删除成功事件、无退休模板记录、无清边和删分类。
- T/task-deletion.ts:276–294 的 `verifiedRemovedIds` 复用同一身份检查，冲突仍在时拒绝显式核实。原记录再进入时，即使 `sameEntry` 为真也应先排除冲突再考虑重试，不能因另一副本仍在而重发系统操作。
- **阻止晚到冲突。** 454–478 行二次核实在 `await persist()` 后执行。若此时重现，在生成 steps 前将该项改回上面的 uncertain 并从本次 confirmed 集合排除。513–517 行只标记真正已完成的 confirmed，不能把重现项置 `cleaned=true/conflict`。对其余确认项照常逐项处理，不误删待核实 ID。已有待恢复的边事务先执行 `recoverStep`，再核盘生成本次清理计划。
- 无旧提交证明时，`operations.run(..., {retainCommitProof:true, beforeCommit, beforePublish, beforeFinalize})` 在三个钩子各自的授权后同步检查 confirmed IDs 仍然缺失，`beforeCommit` 另保留原图版本检查。后两个时点只核目标存在性，避免本次已合法改写的边触发自冲突。发现重现时抛冲突停止，按 V/operations.ts:535–558 让未提交步骤回滚，再由外层记录 uncertain、保留恢复问题并持久化。不得在同步钩子里异步写恢复日志。已提交且保留证明的重开分支只消费原证明、核对当前重现并报告待核实，不自动重放清边、不承诺能恢复提交后才出现的文件的旧边。未核实项不得放行分类清理。若无 steps，也须在标记完成前核实。
- `taskPresent` 返回 false 的含义仅是本次核盘未发现该路径或该任务的可识别证据。任意坏 YAML 且文件名完全没有 ID 时无法还原声明身份，不应从不相关的坏文件推断所有任务都存在。对确定的读取错误保守失败，保留坏文件原件。

### 定向验收

1. `packages/vault/test/repository.test.ts:227–233、310–354` 同 ID 的两份自定义文件，`list` 无该任务、`read` 抛 NOT_FOUND、两条 `ID_CONFLICT` 各有相同 `entityId`、路径不同。修改返回诊断副本不污染下次读取。删除一份后恢复唯一实体，全部删除后才无记录。另测不同 ID 冲突不阻塞目标、未来版本、坏 YAML 后缀和无效 schema。
2. 在 `plugins/tasks/test/service.test.ts:1614–1630` 旁新增监听用例，`trash(file)` 将原文件改名为 `returned1.md`，用 `copyFileSync` 生成 `returned2.md`，返回 true。先创建 A 和依赖 A 的 B，保存 B 的原始 Buffer、版本及事件基线。断言 A 原路径消失、两诊断可查、单删 `WRITE_PARTIAL/uncertain`，原记录 `needs_attention`，B 的原始字节、`prerequisiteIds`、输入版本与哈希完全不变，派发冻结，系统删除恰好一次。不要只看 `graph.edges`。
3. 复用 1428–1483 行重启夹具，按原 `operationId` 恢复。两份或剩一份时 `verifiedRemovedIds:[A.id]` 均拒绝，普通 resume 不清边。全部移出并明确核实后只清 A 的边，保留其他依赖，不再次回收。另测原路径被占、与其他成功项混合、自动化模板不生成第三份。
4. 在 removed 结果持久化之后、清边 `beforePublish` 和首步完成后分别注入双副本，断言未写入或回滚、待核实与字节一致。另保留 1230、1428、1599–1630 行正常回收、永久确认、丢回执和单份重现。已提交证明恢复用例核对不重复执行。

## 交付次序与复审签收

按 `B1 + M1 → B2 + #3 → B3` 落地。每组同批替换旧调用、状态和断言，最后在同一候选提交复核全部五条反例。先锁定行为测试，再实施并保留首次失败和修复依据。建议复审重点看以下五份证据。

| 问题 | 必须交出的最小证据 |
| --- | --- |
| B1 | 写前 hook 内外改、冲突响应、A/B 原件、成功回读与普通热读计数 |
| B2 | null → 锁忙 → 刷新 → 恢复的逐步状态、独立连接 SQL 和原 cleanupId 回执 |
| #3 | 两个调用方的 G、错误、查询、重试后 G′ 与旧 G 冲突，弹窗内失败和重试 |
| B3 | 旧行在 MATCH 前被拒、纯可见库逐项相等、同内容在途拒绝与后续成功、L3 读取计数 |
| M1 | 两条结构化诊断、原删除记录、B 字节及引用、恢复前后系统调用次数 |

实施者在 Lead 核实资源和共享验证名额后，以 `pnpm exec vitest run <单个文件>` 串行执行各节涉及的定向文件。HTTP 文件筛选至少含“依赖能力并发防环”“批量重排”“排序”和新增用例，不能只沿用二轮的四条筛选。另保留 `packages/vault/test/operations.test.ts`、`packages/vault/test/search.test.ts`、`packages/kernel/test/knowledge-access.test.ts`、`packages/kernel/test/dispatcher.test.ts`。Lead 负责整合后的类型、构建、平台差异、E2E 和同条件 L3 双侧复测。不得用单测通过代替磁盘、授权与工作台回读。

**本次验证范围。** 仅执行只读 Git、源码及派单核对，含 `git status --short --branch`、`git worktree list --porcelain`、`git rev-parse`、`git diff --name-only`、`git diff --check c2bd9a9a1 da184713c` 和定向调用方检索。二轮差异检查无输出。按项目要求执行 Modern Web Guidance 的 search 和 retrieve。二轮回执中的 536 通过、5 个平台跳过及 HTTP 64 个未选中均属历史证据。本次没有启动单测、故障实验、类型检查、构建、打包、E2E、桌面、性能或其他重负载任务，没有本次实跑的通过、失败、跳过或仍在执行的验证。仅写本报告，无提交、推送或新增检出。
