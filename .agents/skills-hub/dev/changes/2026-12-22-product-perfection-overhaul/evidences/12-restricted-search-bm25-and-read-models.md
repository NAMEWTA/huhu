# A12 · 受限检索、读模型与恢复验证

## 2026-12-30 01:40 · 顾问复核：90,000 次系统调用根因、两步优化路线与 2,000 外改分片建议

对 `packages/kernel/src/capabilities/vault.ts:273-365`、`packages/kernel/src/dispatcher.ts:174,836`、`packages/kernel/src/dispatch-results.ts:56`、`packages/kernel/src/knowledge-path-aliases.ts:58-70` 及 `packages/kernel/test/search-restricted-stages.test.ts` 进行第一性原理复核，结论如下：

1. **L3 受限检索（100% 可见 p95 = 3,753 ms vs 目标 ≤ 25 ms，且慢于旧端 2,363 ms）的物理根因**：
   - 独立 BM25 索引仅需 **6.73 ms**（0–100% 全档均 ≤ 12.74 ms，完全达标）。
   - 瓶颈 100% 来自单次查询执行了 **3 轮完整 10,000 篇同步物理路径核验**：Pass 1（`vault.ts:298-322` 首筛，1,465 ms）+ Pass 2（`dispatcher.ts:836` 执行投影调用 `verifyVisibility`，1,301 ms）+ Pass 3（`dispatcher.ts:174` 返回投影再次调用 `verifyVisibility`，1,354 ms）。合计 **90,000 次 OS 系统调用**（含 **30,000 次重复打开/查询同一个 `vaultRoot`**）。在 Windows NTFS 上，90,000 次系统调用不可能压到 25 ms（摊到每核验仅 0.83 µs，违背 Win32 内核态切换物理下限）。
2. **两步可执行路线（见 [decisions.md](../decisions.md) D-06b）**：
   - **第一步（零风险立即可做，立减 ~66% 系统调用）**：① 对非重放且在 `execute()` 末尾已同步完成 `projectKnowledge(..., true)`、返回 `dispatch()` 期间无新 `await` 的 `vault.search`，合并 Pass 2 与 Pass 3（保留重放与委派路径的独立返回复核）；② 单次同步段内仅在段首/段尾核验 `vaultRoot`，消除 30,000 次重复 `vaultRoot` 句柄开关。预计可将 100% 可见从 3,753 ms 降至 **~600–1,000 ms**（显著优于旧端 2,363 ms）。
   - **第二步（冲击 ≤ 25 ms 或确认口径）**：当前 `search-restricted-stages.test.ts` 已把“三轮全量逐文件 `realpath + rootRealpath + lstat`”写死为测试断言，与 25 ms 目标形成硬冲突。需用户明确二选一：① 严守 K12 对全部 10,000 篇非命中文档逐轮零信任 `nlink` 校验，在完成第一步后将全可见零信任校验 SLO 与纯 BM25 索引（6.73 ms）分列；**或** ② 在 `VaultWatcher` 健康连续观测前提下，采用目录级批量校验（验证 40–100 个父目录无重解析点 + Win32 `FindFirstFileExW` / `NtQueryDirectoryFile` 批量核对目录项）+ 仅对 Top-K 命中项做完整 `realpath + lstat(nlink===1)`（watcher 降级或动态规则时自动回退全量核验）。
3. **2,000 外部文件变更阻塞（821 ms vs < 50 ms）的更优解法**：
   - 先前 CPU profile 已定位同步长尾在 `SearchCorpus.finish → syncProjections`（一次性同步提交千余条）与批量物理确认（127 ms）。建议将磁盘语料写入、投影同步与物理确认拆为 **≤ 64 条/片的时间片事务（每片 ≤ 15 ms 让出事件循环）**，通过代次原子切换保持读一致性，避免单 tick 阻塞超过 50 ms。

## 2026-12-29 · 规则为空的受管目录

`86e8b7e4b`。权限守卫只在静态受限策略、合法目录位于受管根内且整份路径规则为空时，直接排除这一组。逐个逻辑名原本就会在普通读取回调前拒绝。保留目录边界和大小写处理。所有者、相似前缀、普通动态规则、祖先或子项授权仍走原检查。逐次重新载入授权，返回前无法再证明整组拒绝时恢复逐文件复核。独立审查后补充了权威发布、冻结选择和动态正文回调共存的用例。

Windows x64 D 盘独立桌面，`24ad070ab` 加同一三文件差异。`q750-red` 仅加测试，5 过 1 败。200 份文档、4 个目录、同一 CLI 全匹配，匹配结果和总数都为空。原实现调用 `searchIdentity` 600 次，修复后 0 次。未发布的普通动态回调仍有 600 次。仅保留两篇根外文档的混合场景对普通文档完成 3 轮身份复核，并对每篇实际正文观察至少 3 次。没有推算万篇全可见时延，L3 25 ms 目标仍未达成。

逐文件 `node node_modules/vitest/vitest.mjs run packages/kernel/test/search-<名称>.test.ts --maxWorkers=1`。`q751` 的 `parent-denial` 6/6，`q752` 只扩该测试后 7/7。其余 9 份保持相同生产文件，`dynamic-recheck` 1，`restricted` 24，`path-policy-parity` 1，`cooperative-identity` 7，`path-syntax-integration` 1，`observation-lifetime` 3，`scope-values` 1，`confirmed-relative` 3，`restricted-stages` 3。按最终用例去重 51 过、0 败、0 跳过。格式、lint、kernel TypeScript、`node scripts/check-source-size.mjs` 均通过。

## 2026-12-29 · 索引读取的目录复核和可取消线程

`c15f34374` 复用原有 Windows 目录身份解析。打开前、读前、读后三次分别核对父目录和根，不缓存路径，保留只读根绑定和 `statPath` 的 ENOENT 判断。可被强制结束的工作线程仍用单次 `realpathSync.native`。独立复核指出线程中断可能跳过裸句柄关闭，未观测到真实泄漏。`q670-worker-red` 在模拟工作线程走入了原生绑定，`q670-count-red` 的弱身份重读计数为 0，预期 6。测试探针改在解析函数处计数，委托给 Node 不重复计时。

Windows D 盘独立桌面，`7d26867bf` 加该提交 8 文件差异。`q671` 逐文件 `node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`，search-identity-path 6、search-restricted-stages 3、search-directory-identity 2、initial-index-workers 14、index-root 36、vault-index 29 通过，共 90 过、0 失败、1 项因 Windows 文件符号链接权限跳过。取消后改名再重建已测。改动文件 oxfmt、oxlint 及 vault、kernel 两包 TypeScript 通过。

`q663` 与 `q665` 分进程的 6 次热读中位为 1151.19 / 1213.48 ms，方向不稳定。`q671-pair` 用相同进程、相同目录交替执行旧版和新版 `readIndexBytes`，每轮逐个读取根与 20 个子目录下合计 2,001 份合成 Markdown，核对正文逐字节相同且摘要长度 64，每侧 9 轮各 18,009 成功，0 失败。首轮各 1799.08 / 2032.57 ms 单列。随后两种先后顺序交替，8 组旧版 [1762.65, 1351.48, 1734.5, 1638.25, 1733.34, 1873.3, 1782.25, 1806.61]，新版 [1400.64, 1331.38, 1339.19, 1298.43, 1343.44, 1397.24, 1653.26, 1522.64] ms，中位 1748.58 / 1370.34 ms。日志 SHA-256 `f273c510f97794f9c6845f199e38399fd2aa716249a95be81d09015d0f950652`。结果限于这段同步读取，不能推导首建、整库启动或受限搜索已达标。

## 2026-12-28 · Windows 每次访问都重新核实路径

`0f092cc79` 在普通 Windows 64 位盘符路径上复用 Vault 的 Koffi 依赖。沿用 [libuv 1.52.1 的打开方式](https://github.com/libuv/libuv/blob/v1.52.1/src/win/fs.c#L2815-L2884)，用固定容量执行一次 [GetFinalPathNameByHandleW](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getfinalpathnamebyhandlew)，省去单独查询长度。各轮仍分别核对文件与根，动态授权返回后重新读取，未跨访问缓存。出现实际观察错误、异常返回名或关闭失败时本次拒绝。特殊路径、[Node 权限模型](https://nodejs.org/docs/latest-v24.x/api/process.html#processpermission) 和不适用的平台沿用 Node。绑定初始化失败发生在首次访问文件前，仍可使用 Node。

Windows x64 主检出 `b271a6b87` 加本次差异。u454-red 在调用者接入前未触发注入失败，失败 1、未选 23。u454-lint 首报 finally 中的返回，移到关闭之后。u455 的 12 个单文件 Vitest 依次覆盖原生路径、受限检索、动态复查、观察生命周期、展示路径、分段计数、拒绝与库内检索，共 70/70，0 跳过。分段断言区分了 Node 回退。定向格式、lint、vault 和 kernel 类型检查通过。u456-permission 将当前解析入口打包后启动真实 `node --permission` 子进程，仅允许读取入口与一个测试文件。允许项与 Node 路径相同，另一项和 Node 都返回 `ERR_ACCESS_DENIED`。未用模拟结果替代拒绝验证。

先导实验 u451-path-pair 在 `18211bed1` 上用临时驱动比较纯路径解析。Windows x64、Node 24.21.0、libuv 1.52.1、Koffi 3.3.8，合成目录。长路径、Unicode、硬链接、删除、目录联接和改指向等 11/11。每档预热 1 对、热测 6 对，交替先后，全部成功。万文件每轮三遍，文件与根各查一次，毫秒取最近秩。仅是组件开销，不能代替完整检索。

| 可见比例 | 解析次数 | Node p50 / p95 | Koffi p50 / p95 |
| --- | ---: | ---: | ---: |
| 0% | 0 | 0.00 / 0.00 | 0.00 / 0.01 |
| 1% | 600 | 55.79 / 81.15 | 28.36 / 53.25 |
| 10% | 6000 | 379.88 / 427.95 | 225.04 / 298.04 |
| 50% | 30000 | 1905.51 / 2426.52 | 1281.39 / 1562.09 |
| 100% | 60000 | 3785.13 / 3958.97 | 2631.77 / 3057.47 |

### 0f092cc79 整程复验

`node run.mjs --root <检出> --phase dispatcher,index --label e2-456-dispatcher --power unknown --idle shared`。同一 D 盘 Windows x64 隔离检出，核对下节 11 个驱动模块的 SHA-256 均相同。调度 255/255，独立索引 51/51，无失败、超时或跳过。每档 40 个热调度、10 个索引样本。按可见语料逐次比对命中顺序与评分，毫秒 p50 / p95，索引分项含首次建分区。

| 可见度 | 81ed9dc1d | 878dec91a | 0f092cc79 | 本次独立索引 |
| --- | ---: | ---: | ---: | ---: |
| 0% | 36.36 / 69.83 | 1.05 / 1.80 | 0.66 / 1.05 | 0.24 / 2.50 |
| 1% | 61.17 / 148.77 | 44.67 / 83.79 | 31.44 / 63.76 | 1.20 / 4.38 |
| 10% | 214.50 / 413.58 | 365.06 / 480.48 | 400.23 / 550.72 | 1.81 / 12.74 |
| 50% | 1061.39 / 1538.63 | 1883.79 / 2565.13 | 1741.82 / 2033.91 | 2.43 / 61.03 |
| 100% | 2021.58 / 2363.73 | 4091.11 / 5328.57 | 3235.56 / 3753.27 | 2.66 / 6.73 |

完整调度与独立索引的 worker 峰值 RSS 分别为 288653312、203878400 字节。相对上一批，1%、50%、100% 的热调度 p95 降低，10% 升高。只有 0% 达到 25 ms，10% 至 100% 仍慢于旧端。不能只计索引时间或取消身份、授权复查。报告 `e2-reads-415/e2-456-dispatcher-20261228T104425973Z-8e63bd87/report.json`，SHA-256 `dbb4b009d690e22256ff64fd138f53b2dbbdd73597749e06cdc61a85df223314`。

## 2026-12-28 · 同一驱动复验五档可见度

Windows x64，独立桌面，Node 24.21.0，电源未知、机器共享。`878dec91a` 执行 `node run.mjs --root <检出> --phase dispatcher,index --label e2-446-dispatcher --power unknown --idle shared`。与旧对照和上轮的 11 个驱动模块逐一核对哈希相同。三次调度各 255 项全过，另本次索引阶段 51 项全过，均无失败、跳过、超时。每次检索按返回顺序对照纯可见语料及得分。表中每格为毫秒 p50 / p95，升序取 ceil(p × n)。

| 可见度 | 81ed9dc1d | 639cf5c36 | 878dec91a | 当前独立索引 |
| --- | ---: | ---: | ---: | ---: |
| 0% | 36.36 / 69.83 | 0.76 / 1.36 | 1.05 / 1.80 | 0.17 / 1.68 |
| 1% | 61.17 / 148.77 | 48.34 / 101.25 | 44.67 / 83.79 | 0.59 / 2.40 |
| 10% | 214.50 / 413.58 | 448.79 / 619.90 | 365.06 / 480.48 | 0.80 / 12.89 |
| 50% | 1061.39 / 1538.63 | 2429.02 / 3175.84 | 1883.79 / 2565.13 | 2.87 / 60.24 |
| 100% | 2021.58 / 2363.73 | 4489.20 / 5358.72 | 4091.11 / 5328.57 | 2.87 / 10.74 |

完整调用每档 40 个热样本，8 类查询各 5 次。末列仅为独立索引分项，10 个样本包含首次建分区，不含主调度的全部现场授权和身份检查，不能替换前列。三次调度 worker 峰值 RSS 依次为 476999680、288468992、286003200 字节。独立索引本轮 203145216 字节。共享主机、单进程口径，不含监督进程。

仅 0% 满足 25 ms。10%、50%、100% 热搜索仍慢于旧对照。不能用排名后复查命中项替代所有可见文件的确认，非命中和被截断的行也决定返回分数。若采用文件变更版本证明，须覆盖同路径替换、跨目录硬链接、根目录变化、漏报与撤权，并通过同口径复验。

原始报告 `e2-reads-415/e2-446-dispatcher-20261228T093528718Z-4da1bfd4/report.json`，SHA-256 `fe99106e632f2d60445c62bb4ddc424f1580d2503064efbe93395be66676459b`。

## 2026-12-28 · Windows 检索命中的文件核对

`6f35f4383` 把已有的 Windows 精确路径核对用于检索命中。只在一次核对内共享末项状态，保留真实路径、文件身份及授权的逐轮重查。目录别名、UNC、设备路径与拼写不一致继续逐段解析。首个文件观察失败时拒绝，不能用第二次成功覆盖异常。该改动只影响命中投影，没有把全体可见语料的三轮复核缩减为只查匹配文件。

Windows x64 独立桌面，主检出增量。`node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`，逐文件，无跳过和超时。首次 `f03118ac2` 加 u440-restrict-red 5 过 2 败，精确路径未走原生分支，另有模拟实现残留。隔离模拟后，`4d18fef49` 加 u441-projection-red 7 过 3 败，首次 EIO、EACCES 与多链接均可被下一次检查掩盖。

| 复验批次 | 文件 | 通过 |
| --- | --- | ---: |
| u442-proj | `packages/kernel/test/search-projected-hit-native.test.ts` | 12 |
| u442-search-restricted | `packages/kernel/test/search-restricted.test.ts` | 23 |
| u442-search-restricted-stages | `packages/kernel/test/search-restricted-stages.test.ts` | 3 |
| u442-search-observation-lifetime | `packages/kernel/test/search-observation-lifetime.test.ts` | 3 |
| u442-search-dynamic-recheck | `packages/kernel/test/search-dynamic-recheck.test.ts` | 1 |
| u442-knowledge-matched-path-projection | `packages/kernel/test/knowledge-matched-path-projection.test.ts` | 4 |
| u442-search-confirmed-relative | `packages/kernel/test/search-confirmed-relative.test.ts` | 3 |
| u442-search-path-policy-parity | `packages/kernel/test/search-path-policy-parity.test.ts` | 1 |
| u442-search-parent-denial | `packages/kernel/test/search-parent-denial.test.ts` | 5 |
| u442-vault-search | `packages/vault/test/search-restricted.test.ts` | 14 |

以上 10 文件同基点加修正共 69 过、0 败。再补核对 UNC 与设备路径的 u443-projection 12/12，复跑不累加。u442-kernel 的包类型检查和 u442-tests 的根测试类型检查通过。测量非空语料仍须按完整 dispatcher 计时，不能用命中投影的耗时代替。

## 2026-12-28 · 单读与拒绝边界复验

Windows x64，独立桌面，`720f96686` 与 `3cd5ddc0f` 使用同一套 11 个模块。`node run.mjs --root <检出> --phase reads,restricted --label e2-427-reads --power unknown --idle shared`。每阶段固定 10000 笔记、2000 任务和 50000 字节长文。两次均按实际命中对照，含拒绝、撤权和关闭工具。各 75 项普通检查及 200 项受限检查通过，无失败、超时和跳过。单位 ms。

| 操作 | 每版次数 | 旧 p50 / p95 | 新 p50 / p95 |
| --- | ---: | ---: | ---: |
| hot.notes.read | 30 | 5.53 / 13.79 | 5.65 / 10.80 |
| hot.tasks.read | 30 | 5.06 / 6.85 | 4.69 / 6.26 |
| hot.tasks.list | 3 | 62.63 / 65.54 | 81.05 / 81.25 |
| hot.notes.list | 3 | 27.19 / 31.74 | 32.75 / 34.53 |
| access.0.notes.denied | 30 | 0.99 / 1.52 | 0.63 / 1.12 |
| tool.tasks.read | 30 | 2.97 / 4.09 | 1.80 / 3.08 |
| access.1.notes.read | 30 | 6.54 / 7.76 | 3.07 / 8.02 |
| access.10.notes.read | 30 | 4.18 / 5.73 | 3.04 / 5.42 |
| access.50.notes.read | 30 | 6.68 / 71.44 | 3.11 / 10.01 |
| access.100.notes.read | 30 | 5.43 / 8.70 | 3.32 / 6.19 |

本轮各组受限笔记单读 p95 均低于 15 ms。50% 组上次 71.44 ms，仍保留原样本。列表每组仅 3 次，任务列表本轮 p95 升至 81.25 ms。未在此轮测量非空全文检索，25 ms 目标仍缺成功证据。两阶段工作进程峰值 RSS 分别为 641912832 和 673964032 字节，不含子进程。

- e2-416-reads SHA-256 `714925c201f456fc2062ab230cc79d126288639af597c640a0782d058dfcbc9f`
- e2-427-reads SHA-256 `2354a4aecb08cfced0f7c5980101a66a86a5d4c43d7c9799910951a7813e2d3d`
- v-k12-427 运行 `pnpm exec vitest run apps/engine/test/external-plugins.test.ts --maxWorkers=1`，34 过，1 跳过，0 败。

## 2026-12-28 · 在本次读取内核对句柄与名称

`3cd5ddc0f`，Windows x64，主检出 `01f2a3a05` 加本次读取差异，独立桌面。u424-live-red 的 knowledge-document-policy 6 过、2 败，逐次解析两遍真实路径，路径解析后同名等长替换未被拒绝。

逐段检查返回本次的末项状态。读取仍现场解析真实根和目标，读前、读后核对同一文件描述符，再按文件名查询。共用索引的 6 个文件字段和长度上限外 1 字节的读取方式。文件须为单链接普通文件，缺失、超过上限、多链接和根目录失效分开处理。根失效在异常和提前返回时也通知监听者。取本次真实读取的完整摘要，不跨读取或授权轮次复用。保持写前检查和同名替换反例。

`node node_modules/vitest/vitest.mjs run <单文件> --maxWorkers=1`，12 文件共 140 过、0 败、0 超时、0 跳过。u426 对 11 个文件的格式、静态检查和 vault、kernel、notes 三个 tsconfig 的 `tsc --noEmit` 均通过。

| u425 | 单文件 | 通过 |
| --- | --- | ---: |
| access | `packages/kernel/test/knowledge-access.test.ts` | 7 |
| auth | `plugins/notes/test/knowledge-authorization.engine.test.ts` | 6 |
| kernel | `packages/kernel/test/search-restricted.test.ts` | 23 |
| live | `plugins/notes/test/knowledge-document-policy.test.ts` | 10 |
| path | `packages/vault/test/ordinary-read-path.test.ts` | 7 |
| proj | `packages/kernel/test/search-projected-hit-native.test.ts` | 5 |
| publish | `plugins/notes/test/knowledge-publication.test.ts` | 9 |
| restricted | `packages/vault/test/search-restricted.test.ts` | 14 |
| snap | `packages/kernel/test/index-snapshot-responsiveness.test.ts` | 5 |
| stages | `packages/kernel/test/search-restricted-stages.test.ts` | 3 |
| storage | `packages/vault/test/storage-recovery-matrix.test.ts` | 36 |
| watch | `packages/vault/test/watch-native-fresh-snapshot.test.ts` | 15 |

受限检索的初筛和两次最终复核仍独立，连零命中也要逐次核对可见语料。完整摘要与逐次复核无法从旧句柄或旧状态中推断。针对 10000 条完整可见语料，25 ms 分摊到 30000 次复核约为每次 0.83 微秒，尚未含排名。此轮通过的是文件身份和行为测试，性能按独立实测判定。

## 2026-12-28 · K12 核对与同口径 L3 单读对照

外部扩展的 v-k12-400 在 `85716cffd` 单 worker 执行 `pnpm exec vitest run apps/engine/test/external-plugins.test.ts --maxWorkers=1`，34 过、0 败、1 个平台跳过。覆盖等长、同 mtime 替换包后的重新信任，以及真实 HTTP 和 CLI 在途撤权后拒绝写入。写前路径复验见下节的 36/36。三种反例都执行到目标断言。

Windows x64，独立桌面。`81ed9dc1d` 的 win-base24 和 `720f96686` 的 e2-416-reads 逐项核对 11 份 E2 驱动的 SHA-256，前后均相同。`node run.mjs --root <检出> --phase reads,restricted --label e2-416-reads --power unknown --idle shared`。各使用 10000 笔记、2000 任务与 50000 字节长文。先验证索引、列表和单读命中，再做相同的热操作。分位取升序向上取整，单位 ms。

| 操作 | 每版次数 | 旧 p50 / p95 | 新 p50 / p95 |
| --- | ---: | ---: | ---: |
| hot.notes.read | 30 | 10.59 / 16.90 | 5.53 / 13.79 |
| hot.tasks.read | 30 | 959.76 / 1530.65 | 5.06 / 6.85 |
| hot.tasks.list | 3 | 1156.91 / 1362.50 | 62.63 / 65.54 |
| hot.notes.list | 3 | 46.74 / 61.94 | 27.19 / 31.74 |
| access.0.notes.denied | 30 | 2.12 / 2.72 | 0.99 / 1.52 |
| tool.tasks.read | 30 | 936.52 / 1416.72 | 2.97 / 4.09 |
| access.1.notes.read | 30 | 9.40 / 11.72 | 6.54 / 7.76 |
| access.10.notes.read | 30 | 5.59 / 9.30 | 4.18 / 5.73 |
| access.50.notes.read | 30 | 6.48 / 10.25 | 6.68 / 71.44 |
| access.100.notes.read | 30 | 5.78 / 10.61 | 5.43 / 8.70 |

两侧各 275 过、0 败、0 超时、0 跳过。其中普通读取各 75 过，受限读取各 200 过，包含拒绝、撤权与工具关闭。工作进程峰值 RSS 不含子进程，普通读取旧 545443840、新 586100736 字节，受限旧 653873152、新 557248512 字节。

普通单读均在 15 ms 内。50% 可见的笔记 30 次都成功，p95 超额，三个最慢样本分别 39.0、71.4、369.2 ms。未排除长尾。下文 `639cf5c36` 的五档分发器、索引、监听、导入与取消结果仅适用于当次代码。编辑与 SFTP 的两侧对照见 [A19](19-flagship-notes-tasks-automations-polish-and-split.md) 与 [A20](20-terminals-homecli-and-ssh-virtual-sftp-split.md)。本票已核对反例并记录分项对照。A24 仍须在统一提交复测真实检索、受限单读及其他未达标预算。

报告 SHA-256 如下。

- win-base24 `913eef681e8be90ed7d51558a24c19f1681c31a603a7774333b70a588dab9be1`
- e2-416-reads `714925c201f456fc2062ab230cc79d126288639af597c640a0782d058dfcbc9f`

## 2026-12-28 · K12 写前路径复验

Windows x64 独立桌面，干净检出 `d37181bbce47b6e10a215e9bd28ec8a1aaad8142`。v-matrix-414 运行 `pnpm exec vitest run packages/vault/test/storage-recovery-matrix.test.ts --maxWorkers=1`，36 过、0 败、0 跳过。包含读取优化后在写入前把同名目录替换成库外链接，写入被拒绝且外部内容不变。配合普通读取和版本读取的反例，不把只读检查当作写目标验证。

## 2026-12-28 · Windows 读取时固定本次库根

`a0deda983` 用于普通文件读取与知识快照读前检查。仅对本机 Windows、规范拼写、非受保护段、普通单链接文件采用原生精确路径判断。每次先确认库根，观察目标状态，最后再确认真实路径。缺失仍向上探测，不能仅凭旧状态复用路径。写目标沿通用解析，写入前的版本读取也会重新执行本次读取检查。未增加权限、摘要或文件状态缓存。

独立桌面，主检出 `85716cffd` 加对应差异。`node node_modules/vitest/vitest.mjs run <单文件> --maxWorkers=1`。u401-ordinary-red 3 过、1 败，普通读取尚未使用原生复核。第一版优化将真实文件解析提前。u403red-during 返回数值链接数，误走通用分支，1 过、4 未选。u403b-during 按当时实际选项返回大整数，目录中途改为库外联接时未报错，1 败、4 未选。调整顺序后，夹具按实参返回匹配类型。u403-auth 的发布凭据读取实际带 read 意图，旧参数断言失败，5 过、1 败。修正期望并改为无论意图都禁止缺失治理目录时访问下层提交。

u403c 的 ordinary-read-path 5/5，knowledge-authorization.engine 6/6。u403 的 paths、path-missing-probes、search-projected-hit-native、index-snapshot-responsiveness 各 5/5，search-directory-identity 1/1，watch-receipts-perf 9/9。八个文件共 41/41。保留同轮状态检查中途和两轮读取之间替换目录、缺失、I/O 异常、多链接与撤权反例。

## 2026-12-28 · 列表授权与交付检查

`ee7e285f3` 对 Windows 的 notes.list 文件行和 vault.indexSnapshot 文件条目采用同一套普通文件判断。每次投影独立检查文件与库根的实际拼写、普通文件和链接数，其他形状继续原解析。检索和读文件授权策略未改。两轮交付间即使版本戳未动也要重新授权。

Windows 独立桌面，主检出 `bac0b955b` 加该差异。Vitest 单 worker 逐文件。u397-listing-red 两个列表用例未观察到预期的原生路径检查，2 败、1 过、2 未选。修订后 u399 的 search-projected-hit-native 5/5，index-snapshot-responsiveness 5/5，knowledge-access 7/7，knowledge-matched-path-projection 4/4，search-path-syntax-integration 1/1。含首次投影后撤权，第二次交付剔除该行。`85716cffd` 上 v-k12-400 外部插件 34 过、1 平台跳过。上述结果不代表 L3 检索预算通过，编辑器本轮回读失败见 [A19](19-flagship-notes-tasks-automations-polish-and-split.md)。

## 2026-12-28 · 索引内核、导入复测和持久写入失败

Windows x64，旧 `81ed9dc1d` 与新 `639cf5c36`，与下节共用 E2 原始驱动、L3 输入及进程口径。单位为毫秒和字节。e2-old393-index 和 e2-392-dispatcher-index 的 index 子项各 51 过、0 败、0 超时、0 跳过。构建各 1 次，旧 619.74，新 538.36。峰值 RSS 分别 235405312、202391552。

| 可见比例 | 每侧成功 | 旧 p95 | 新 p95 |
| --- | ---: | ---: | ---: |
| 0% | 10 | 33.75 | 2.10 |
| 1% | 10 | 32.22 | 3.40 |
| 10% | 10 | 45.23 | 11.37 |
| 50% | 10 | 82.32 | 66.52 |
| 100% | 10 | 121.90 | 8.26 |

每档仅十次，p95 取最大值。此处直接调索引，不经过分发器的逐条权限与文件复核。不能用这里的延迟替代真实检索。

64 MiB 固定包每次核对相同 9 个文件的输出散列，留在暂存区的文件均为 0。旧同步 API 无法取消。新端三轮各 3/3，均在写入后取消并确认未发布、零残留。

| 批次 | 准备 | 导入 | 取消 | 导入峰值 RSS |
| --- | ---: | ---: | ---: | ---: |
| win-base24 | 5708.50 | 141.34 | 跳过 | 346746880 |
| e2-392-reads-restricted-package | 4041.78 | 10809.86 | 1.37 | 334147584 |
| e2-394a-package | 2667.26 | 927.72 | 1.66 | 342409216 |
| e2-394b-package | 2587.92 | 881.75 | 1.57 | 335286272 |

首轮慢样本保留。cost393-package 在原驱动外加入文件调用计时，导入 646.38 ms，读 8244 次、写 2721 次，累计分别 60.83 和 40.35 ms。它没有复现首轮长尾。两次关掉诊断后的耗时也高于旧同步路径。样本量不足以报告稳定 p95 或归因。

v-k12-391 外部插件 34 过、1 项平台跳过。v-safe-392 存储恢复矩阵 35 过、1 败。模拟磁盘耗尽时，测试在私有内存索引提交阶段提前抛出 ENOSPC，没能走到持久写入。`14a6b8eaa` 只在当前连接有 corpus 表时给两个持久库提交注入异常。保留失败待修复标记、独立读取空持久表、重建清除标记和权限断言。主检出 `d1e9bf698` 加测试差异，Windows 独立桌面，Vitest 单进程逐文件运行，u393-matrix 存储矩阵 36/36，u393-fts 初建内存失败及回滚 14/14。仍须整体验证。

报告 SHA-256

- e2-old393-index `1ef9b73bcdb155e9c5bea4fb6aa40671484df07724ffebc3c0a9b3584da9bc96`
- e2-394a-package `fba82d97271fb6bf5c0e063c2b1e804acce63b8115210abe591b8e4c8866a520`
- e2-394b-package `ae5dc3330d0d850529fcacf773c0541e38a2da7c4e0ef63fffe73b5d8e51755b`

## 2026-12-28 · 同口径 L3 操作与外部变化

Windows x64，Node 24.21.0，电源状态未知，共享主机，系统缓存未清空。Windows 独立桌面，单作业，按阶段另起进程。旧端 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`、新端 `639cf5c36c3e42a0873822499be04d6df24bc87b`，首尾工作区干净。各自使用对应锁文件。旧端 win-base24 与 win-dispatch25、新端下表三个批次的 11 份原始驱动摘要完全相同。旧端编辑器失败、取消跳过另列，未将整个旧报告计为成功。

从 `temp/skills-hub/dev/2026-12-26-delivery-0948/e2-original` 调用 `node run.mjs --root <干净检出> --phase <阶段> --label <批次> --power unknown --idle shared`。旧端两次阶段顺序为 `reads,restricted,package,editor,sftp` 和 `dispatcher,watch`。新端三次分别为 `watch`、`reads,restricted,package` 和 `dispatcher,index`。时间为 ms，仅成功样本取最近秩 ceil(p × n)。峰值用各阶段 Node 工作进程退出时的 maxRSS × 1024，单位为字节，不含浏览器、外部写入器和监督进程。独立的桌面进程树口径仍按 E1、E3。

| 阶段 | 旧 过 / 败 / 超时 / 跳过 | 新 过 / 败 / 超时 / 跳过 | 旧峰值 RSS | 新峰值 RSS |
| --- | ---: | ---: | ---: | ---: |
| reads | 75 / 0 / 0 / 0 | 75 / 0 / 0 / 0 | 545443840 | 650903552 |
| restricted | 200 / 0 / 0 / 0 | 200 / 0 / 0 / 0 | 653873152 | 648368128 |
| dispatcher | 255 / 0 / 0 / 0 | 255 / 0 / 0 / 0 | 476999680 | 288468992 |
| watch | 11 / 0 / 0 / 0 | 11 / 0 / 0 / 0 | 619716608 | 570748928 |
| prepare | 1 / 0 / 0 / 0 | 1 / 0 / 0 / 0 | 300544000 | 296288256 |
| import | 1 / 0 / 0 / 0 | 1 / 0 / 0 / 0 | 346746880 | 334147584 |
| cancel | 0 / 0 / 0 / 1 | 1 / 0 / 0 / 0 | 144244736 | 205242368 |

### 单读与工具访问

10000 篇笔记、2000 个任务，热读各 30 次，时间边界为原驱动的实际应用调用。两版均逐次核对读回目标及内容。新版普通笔记和任务、工具任务热读 p95 均在 15 ms 以内。列表仅各 3 次。建库、启动和等待索引单列。普通读的三段旧端为 58066、8281、1685，新端为 7447、94833、1。受限读的三段旧端为 12806、7058、1603，新端为 8063、17059、1。两轮启动波动很大，不能据此宣布启动提速。

| 操作 | 每版次数 | 旧 p50 / p95 | 新 p50 / p95 |
| --- | ---: | ---: | ---: |
| hot.notes.read | 30 | 10.59 / 16.90 | 7.51 / 12.88 |
| hot.tasks.read | 30 | 959.76 / 1530.65 | 3.84 / 8.68 |
| hot.tasks.list | 3 | 1156.91 / 1362.50 | 67.35 / 91.69 |
| hot.notes.list | 3 | 46.74 / 61.94 | 28.78 / 32.76 |
| access.0.notes.denied | 30 | 2.12 / 2.72 | 1.28 / 2.05 |
| tool.tasks.read | 30 | 936.52 / 1416.72 | 2.10 / 5.05 |
| access.1.notes.read | 30 | 9.40 / 11.72 | 5.76 / 9.51 |
| access.10.notes.read | 30 | 5.59 / 9.30 | 4.40 / 6.36 |
| access.50.notes.read | 30 | 6.48 / 10.25 | 4.62 / 7.80 |
| access.100.notes.read | 30 | 5.78 / 10.61 | 4.58 / 7.70 |

### 可见语料与交付

各档 8 类查询各 5 次。每项对照纯可见语料新建的 FTS，核对完整返回、分数、同分顺序和截断。另有策略切换、预热、撤权、跨主体及控制项，合计 255 项。新端 0% 可见度达到 25 ms，其余四档超额。10%、50%、100% 档 p95 均高于本机旧端。本次不复用物理路径、文件身份或主体授权。之前逐次分段复核的成本记录继续保留。

| 可见比例 | 每版成功 | 旧 p50 / p95 | 新 p50 / p95 |
| --- | ---: | ---: | ---: |
| 0% | 40 | 36.36 / 69.83 | 0.76 / 1.36 |
| 1% | 40 | 61.17 / 148.77 | 48.34 / 101.25 |
| 10% | 40 | 214.50 / 413.58 | 448.79 / 619.90 |
| 50% | 40 | 1061.39 / 1538.63 | 2429.02 / 3175.84 |
| 100% | 40 | 2021.58 / 2363.73 | 4489.20 / 5358.72 |

### 2000 个外部文件

每版各一轮，20 ms 心跳，收到的独立路径和检索回读各 2000，重复和遗漏均为 0。新端首次检索即找齐。p95 为 33.49 ms，最长心跳间隔仍达 821.70 ms，未满足 50 ms 上限。间隔包含调度，不能等同单个同步回调耗时。

| 提交 | 写入 | 收齐 | 首次可检索确认 | 间隔 p95 | 间隔最大值 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 81ed9dc1d | 1211.18 | 3684.97 | 4689.56 | 1674.88 | 1903.97 |
| 639cf5c36 | 1389.41 | 4802.40 | 4864.59 | 33.49 | 821.70 |

### 64 MiB 流式导入

两版 ZIP 摘要 `526b0c2406f002e7d64d226a5aa58f6aac7b5f6bd807a9dbef4b2a18fe3c07ab`，写出 9/9，逐文件字节一致、输出集合摘要相等，原包未改变、暂存 0。旧端同步 141.34 ms，新端异步 10809.86 ms，各一次。新端另在写入 518098 个负载字节后取消，原取消原因返回，清理 1.37 ms，目标未发布，残留 0。旧端同步接口无法中途取消。耗时差需单独诊断。

### 本机原件

各目录名以批次及时间开头，原始采样在 events.ndjson 和 report.json。表内给出完整报告摘要。

| 批次 | report.json 的 SHA-256 |
| --- | --- |
| win-base24 | `913eef681e8be90ed7d51558a24c19f1681c31a603a7774333b70a588dab9be1` |
| win-dispatch25 | `fc5ed22db39edc44110205ecc13d6c8202f1de293fa21bd86d95da5839b0cbcc` |
| e2-392-watch | `3c7a08d6b8a50aed8f8e5049974d47f51f9e83a6de986680eea909d5eb9a9e9c` |
| e2-392-reads-restricted-package | `743683b16e98df20e4087088f1beee9e05b1574976b327508c40e78f7f79ff88` |
| e2-392-dispatcher-index | `b868054c03a67a943f87c7e0943e2afc6707490f8fbdb2b6ee08abbae16ce503` |

## 2026-12-28 · 暂扣路径的更新与跨批删除

Windows 独立桌面，`1c564ef1d` 加相应工作区差异，收于 `a4c391594`。批处理观察到独立原生创建和一个等待改名配对的文件时，更新与删除都可能让原批退回同步处理。u389-held-red 的更新未等计时器，3 过、1 败、10 未选。首次按路径区分后，u389-cross-red 让 128 项的私有观察失效并在同一次异步处理里消耗旧更新，再向同一路径投递删除，实际仍等待。4 过、1 败、10 未选。

最终同时核对原生事件类型和修订，只认刷新边界之后的单个更新。继续排除重复事件、同名与路径重叠、回执、改名归属已变、已确认的删除和停止。只等现有的 250 ms 批次边界，原批重新读盘至多一次。暂扣文件仍由下一批独立判定。反例核对了通知顺序、次数、索引命中与删除后空结果。

u390 按文件运行 `node node_modules/vitest/vitest.mjs run packages/vault/test/<文件> --maxWorkers=1`。共 70 过、0 败、3 跳过。跳过为两个仅 Linux 的子目录订阅用例和一个排除 Windows 的自写回声用例。格式和定向 lint 通过。下表不代替 2000 项原始 E2 的阻塞计量。

| 文件 | 通过 | 跳过 |
| --- | ---: | ---: |
| watch-renewal-window.test.ts | 15 | 0 |
| watch-renewed-fresh-owner.test.ts | 2 | 0 |
| watch-native-fresh-snapshot.test.ts | 15 | 0 |
| watch-final-burst.test.ts | 1 | 0 |
| watch-staged-creation.test.ts | 9 | 0 |
| watcher-creation-transaction.test.ts | 3 | 0 |
| watch-create-receipt.test.ts | 4 | 0 |
| watcher.test.ts | 21 | 3 |

## 2026-12-28 · K12 外部插件

Windows 独立桌面，干净检出 `28c4c815c`。v-k12-383 运行 `pnpm exec vitest run apps/engine/test/external-plugins.test.ts --maxWorkers=1`，34 过、0 败、1 项按平台跳过。不能据此代替真实路径写前复核和 E2 的同口径对照。

## 2026-12-28 · 首建期间的短标签头

`8193e384e` 加工作区差异，收于 `1eea9b8c8`。Windows 独立桌面逐文件 Vitest。u362-tags-red 1 过、2 败，重复头被解析 3 次与 67 次。给每次私有重建中的本地读取器和每个读取线程各自最多 64 个短标签头，按原 YAML 文本精确匹配。只保留无解析错误、仅含字符串标签的条目。复用时复制数组。正文、标题、链接、业务字段和实际读取权限仍逐篇判断。

u367-tags、workers、frontmatter、projection 共 3 + 14 + 11 + 3 = 31 项通过，0 失败、0 跳过。重复头分别解析 2 次、66 次，含同一线程第 12、13、62 号笔记与本地重建的有序结果比对。该改动未缓存受限检索的路径准入，未解除 K12 和 E2 性能缺口。

## 2026-12-28 · 恢复原门槛后的 E2 监听测试

C 卷回升至 47 GiB 以上。按原驱动的 watch 阶段，20 GiB 内存、41 GiB 磁盘启动，6 GiB 内存、40 GiB 磁盘停止。Windows 独立桌面，旧端 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1` 的 win-dispatch25 与新端 `0bd051b9b44985cb58cea0ee19380cdb2b714efb` 的 e2-354-watch，11 份脚本哈希逐项相同。两端均为干净产品树，运行期间驱动未变。旧端同次先跑 dispatcher，新端仅 watch。每端一次，另进程写入 2000 文件，20 ms 定时观测。两端各 11 项成功，0 失败、超时、跳过。各收到 2000 项、重复 0、遗漏 0，并通过检索核对全部文件。单位为 ms，RSS 为工作进程峰值字节。

| 版本 | 写入 | 收齐通知 | 检索确认 | 心跳间隔 p95 | 最大间隔 | RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 81ed9dc1d | 1211.18 | 3684.97 | 4689.56 | 1674.88 | 1903.97 | 619716608 |
| 0bd051b9b | 4092.84 | 7785.00 | 7823.86 | 93.81 | 1367.08 | 537747456 |

新端首轮检索即确认。最大间隔仍超过 50 ms。写入端用时差距大，不能用此单轮判断改动提速。新端 report.json 的 SHA-256 为 `23a9fd5b9d6fa27e25f73381cbd1d3d333616c70bb5e89a85af67e9c8f5e501f`。

## 2026-12-28 · 私有全文索引按原同步段提交

`fdfb38cae`。首次建库及之后整库重建原先只合并磁盘语料的事务，内存 FTS 每篇隐式提交。新用例两项首败。沿用 SearchIndex 的事务、回滚及失效处理，按原顺序提交当前同步片段，不跨读取线程响应或事件循环让出点。原磁盘事务、逐文件权限与物理核验、撤回和代次发布不变。83 篇首建在第 12、50、62、83 行分别提交，本地重建在第 49、83 行分别提交。强制第二次提交报错后，旧代次和原搜索结果保留，刚写入的新词只在下一次成功重建后命中。

Windows 主检出 `72c9f5b2b` 叠加该提交差异，单独 Vitest 的 initial-index-workers 14/14，含取消和关闭、线程错误、结果次序、回滚和新词反例。相邻 watcher-creation-transaction 3/3、search-restricted 14/14。真实 storage-search-process-crash 第一轮 5 过，65 个文件提交后的一项未在期限内到达进程退出点，清理也报错，复查该子进程已退出。保持原时限与故障注入，复验该文件 6/6。事务次数不等于实机耗时。

## 2026-12-28 · 监听首轮分片与暂扣文件

Windows 独立桌面，`aadc16aa4` 的 d335-watch 与 d336-watch 使用同一写入器，追加诊断记录，均 11/11，通知和首次检索均 2000/2000，无重复、遗漏、跳过。原始 events.ndjson 的 SHA-256 分别是 `74acfb583bd4e50811403d3bc21af0e8fca7d8727cb9bbf8e8971a8e05648d74` 和 `f69e642a80135f1eb697a18d6772542c0c3f9bd51d5c8a4d4c8b1c9a53138691`。沿用 d328 的诊断预算，未充当正式 E2。

前一轮没有同步回退，最长心跳间隔仍为 677.3875 ms，出现在第一批正式提交之前。后一轮在 526 ms 观测到 637 个新建路径和一个上一批暂扣路径的变更，首轮分片被整批拒绝。同步刷新 574.645 ms。下一次 596 个新建路径及另一个暂扣路径变更也未分片。最后还有 766 个不同创建路径和 767 次修订。后者保留原重复事件处理，不能作为单次唯一创建。本轮最长心跳间隔约 606.46 ms。

`72c9f5b2b` 允许一项已到期且有原始摘要的暂扣路径与独立创建同时到达。只把新建路径分片私读，暂扣项交给原同步流程读当前磁盘，仍核对原事件代次、回执、持有者、摘要与时限。三项反例首轮都在让出前读取完 256 项。调整后每段至多 64 项。独立审查提出旧名删除与新名创建可能被拆成两批。真实改名复现多发删除，初修后两项仍失败。最终保留同一投递或同一轮询中的配对，内容变更只在新名补发一次，纯改名不多发修改。

逐文件 Vitest。改名 3/3，watcher 21 过、3 项按平台跳过。watch-native-fresh-snapshot 14 过 1 超时、watch-renewal-window 9 过 1 超时，保留 30 秒及 15 秒上限，仅将 TEMP 从 D 切到 C，分别 15/15 和 10/10。前一版 watch-renewed-fresh-owner 2/2、watch-fresh-byte-bound 2/2、watch-create-receipt 4/4。等待新构建的原生压力实测。

## 2026-12-28 · 改名时序修复后的 Windows 原生突发诊断

干净检出 `989f9aac99e623daf6a48b9b7ced43a48e1184cb`，原 E2 驱动 d328-watch。默认监督器要求系统盘 41 GiB，本轮显式诊断预算为 40.24 GiB，外层每 0.5 秒复查，低于 40.20 GiB 停止。最低可用内存 34.541 GiB，C、D 盘最低分别 40.293、233.243 GiB，NTFS 无 inode 数据。保留为诊断，正式对照未过。

11/11 成功，无超时、失败或跳过。写入 1696.3604 ms，5123.0555 ms 收到 2000/2000 个通知，无重复，5192.32 ms 初次检索 2000/2000。20 ms 心跳有六次间隔超过 50 ms，依次 393.21、52.693、840.046、57.734、233.927、378.109 ms。单次订阅、六次交付，无解绑或丢弃，准备四次，含一次直接处理和一次回退。

最长间隔附近，准备的 687 项遇到 509 次创建及一次修改。13.9 ms 后续期又被 537 次创建及一次修改打断，同步段 821.442 ms，其中两次提交共 117.66 ms。另两批 266、1046 个文件的物理确认耗时 33.412、127.286 ms。后续应分别复查前台确认和提交路径，不能靠跳过重查或增加无界等待满足心跳。原始记录 `d328-watch-20261228T005253840Z-9c30a016/events.ndjson` SHA-256 `67055f033e15fb36ab1dfabaab693f39ada5ddec575411277baa3726b770c878`。

## 2026-12-28 · 暂扣时改名和修改

`989f9aac9`。新文件等待配对时再收到修改，原先会先发修改。若文件消失，仍可能在删除后上报创建。Windows 主检出 `35b1294f7` 叠加反例，两例都复现。第一版修复 19/19，另 3 条平台跳过。复审进一步发现，已观察的更改在移到新名称后丢失。补同批轮询和跨批改名两例，均缺 third.md 的修改。现在保留待配对项目已修改的标记，配对后只在最终路径发一次，后续快照已经不存在的创建不补发。

逐文件执行 Vitest，watcher 21/21，watch-renewal-window 10/10，watch-native-fresh-snapshot 9/9，watch-renewed-fresh-owner 2/2，watch-create-receipt 4/4，watcher-creation-transaction 3/3，watch-prepared-lane 3/3，watcher-local-comparison 1/1，共 53 项通过。watcher 中两项仅 Linux、一项跳过 Windows，未计入通过。

## 2026-12-28 · 一次续期和关闭时的事件顺序

`4c79d56a5` 只在有独立原生创建排队、已有计时器并且当前批次仍有归属时，等该批次计时器触发后再申请唯一一次续期。续期从磁盘重新取观察，重新核对索引与投影代次、写回执、失效和撤回。没有增加定时器、重试或写入。停机、取消、重叠事件、轮询和降级会提前唤醒。起始条件不满足时可能沿用原有的即时续期。

Windows 主检出 `d8fa61d70` 叠加测试，原生监听回调由测试控制，使用真实磁盘、索引和回执。watch-renewal-window 原实现 1/9，8 项提前发起第二次准备。第一次修正后 7/9，轮询和关闭已分别发布两批，断言却要求只调用一次。改为逐批核对第一批 64 个路径和第二批 b.md，并补原生订阅报错降级。复验 10/10，控制计时器不用于延迟判断。

逐文件执行 Vitest，watch-renewed-fresh-owner 2/2，watch-prepared-lane 3/3，watcher-creation-transaction 3/3，watch-native-fresh-snapshot 9/9，watch-final-burst 1/1，watch-fresh-fts-multirow 2/2，watch-create-receipt 4/4，watch-prepared-corpus 4/4，storage-search-process-crash 6/6。watch-staged-creation 首轮 8/9，千文件私有树复制中途自写用例 22235 ms 超出 15000 ms。只换临时卷后原文件 9/9，该项 1398 ms。以上确认行为，仍要用完整原生事件源测心跳。

## 2026-12-28 · 原生通知打断私有准备

Windows 独立桌面，干净检出 `d06579da7`。A01 的 E2 watch 加载诊断记录器，样本在本机 temp/skills-hub/dev/2026-12-26-delivery-0948/e2-original/d311-watch-20261227T193303457Z-b564053f/events.ndjson，SHA-256 为 `f8dfd6f670f899641261da425f070aad5e7596e011c292b83ba6444c6456bdc6`。使用显式单次诊断预算，外层独立监督器每半秒核对资源，系统卷起跑超过 40.3 GiB，低于 40.2 GiB 停止，实际最低 40.4 GiB。原始正式驱动的默认启动线 41 GiB 未满足，本次仅用于归因。

11 项成功，失败、超时和跳过均 0。通知 2000/2000，第一轮搜索核对索引 2000/2000。写入 1353.97 ms，通知到齐 4454.59 ms，可搜 4499.41 ms。20 ms 心跳中超过 50 ms 的实际间隔依次为 128.43、626.231、80.312、338.833、360.914 ms。一次订阅、四次投递、三个批次，未绑定或丢弃的投递均 0。

首批 493 个文件在收到 473 个新建事件时失效。唯一一次续期后再收到 219 个创建和一个更新，未命中首批同路径或父子路径。回退重读 493 个文件，同步 598.622 ms，含两次提交 226.748 ms。另两批 815、692 个文件的最终物理确认分别为 88.916、126.725 ms。仍高于 50 ms。改进需同时验证批次顺序、已暂扣创建、身份、停机唤醒和同步落盘，不能放宽文件核验或增加续期次数。

## 2026-12-28 · 万篇检索分段诊断

Windows 独立桌面，干净检出 `47321ff90ff70d318df2fe773be021127c902735`。设置 `HUHU_RESTRICTED_PERF=stages`，单独运行 `pnpm exec vitest run packages/kernel/test/search-restricted-perf.test.ts`，用时 506.26 s。10000 篇，14 组场景，每组分别查 benchfixture00000000、common、absent，每词预热 1 次、热查 5 次。252 次结果经参照核对，含 42 次预热、210 次热查，0 失败、0 超时、0 跳过。原始样本位于本机验收检出的 temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/02-scoped-search/stages-H5phpn/samples.ndjson，SHA-256 为 `3b06f2ccf9b9ec686d554a17ba1d963e012dccbb9d2665467ed4fd6d5aa4957d`。该文件只作诊断，不随产品提交。

下列五档为 CLI 三个查询合计 15 个热样本的中位数，单位毫秒。后面三列只列各轮身份核验的中位数。计时器嵌套，各列不可相加。本轮用于定位，保留原正式 p95 和超限结论。

| 可见比例 | 全程 | 首筛 | 执行复核 | 返回复核 |
| --- | ---: | ---: | ---: | ---: |
| 0% | 1.51 | 0 | 0 | 0 |
| 1% | 51.56 | 13.95 | 14.85 | 17.86 |
| 10% | 408.54 | 133.81 | 127.04 | 119.47 |
| 50% | 2236.93 | 696.34 | 755.12 | 649.50 |
| 100% | 4545.11 | 1464.64 | 1301.03 | 1353.69 |

全可见时每轮各做 10000 次文件真实路径、根真实路径和条目查询，完整摘要仅 2 次。三轮文件路径耗时中位数依次为 687.45、615.45、638.06 ms，根路径为 596.98、539.19、560.49 ms。继续优化需同时证明当前物理身份、权限和撤权时序，不能省略返回复核。

## 2026-12-28 · 静态首筛的边界

独立复核否决了简单按文件异步拆开物理观察的方案。若解析文件真实路径后，后续回合把父目录移到授权范围外，再用同名联接指回同一文件，根路径与文件标识仍可能一致。先后两道交付核对也无法证明此前短暂的中间状态。保留逐项同步核验，未引入额外线程同步等待或复用上轮授权。仍须按实际计时选择下一处改动。

## 2026-12-28 · 文件系统诊断口径

Windows 复算 dispatcher 原始数据。100% 可见档 40/40，p95 4884.849 ms。零命中 5/5，中位数 4246.448 ms。排名返回至多 200 条时中位数 4231.992 ms。全可见档使用原全文库，无需复制行。按实现需要分别核实文件与库根路径，随后核对文件身份，首次筛选与交付前的两次复核均有成本。不能由查询结果长度推算耗时。

`5b25e07e1` 增加三阶段文件、库根、身份、源确认和弱身份补读诊断。只在诊断进程启用，包含嵌套计时，不可加总。Windows 主检出独立桌面 Vitest 定向 search-restricted-stages.test.ts 3/3，无失败、跳过或超时。含 300 文件分片、空结果、弱时钟与动态正文已有摘要的反例。未把该探针计入正式 E2 对照。

## 2026-12-28 · 监听期间已有路径被局部刷新

`4ce7971e5` 使私有准备数据与回退投影均在全文事务成功后发布。最初 6 过、2 败，改动后六文件 22/22。独立审查追加了更窄的反例。在准备后先单独刷新第三个文件，再让全文写入失败。原先已有任一路径就回退成逐条公开，结果出现 5 行，预期为 3 行。额外两行是前两个新文件。现仅在健康、全为不同新建事件且至少一条尚未发布的批次走创建事务。局部刷新时仍按顺序重读，全部已知、混合事件与恢复流程不扩大批处理范围。

修复 `5cfd063ca`，Windows 主检出，独立桌面。在 `5185096e6` 上加上述两文件差异，逐文件运行 Vitest。watch-staged-creation、watcher-creation-transaction、watch-final-burst、watch-fresh-fts-multirow、watch-renewed-fresh-owner、watch-prepared-corpus、watch-fresh-byte-bound、watch-native-fresh-snapshot 依次为 9、3、1、2、2、4、2、9。首次 31 过，after-commit 一例在 D 盘临时目录超时 5000 ms。切到 C 盘临时目录，原超时与断言不变，第二文件 3/3。storage-search-process-crash 6/6。未重测监听长任务和检索分位，不能据此推断提速。

## 2026-12-28 · 监听阻塞剖析

Windows 独立桌面，干净检出 `bc65aa2a9`，E2 监听驱动只给工作进程增加 Node CPU 采样，间隔 1200 微秒。首次监督器按本机链接策略识别出检出差异，未进入场景。按该分离检出的实际链接模式确认工作区干净后运行，11/11 成功，索引回读 2000/2000。超过 50 ms 的心跳延迟包含约 1316、798 和 627 ms。末段调用栈中同步提交 `SearchCorpus.finish → syncProjections` 两条路径合计样本约 1.51 秒，另见 `readIndexBytes → sameDirectory` 的物理路径确认。采样含剖析开销，不能作无剖析达标数据。后续改进必须保全事务失败隔离、文件身份再确认与整批发布顺序，不能通过削弱落盘或权限校验达标。

## 2026-12-28 00:26 · 2000 文件监听

干净检出 `90ea9fad0037da447b07300ece2ac33695afd905`，沿用同一 E2 驱动 `run.mjs --phase watch --label e2-watch260 --power ac --idle shared`。Windows 交流电、共享主机，10000 笔记、2000 任务、50000 字节长文。11 个步骤成功，失败、超时及跳过各 0。2000 个外部文件事件全部收到，无重复、无遗漏，索引回读完整。首次事件 932.632 ms、全部到齐 5017.06 ms、全部可检索 5053.56 ms。进程峰值 520.98 MiB。97 个心跳样本，间隔中位数 25.321 ms、最长 1162.108 ms，扣除 20 ms 目标间隔后仍有 1142.108 ms 延迟。未达 50 ms。继续核对批处理同步工作与落盘边界。

## 2026-12-27 23:56 · K12 外部包与存储

Windows 主检出第一次运行 `pnpm exec vitest run apps/engine/test/external-plugins.test.ts`，临时目录位于 D 盘，4 项通过、30 项失败、1 项跳过，另有清理 EPERM。保留 5 秒单例时限。干净检出 `bf5bf9e0780cbecba4114ef05e37a0a10321f9da` 用 C 盘本次专属临时目录重跑，34 通过、0 失败，耗时 52.16 秒。日志 SHA-256 为 `084f2446341bfbf32728b139866d5f9729c58fb68c6e434ccbd21f9df606cb1a`。只读库回退至临时运行目录的 1 例按测试原有条件在 Windows 跳过，仍需最终 Linux 验证。此前定向运行存储故障矩阵 36 项和 Vault 路径边界 10 项通过。未据此变更时间上限或判定检索达标。

## 2026-12-27 23:42 · Windows 五档检索复测

干净检出 `bf5bf9e0780cbecba4114ef05e37a0a10321f9da`，Windows、Node 24.21、交流电、共享主机。沿用 A01 E2 的 `run.mjs --phase dispatcher --label e2-dispatch254 --power ac --idle shared`，使用同一批 10,000 个非空文档，磁盘正文合计 460,000 字节，文件清单摘要 `6838f187c527f8a461e0232bb4f690e21b56df5aba9018e0ea5959b60935690f`。每档替换策略后的首次查询与预热另计。八种热查询各取五次，汇总 40 条按耗时升序取第 38 项。逐次校对纯可见语料的 BM25 命中、顺序、内容和授权范围。对照列来自 `af29cfd2e19654e2253a3d798924c39b7aff1d9b` 的 win-search30，同规模、摘要及查询分组，非旧正式版的成绩。

| 可见比例 | 对照热查通过数 | 对照 p95 ms | 本次热查通过数 | 本次 p95 ms | 本次截至该档工作进程峰值 MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0% | 40/40 | 1.47 | 40/40 | 1.35 | 191.62 |
| 1% | 40/40 | 91.05 | 40/40 | 76.55 | 191.62 |
| 10% | 40/40 | 511.65 | 40/40 | 463.69 | 195.20 |
| 50% | 40/40 | 3088.82 | 40/40 | 2417.01 | 266.00 |
| 100% | 40/40 | 11591.36 | 40/40 | 4884.85 | 286.25 |

两轮分别 255 成功，失败、超时、跳过均为 0，包含语料、首次检索、预热、撤权和 HTTP 对照。工作进程峰值未合并监督器和浏览器。所有非空档均超出 25 ms，不能从两次观察单独归因于 `263fb1e4b`。该变更仅按斜杠位置和大小写复用相邻请求的父路径字符串。六个文件的 Windows 定向测试分别 3、1、1、7、3、23 项通过，保留三轮身份确认、动态回调后再确认与真实路径。仍需在这些约束下减少文件系统调用开销并同口径复验。另需 2,000 文件监听和最终同版验证。

## 2026-12-27 · 受限检索重复扫描

`3c69901c8` 将公共前缀比较并入原有授权扫描。相同键、集合未变时省去中间数组，仍逐项取身份，重入查询各自保存检查状态。使用 Windows 主检出 `0e66e31c7` 加对应差异，按文件串行运行 Vitest。检索和可见范围 14 + 8，内核受限检索、协作身份、父目录拒绝、动态重查分别 23、7、5、1，合计 58 通过。旧的五档热查超额仍在，须对同一非空万条语料复测授权结果与 p95，并另验 2000 文件监听。

状态：返修中，未验收。Windows，整合基线 `a4a190e3ea43e696263e3464df6e663187f1db19`，`feat/a12-restricted-search-and-read-models`，`wt-slot-1`。运行细节见主检出[协作记录](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/topic.md)，随 main 汇合。以下为执行者结果和静态复审，不代替整合复验。

- 第一轮 `c2bd9a9a1`：实施 `t1gw/report01.md`，独立审查 `t1gy/report01.md` 要求修正九项。
- 第二轮 `da184713ca6325f52ef6516c17bd8b3bb3e24ecc`：`t1gw/report02.md` 逐文件记录 `pnpm exec vitest run <文件>`、筛选、首次失败与复跑。24 文件 536 通过，0 失败，5 平台跳过，64 未选中。五类存储七种故障与邮件补证见该回执 M4。Lead 核对两段提交、35 文件分支差异与写入范围，`git diff --check` 无输出。`t1gy/report02.md` 静态复审仅关闭 M2/M3/M4/N1/N2。
- 返修依据：`t1h0/report01.md` 只读诊断，非故障实跑。依赖直写发布前仍可命中旧图，同 ID 多副本可能被误判已删，未知墓碑的全清失败可被重连掩盖，手动清理失败仍先改变内存，BM25 查询时身份未绑定入库字节。须在新提交上逐项回归并独立复审；不以单测计数冲抵反例。
- 待 Lead：核实四组验收项、整合与可见语料逐项等价、清理失败和重试真实工作台、同口径 L3 E2 双侧采样（含成功、失败、超时、p95、RSS）及 Wave 2 门禁。未合入，未作提速结论。

- 第三轮 `edd5c0005a8d228d578a8f0e3ef6fc1511e58ad6`，父 `da184713c`。本轮 20 个文件，累计 42 个，差异空白检查通过。t1gw/report03 记录 14 个定向文件末次 473 通过、0 失败、2 平台跳过、62 未选中。主检出本次 Change 临时目录 `A12-r3/` 中 `37-recovery.log` 及 `40-notes.log` 已抽查。未运行全量套件，t1hd/task01 独立复审中。
- t1hd/report01 确认原五个反例已修，另列八项尚待复现的路径。抽查 service.ts 的任务读取取默认图，health.ts 未读取已建索引持久化故障。任务凭据与发送、命名步骤和工具在途撤权、采集目录边界、完成确认、混合删除、分类及健康提示交 t1gw/task04 先补最小反例。不同于已关闭的原始路径。暂缓合并。
### Windows 第四轮复核

t1gw/report04 从 `edd5c0005` 至 `b393e917b6042b9c7dab9ca34b4ded5ef2734da5`，中点 `44a8670fb`，两段各 8 文件。A12-r4 的定向实跑包含故障矩阵 35/35、kernel-exposure 107/107、任务 service 101/101。vault-index 为 29 过 1 跳过，persistence-http 按筛选 1 过 69 跳过。首败、各轮改动与其余文件见分项回执和同名日志。
- t1hd/report06 覆盖 S2/3/4/8，t1hn/report01 确认两条相邻路径。只读库打开后根目录身份变化，重建取消时已更新文件未落盘却不再提示。交 t1gw/task05 用合成资料核实并返修。
- t1hp/report01 覆盖 S1/5/6/7，原反例已有修正，另见原生问题回答重放、单项提前完成的确认内容、同 ID 冲突后清边、分类回滚后的恢复入口。静态推演先交 t1hn/task03 核实。未宣告整票通过，待合入、E2 和实体故障验证。
### Windows 第五轮 S8

- t1hn/report01 核实原有文件在取消期间变更时，重建事务能回滚，已发布内存的词项却未必与磁盘一致。主检出 A 临时目录 A12-r5 中，01-S8-red 原矩阵单项失败 1、其余 34 跳过，02-health-red 为 4 过 4 失败。04-S8 健康用例 9/9，05-matrix 为 36/36。提交 `926c6af11`，四文件，t1hp/report03 独立静态复审通过。监听事件为注入，未覆盖所有原生时序。后续 S4 同改索引和健康状态，须在最终版本验证。
- 另一组 t1hn/report03 已核实四项任务场景。S1 新的连续旧读窗口影响原生问题回答，S5、S6 和 S7 有既有路径，S7 的定稿复查新引入一种可触发回滚的时序。已准备 t1gw/task06，待 S4 交回。
### S4 主机复验与证据

- t1gw/report05，`926c6af11` 后先在 `b939e3cec` 补齐模拟夹具，再以 `f8ded41af28a91cd97f42f462066c60e561d04e4` 保存只读库打开时的目录身份，贯穿加载、监听和发布。实施者末轮 9 个单测文件 136 过、0 失败、4 平台跳过、231 筛选未选中。原始指令和日志见 A12-r5。
- 03-root-red 为 1 过、13 失败。08-watcher 为 14 过、2 失败、3 跳过。首次失败在 watcher.test.ts:393 的初始 oldword 读，未到补扫。夹具旧版只对路径模拟粗粒度时钟，句柄读仍有真实时间。统一同一文件身份的修订模拟后 15-watcher 为 17 过、3 跳过。原有两种轮询和后续正文更新断言保留。
- t1hp/report04 静态复核已关闭错误目录和 S8 原反例。另见原目录返回后，快照读成功、正文临时打不开时可能漏项，监听基线却已前进，交 t1hr/task02。等待实证，暂不合并。
t1hp/report04 REQUEST_CHANGES，t1hr/report02 独立确认静态路径。原只读目录 A 的入口临时指向 B 再恢复时，若目录快照成功但正文开读一次失败，恢复可接受缺项的索引和新基线，后续文件未变时不能自行补齐，health 的 index 子项仍能正常。无证据表明 B 被索引或只读库落盘。已准备 t1gw/task07 故障注入与有限重试，待同一写者完成 task06。任务侧原生回答子提交 580de533b845ed617d5fc6dfd81cefa8fffcabf8 已交 t1hp/task05 固定范围独立复审。

t1hp/report05 对 580de533b 的发送前检查确认已能阻止已完成任务发送。远端原回答仍有基线缺口，helper 在问题关闭后即使已有签名确认也可能返回 stale，原回答被误报 expired。静态复审 REQUEST_CHANGES，未实测，待按原机原轮原问题原意图核实，禁止重发。

### 复核存储矩阵与后续补验范围

核对四份 storage-recovery-matrix.test.ts 的参数和 t1gy/report01、report02 的 M4。五类均有原库可写、只读、介质故障或普通目录、占用、空间不足、中断和重开七个参数。以下为测试及前轮证据位置，后续修改仍需按整合候选重跑。注入 I/O 故障、锁竞争、取消、半行或模拟抛错不能等同 Windows 真句柄、物理磁盘写满、杀进程或断电。

| 范围 | 同名矩阵与旁证 | 核对目标 |
| --- | --- | --- |
| 自动化 | plugins/automations/test，另查 plan-journal-recovery | 唯一原库、单行失败不吞同批、挂起与未决重启不重执 |
| 账本 | apps/engine/test，另查 plugins/ledger/test/import-engine | 源 JSON 落定后投影失败，附件、贷款、转账、去重和跨日回读 |
| 全文和语义 | packages/vault/test，另查 watcher 和 index-root | 外改、同时间等长、墓碑、撤权、原库恢复和同 ID 隔离 |
| 持久回执 | packages/kernel/test，另查真实 Dispatcher | claim 前拒写、受理后断线、同库双标识回执、跨实例隔离、执行一次 |
| 邮件 | apps/engine/test，另查 plugins/mail/test 的 outbox-engine、sync-engine | 清缓存保草稿、未知发送不重发、重抓与水位 |

S5 提交 a26caaf8a6b257b514b742a3bbd517b1f0281915。t1hp/report06 确认原因与 ID 绑定和旧布尔拒绝，另见明确拒绝与发送前断线都可能卡住同一客户端后续动作和离场。已列入 t1gw/task09 待复现。S1、S5 均保留独立复审拒绝，未结。

### 第六轮收尾与暂停边界

t1gw/report06 的 580de533b、a26caaf8a、531d26c63b48ca8096bf6e5ee3c20b880aa52694 按组交回。9 个文件按各目标最后一次去重为 158 过、2 超时、201 未选中。A12-r6/25-final.log 为 service.test.ts 121/121。22-cli-integration、23-http-integration 均在 5000 ms 超时，随后 afterEach 遇 EPERM，退出后已按原路径核对并清理两份测试库。Lead 以原提交原入口，pnpm exec vitest run apps/cli/test/cli.test.ts -t "便捷命令：tasks" 和 plugins/tasks/test/persistence-http.test.ts -t "依赖能力并发防环" 逐个附加 --testTimeout=30000 做诊断。a12-cli-diag 和 a12-http-diag 各 1 过，17 和 70 未选中，分别耗时 9.608 秒和 8.002 秒。未修改默认时限，仍须验证正常门禁。

t1hp/report07 对最后一组要求返修。删除后原路径重现可能改写待核实的新文件，证明已消费后依赖恢复、字段校验失败的同 ID 带边文件、分类内同 ID 新成员也待核实。按失败升级规则已交 t1ht/task01，只读诊断后暂停。用户调整交付为先合入已完成分支，A12 分支另行保全，详见总编排 handoff.md。

### 第七轮回执与静态诊断

2026-12-23。原目录恢复修正 `7004475a1321d7a0e2d7995918c49f365c9dc916` 已提交至原分支。[t1gw/report07](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report07.md) 的五个定向文件按各文件最后一次计，92 通过、0 失败、4 平台跳过、32 未选中。待 S4 独立复审，未合入。

[t1ht/report01](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1ht/report01.md) 对 `531d26c63` 的四条删除与恢复反例作静态核对，尚未实跑。优先复现同 ID 文件回到原路径后仍进写集，保存其原始字节并核对原删除回执。其余反例、S1 和 S5 见[总交接](../../2026-12-22-workbench-delivery-program/handoff.md)。保留首败，暂停期间未继续修正。

### 2026-12-24 Dot 重接（实际 Linux 定向复验）

原远端 `7004475a1` 固定恢复；首个本地历史对象不可见，重新生成差异、保留原分支。ORCA main 已有 `cfcd785d1` 迁入叶 `4fad65b01`，不代替最终双亲合并。独立审查指出终止回执、所选任务变更后的写边以及普通 I/O 异常公开文案问题。tests-only `fceac7761` 实跑原场景 17失败、5过、119未选；修复 `51aa45b97` 同文件正式 `pnpm exec vitest run plugins/tasks/test/service.test.ts --maxWorkers=1 --minWorkers=1` 141过，0失败/跳过。原 scoped proof/operation key 约束仍在。tests-only `ab22a4bf4`，`task-status-changes.test.tsx` 6失败19过；实现 `edda71ceb` 后正式整文件25过。原 native fixture `remote-task-dispatch.test.ts` 红绿两版均默认5s超时，不能记 S1 通过。CLI 原 `-t '便捷命令：tasks'` 与 HTTP 原 `-t '依赖能力并发防环'` 各1过（未选17与70），真正用例816ms/615ms；没有延长 testTimeout。取消语义在实际 Dispatcher 的普通 Error reason 仍待独立补证。A12未验收、不勾原4项、不合入。低资源执行范围与日志关联见 [总交接](../../2026-12-22-workbench-delivery-program/handoff.md)。

### 15:16 追加正式 Linux 红绿

取消边界 tests-only `aa710c524` 3红6过；运行时真实signal实现 `791a77376` 后全任务服务150/150。原树恢复首/后置摘要 tests-only `dbdebbff4` 8红2过，`c4acf5266` 修复后 index-root36、index-health16、watcher20、kernel-exposure107＝179过；另 vault-index30、vault-matrix36、kernel-matrix9、engine-matrix14、两 restricted11+20＝120过。初次真实可读/原文件不变、暂缺保持上次完整树并独立health warning、真实删除和再次丢根仍按原合同，不伪造变更。原十九文件K10/K12最终374成功/15 Windows平台skip（含package Win12、operations Win3），0执行失败；operations 原11失败因 tsx CLI wrapper非功能IPC EPERM，`b99a86a51`仅同一真实子进程改已用 Node --import loader，所有真实退出7/原字节/恢复断言保留，95成功3平台skip。C12实际 host.configure 初败，Node普通 interface enumeration直接返回 ERR_SYSTEM_ERROR uv_interface_addresses。真实回环/原LAN状态新增2红 `4c9797c8a`；`c258ce4d4`仅可选元数据缺失时不丢已经实际绑定地址与生命周期，未知动态LAN地址不授权；原 C12 write-boundaries 2/2、web-assets1/1。整server23/24与public-host-config13/14仅各一原IPv6真实回环超时；无产品改动的::1诊断真实bind成功但fetch3秒TimeoutError，保留为平台待验，不能替换IPv4或skip冒充。vault/kernel/engine最新类型检查通过。S1原两个5秒失败已定阶段：合成fixture实际Unix socket listen EPERM，长度77，未进入业务验证/不能签过。当前原叶 `c258ce4d4` 仍未通过全部原四项/真实宿主门禁，不合main。

## 2026-12-24 16:39 · 同机真实性能与权限事件再优化（仍未签收）

- 原叶 `78dff74667103cf10e7674f36e5d625e7220d602` 连续五个双亲修复，保留原 `7004475a1` 历史：任务详情 read DTO 严格按实际模型身份，原写入/新鲜读取不缓存；检索原生真实身份核验、请求 partition scope/当前 policy、单请求纯语法去重，无授权或文件内容缓存；Notes 同一 watcher 控制批合并重复工作，不合并外部文件事件或省略授权。
- 试整合 `685cc2254b0962c97857c5f3f0c174ba29fda74e`（保留 15:43 最新主线交接，实际原整条 E2 四重采样）：75 读、255 dispatcher、200 restricted、11 watch 全业务断言通过；2000 外改均真实全回读，无重复/丢失。旧 `tasks.read` p95 477.93ms → 原首败 31.19ms → 2.51ms（目标≤15，当前此项达）；notes 5.61ms。watch 最大 805.04ms，仍远高于 <50ms。受限检索 0/1/10/50/100% 各 p95 53.8–82.54 / 64–113.58 / 126.67–171.44 / 484.4–580.01 / 831.94–1006.49ms，仍劣于原同机旧侧且未达≤25，不能签收 M2。实际原新版 625 物理审计批压缩与 500 逻辑保留逐项核验，未降审计或权限。诊断专用带观测 build 非验收证据：watch 同步 classify 620.33ms（自身26.39）、index.applyChanges 299.88ms、events.publish 317.47ms；真实2000次回放事件及2004次knowledge.snapshot，不能删真实 replay/auth。索引需另证安全持久分段，不能以 fast-return 掩盖不达门。
- A12 事件权限首败 tests-only `60089fd74`（32次 empty full snapshot、publication/pending实时读取32保持）；实现 `c2a118c174735237ec5e846cac308bfbac4d8cdb` 只对精确 owner/session缺省且每事件确认无发布代次、无 pending/roots/grants/保护规则的实时状态早返，已发布/损坏/缺凭据/撤回/普通外部真实文件权限完整保留。`knowledge-authorization`、recall、publication、gate 30/30，restricted/supplement/syntax 25/25，kernel+notes typecheck exit0。事件权限分支已双亲合回原A12 `89c1078ecdd26f0e6a6192f793779e1827fd7d8b`，再入本地 QA `05816d8fcbcba7012a918e154e2ce7210ab07424`。最新事件优化还未同E2重测，不可把上述685的性能当新结果。
- 原 `knowledge-jobs` 2失败在新旧两端同 `NODE_USE_ENV_PROXY=1` 策略真实拒绝，保持原 transport，不用改变代理策略假验。AF_UNIX 真listen EPERM、IPv6真实bind后fetch超时、Chromium下载403依旧，Windows A04 0/10 原生凭据、原四槽/双SSH及安全快返、E1/E3须合格宿主。

## 2026-12-24 17:41 原平台验收子项复测

[官方复验 attempt2](https://github.com/NAMEWTA/huhu/actions/runs/51554529426/attempts/2) 同产品619的 Linux真实 S1 AF_UNIX 1/1、server IPv6 24/24、public-host17/17、knowledge-jobs3/3，全无skip/失败，Windows真实S1 named pipe1/1、package58/58、operations98/98均0skip，严格实际资源+owned lifecycle通过。原Dot native/IPv6/环境代理缺口只在此产品/目标宿主证实，M2受限搜索/外改时延仍失败，最终同提交各门禁仍必验。[总交接](../../2026-12-22-workbench-delivery-program/handoff.md)。

## 2026-12-24 18:32 UTC+8 · 原分支固定排序 SQL 复用小切片

原远端开发检查点 `a7d226c35068e6f9f65b9b18ac5ce2432f98cd53`，不从主线重做。独立审查 warm FTS partition 已按精确当前可见集合复用，但每查询仍重新编译相同 SQL。叶 tests-only `71b5aaf3e` 真实 `node:sqlite` `DatabaseSync.prototype.prepare`：原 vault 普通/受限两文件19过1败（8次准备，目标2）；保全见域、非命中/limit、缩权重建及文档更新的实际BM25/排序断言。实现 `bb2b6f0864135a52aea1b7f03c184283ace0787c` 仅SQL形态，每活跃实际 FTS connection最多两种 Statement（kind/no kind），close分区解除记录，不缓存权限、文件身份、见域判断、语料行或结果。原 vault20/20，原 kernel restricted22+dispatcher35=57/57，共77/77，严格 `pnpm --filter @huhu/vault run typecheck` exit0。双亲 `7e0c74259ab947be26c8f9ec0767d68527358727` = a7d226c35 + bb2b6f086；no-file 开发保全 `c9ffe5f1b356aa12f2217faf3f8af6a9d6026e96` 已实际非强推远端回读，该head Actions[]，未正式合入。原A12老分支没有本最新主线evidence路径，因此只推原代码和叶历史，正式证据写入此较新 QA 记录，不覆盖新交接。

仅降低重复 SQL 编译，原E2实际 p95 25ms/watch 50ms 仍严重未达，必须同原driver、同原语料实际复测；旧逐prepare instrumentation不是现M2。受限所有文档的实际路径/根realpath、lstat、文件身份、即时授权及交付再次核验不许削弱。普通异步 watcher 无同步失效、overflow/restart、root mount、rename/原子corpus提交的完整证据；不以yield暴露部分索引或跨await持SQLite事务。原全票、最终验证仍未签收。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

cad96c923 Windows 固定 L3 普通 75/75、受限 200/200。笔记、任务原入口各 30 成 0 败，p95 21.4 和 12.446 ms，仅任务达到 15 ms，受限读取不能代替检索。64 MiB 异步导入 9/9、无残余，取消单独通过。外部 2000 项 收齐且索引全量核对，最大心跳间隔 1324.456 ms。另一次诊断 中 SearchCorpus.finish 的同步 COMMIT 耗时 18408.071 ms。单读读权限状态与物理路径核对不能用旧授权替代。仍须解决阻塞及受限检索预算。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

元数据与索引 输入反例在旧实现 3 败。新元数据供桌面与 Web，外部须先开放且无权读此视图，完整统计与含版本读取继续验证。旧测试把刚清空索引误判为健康，现分别验证锁忙待清理、清理完成仍待重建、重建后持久与查询恢复。内核复测 109/109。没有复用旧授权。热查和监听仍未达标。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

Windows 分段验证。67fb1c6ab 不再为缺失的祖先名抛异常。权限、I/O 和链接环仍须立即拒绝，不复用授权结论。原测试 4 败 1 过，修复后缺失路径和实际路径 10/10。等待同口径热读和受限查询。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

L3 普通读 75 成 0 败 0 超时 0 跳过。笔记和任务热读各 30/30，p95 18.6694 与 10.4440 ms，仅任务达标。此处不含受限检索和监听。

## 2026-12-26 · A12 同机受限检索 af29cfd2e

Windows L3 受限检索原探针 正式模式合计 255 成、0 败、0 超时、0 跳过。按可见比例 0%、1%、10%、50%、100% 各取 40 次热请求，按 wallMs 升序第 38 个计，p95 分别 1.468、91.053、511.650、3088.821、11591.356 ms。非空四档共 160 次都超过 25 ms。保留逐次时长、原报告及事件散列。见路径成本和权限反例。不能把可见比例 0% 一档代作其余档结论，也不能通过跳过权限复查降低耗时。

## 2026-12-26 · 目录与恢复机制 a0de99d2e

治理目录与索引 旧版对不存在的父目录仍查 commits，新增反例失败。a0de99d2e 延用实时检查发布信息和未决记录，在父目录不存在时省去下层读取。权限测试 6/6，含同次运行中首次出现、待处理与撤回。标签文件 2/2，索引根和边界分别 36/36、1/1。计划规模读取首次失败，位置在测量脚本拦截语句后第一次 list。不能以通过的日志恢复和故障矩阵替代。需核对语句复用与复测。

## 2026-12-26 · Windows 整合版 62aff085f

L3 普通单读 75 成 0 败 0 超时 0 跳过。笔记和任务各 30/30，p95 分别为 14.6869 和 9.9887 ms。本轮低于 15 ms。先前笔记 18.6694 ms 仍记录。此处不含四档非空受限检索、监听、撤权与链接回归。

## 2026-12-26 · 凭据存储、计划与 Windows 独立桌面复核

定向回读 的 matrix33 共通过 160 例、跳过 1 例。Windows 五类文件占用通过。十六个测试文件并不覆盖全部性能门槛，布尔搜索与监听仍需优化。

## 2026-12-26 · Windows 实机与边界复验

部分。原生监听分片、回执时效与改写已复验。布尔查询四个非空可见档及 2000 项监听心跳仍未达标，需重测。 见顺序与回执。

## 2026-12-27 · Windows 工作台定向复核

59162d3e7 的监听回执在原输入上结果正确。2000 个文件，最长心跳间隔 943.69 ms，预算未过。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

原始首建超时定位及定向复验。仅对 Windows 桌面首次打开大型可写库启用两个小文件读取线程，原文件身份检查、快照顺序和唯一写入者不变。11 个文件 87 过 4 跳过，含 3 项平台限定和 1 项符号链接权限不足。受限搜索与 2000 文件突发仍待。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`3a6245322` 五类存储定向复验含参数及相邻用例 72/72、强杀前后 11/11、Windows 真实句柄 5/5。保留普通目录回退、磁盘不足注入与进程中止的边界。另见首建重入 12/12。检索与事件心跳仍超限。

## 2026-12-27 · 09:26 四槽、同步确认和减少动效

部分。2cd52c811 可见性、评分、祖先和撤权 44/44。e22cac033 批量监听事务首次 5 过 1 超时，原限重跑 6/6。保留 3a6245322 故障注入与真句柄的区别。2k 阻塞与热查仍超限。 受限语料 批量监听中断

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

2cd52c811 的可见语料、祖先路径、撤权和评分测试共 44/44，五档含非匹配语料。检索源文件到 c516846b8 无变化。仓库与调度包括未来 schema 只读、ID_CONFLICT、条件更新与监听，25 过 1 NTFS 大小写跳过。计划存储 15/15、恢复 22/22。调度保留 plans_wall_clock 和 pendingOccurrences。实跑 A 推 B 拉 1/1，另 46 项未选。原备份用例现位于 package.test.ts:269，全文件 59/59。故障测试的空间耗尽为注入，未填满物理磁盘。2k 阻塞、L3 检索性能仍未达标。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

逐文件核对存储故障矩阵的最后十份回执。四组矩阵 72 过、五类真实进程中断 11 过、Windows 文件占用 5 过，覆盖不可删写入回执和可重建缓存。后续扩展的搜索进程恢复第一次 5 过 1 超时，复验 6 过。受限搜索成本另计。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

五档受限热查与权限检查次数对照。独立复核确认稳定查询复用可见分区，来源是 Map。全可见零命中最快仍为 4119.782 ms。冷建批量写入或减少切片恢复点的重复守卫不能消除逐项物理授权，25 ms 未通过。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

独立复核了 外部插件 29 过 1 跳（等长、同 mtime 换包重信和在途撤权）及 Vault 故障矩阵 36/36（写前真实 junction 替换拒绝）。受限检索四文件 44/44。仍保留 L3 五档热查超标、取消与全进程 RSS 差距。没有将不同构建的功能检查记作性能通过。

## 2026-12-27 · 16:49 · 深目录保存与图谱外观首测

首轮反例在 901679045 上只加测试，4 项全部失败。ae7021069 经 72e459533 合入。Web 大树首筛按时间及行数分批，恢复前复核信号、能力与授权戳。交付前读当前条目，补查动态拒绝和新行，保留两轮同步逐行投影、真实路径和正文检查。独立审查指出同戳恢复授权时可能丢掉前半段，已加入对应测试。大树中断、撤权、外部删除、动态恢复及投影、搜索语法共 7 项通过。内核类型、lint、格式与行数通过。

原深目录同输入对照和修后长文实测。Windows 独立桌面 10000 篇、2000 任务、50000 字节，原驱动、保留原期限。eaf77a8f0 超时未确认 20 次，72e459533 按时确认 20/20，p95 6.4 ms。保存后 28093.31 ms 内核对 API 与磁盘，修订已变。最长引擎心跳间隔仍有 15638.47 ms。首筛分片未解决同步交付耗时，也未证明五档搜索或两千文件监听达标。

## 2026-12-27 · 19:51 · 首次打开、组字和新一轮 Windows 分片

逐档复算与连续证明要求。不能按事件代次跳过同步检查。
