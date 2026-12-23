# A12 第五轮实施回执

2026-12-23 · t1gw · Windows x64 / NTFS · Node v24.21.0 · Vitest 3.2.7

S4 和 S8 本单所列问题已修复，最终按每个文件最后一次有效运行计，9 个定向文件，136 项通过，0 项失败，4 项平台跳过，231 项筛选未选中。首败和中间结果逐次列在下文。结论只覆盖指定范围与实际运行场景。

## 基线和交付

- 工作树 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`，分支 `feat/a12-restricted-search-and-read-models`。起点 `b393e917b6042b9c7dab9ca34b4ded5ef2734da5`，交验 `f8ded41af28a91cd97f42f462066c60e561d04e4`。
- 日志目录 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r5/`。本轮使用原有会话和检出，未派发、切分支、写其他检出的源码、合并、推送或改历史。共享位置仅本单证据、验证锁和指定回执。
- 逐笔检查暂存文件、`git diff --check` 和 `git diff --cached --check`，核对提交树与暂存树一致。累计改动 14 个文件，新增 970 行，删除 78 行。`apps/engine/src/boot.ts` 从 439 行变为 437 行。

| 范围 | 提交 | 父提交 | 树 |
| --- | --- | --- | --- |
| S8 取消结算 | `926c6af1103d52c294bfd5ec6b7ad4f65b55318a` | `b393e917b6042b9c7dab9ca34b4ded5ef2734da5` | `aa7bb5551d34983f512029d59dadd685692318e2` |
| S4 监听夹具及反例 | `b939e3cec2449bc2e00ea5f6897b2a68ca6f7b1c` | `926c6af1103d52c294bfd5ec6b7ad4f65b55318a` | `31229158e4d7f75ebd8100cb9dad8be5b39ce4d7` |
| S4 实例绑定与隔离 | `f8ded41af28a91cd97f42f462066c60e561d04e4` | `b939e3cec2449bc2e00ea5f6897b2a68ca6f7b1c` | `26bf3a77077d441680774cd7958af1f458774be2` |

| 文件 | 新增 | 删除 |
| --- | ---: | ---: |
| `apps/engine/src/boot-vault.ts` | 1 | 0 |
| `apps/engine/src/boot.ts` | 5 | 5 |
| `packages/kernel/src/capabilities/health.ts` | 27 | 21 |
| `packages/kernel/test/index-health.test.ts` | 174 | 0 |
| `packages/vault/src/identity.ts` | 51 | 0 |
| `packages/vault/src/index/search-corpus.ts` | 27 | 1 |
| `packages/vault/src/index/vault-index.ts` | 81 | 29 |
| `packages/vault/src/vault.ts` | 7 | 2 |
| `packages/vault/src/watch/snapshot.ts` | 16 | 6 |
| `packages/vault/src/watch/watcher.ts` | 94 | 10 |
| `packages/vault/src/write.ts` | 6 | 2 |
| `packages/vault/test/index-root.test.ts` | 386 | 0 |
| `packages/vault/test/storage-recovery-matrix.test.ts` | 60 | 0 |
| `packages/vault/test/watcher.test.ts` | 35 | 2 |

## 复现、判断和处理

本轮按 task05 接续 task03 的验证锁、task04 的范围限制和原票 12。开始已执行 `git status --short --branch`，核对 t1gw、topic、manifest、根 AGENTS、dev-build、dev-debug、dev-tdd 和原票。已读同批 `t1hd/report06.md`、`t1hn/report01.md`，在本轮指定基线上独立复现两个相邻缺口。审查所指的下级目录替换、已建索引锁忙与这两条新时序分开取证。未扩大到任务业务或整票验收。

### S8 取消重建后在用行未提交

- 首败见 01 和 02。55 份合成资料正常首建，重建分批让出时改现存文件，经 `refreshPaths` 或 `applyChanges(modified)` 更新在用索引，取消并等待重建结算。首次主动刷新明确返回未确认路径。只读 SQL 回查仍是旧词，内存只命中新词，无清理义务，但原实现的 `searchCacheFailure` 为 undefined。进程内登记并调用 `vault.reindex`、`vault.reindexCancel` 和 `health.run`，refresh、watch、pair、withdraw 四种情形的索引子项均误报正常。比较索引子项，避免其他检查掩盖结果。
- 根因是候选和在用行共用事务。成功回滚只撤销了磁盘变更，未撤销已对外可查的内存更新。沿用 `SearchSource` 和 `SearchCorpus.recordPersistence`。只在已首建、有可写语料库、策略已核实、非撤回路径更新在用行时暂记首次更新前的内容依据。文本比较完整字节摘要，纯路径和超限项按其确定的元数据类型比较。按路径去重，未发布时只登记最终仍存活且不同的投影。独立清理回查成功同步扣除，含提前回滚和全清。保留整代失败、强制清理与手动失败各自的核销条件。
- 04、05、07、12、17 验证无更新取消、同内容回声、改后还原、同路径多次写、只读、完整发布、两条仅恢复一条、无关刷新、锁忙失败后重试、按路径撤回、提前清理和删除。独立连接查旧词、新词及清理结果。未确认时持续告警，指定范围提交、完整对账或相应清理确认后才解除。无新的业务写入、重发、轮询或取消时整库重扫。

### S4 只读打开的实例与实际采集根

- 首败见 03。用相同 vault.json、相同相对路径但标题、正文、标签和反链不同的两个目录，既改真实 Windows junction，也将同一物理路径换成另一目录实例。原实现每次从当前入口导出两端参照，构造前、让出后、读取中、增量、主动刷新、查询、空快照、订阅或首建期间等 13 项未能按预期拒绝。原生缓冲与轮询能开读错误目标，启动也可意外成功。稳定链接正例通过。此处证据是开读、会话内投影和健康结果，未据此判定外发或 SQLite 泄漏。
- `Vault.open` 在读取元数据之前记录实际根及现有 `directoryInstance` 的 dev/ino、birthtimeNs，交出只读会话前复核。保留用户入口。文件、索引、Engine 和监听共用同一证据。路径重新解析与实例必须同时吻合，不能用库 ID、路径字符串或两个空身份放行。实例缺失时拒绝接纳。保留下级目录真实路径、相对名、大小上限、句柄和读后校验。
- 订阅前后、续订、共享枚举、监听摘要、缓冲消费、轮询、索引构建、分片、增量与发布都核对绑定。失配作废检索代次及分区，标记未追平，隔离树、标题正文、标签、反链和计数。首建失败经原启动清理链退订并抛错。运行中丢弃不可信批次，原生监听降为既有轮询，避免误报整库删除。原实例恢复后重新采集、重建内容并更新监听基线。仅恢复入口不能解除隔离，其他实例需重开。健康检查单列固定的原目录提示，跳过此时无法安全取证的文件扫描和附加检查，不误报写盘失败。
- 06、07、09–13、15、16 覆盖真实开库、监听与索引入口、开库中途换向、同名换根、摘要与正文读取时换向、取证异常及空身份、查询中失配、恢复前后、原链接稳定和 Engine 只读读板。换根测试替身控制 Parcel 回调与退订时机，磁盘目录与内容真实。稳定原生首建共享一次枚举。静态受限页中 26 个候选均重新授权，根 stat 不超过 3 次，未开读正文。只读链从开库到关闭，核查写入函数、打开标志、预置缓存及文件原文。该结论针对资料、监听和检索缓存，宿主独立运行状态沿用原约定。
- 08 的两项失败在第一次查询 oldword，尚未进行外部改写。基线 `vault-index.ts` 的文件键含纳秒时间，开读时必须与句柄相符。原粗时钟夹具只固定 lstat，fstat 仍是真实时间。仅修夹具，在同一个 dev/ino 的句柄侧也模拟粗时间，保留原断言，并新增只有路径时间变化时拒绝采信、恢复后才索引的反例。15 回跑整个文件。没有放宽产品校验或改变超时。

## 命令和所有实跑记录

在工作树根运行。按 topic 把共享目录的 `bin` 放在 PATH 首位，TEMP 和 TMP 均指向 `D:/Document/code/huhu/temp/win-tmp`。所有格式化与单测均通过同一共享验证锁，每次一个验证进程，每次 Vitest 一个文件。表内参数原样接在以下命令之后。01–03 各在对应的产品修复之前叠加反例执行。04、05 为 S8 复验，工作区已有部分 S4 接线，非纯提交快照。06 以后在 S4 候选上执行，08 后只调整测试夹具和补充断言。

```powershell
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run <下表参数>
```

| 日志 | 单文件与筛选参数 | Vitest 结果 | 退出 |
| --- | --- | --- | ---: |
| `01-S8-red.log` | `packages/vault/test/storage-recovery-matrix.test.ts -t '存活投影不可提前确认'` | 1 failed  /  34 skipped (35) | 1 |
| `02-health-red.log` | `packages/kernel/test/index-health.test.ts` | 4 failed  /  4 passed (8) | 1 |
| `03-root-red.log` | `packages/vault/test/index-root.test.ts` | 13 failed  /  1 passed (14) | 1 |
| `04-S8.log` | `packages/kernel/test/index-health.test.ts` | 9 passed (9) | 0 |
| `05-matrix.log` | `packages/vault/test/storage-recovery-matrix.test.ts` | 36 passed (36) | 0 |
| `06-root.log` | `packages/vault/test/index-root.test.ts` | 17 passed (17) | 0 |
| `07-health.log` | `packages/kernel/test/index-health.test.ts` | 10 passed (10) | 0 |
| `08-watcher.log` | `packages/vault/test/watcher.test.ts` | 2 failed  /  14 passed  /  3 skipped (19) | 1 |
| `09-index.log` | `packages/vault/test/vault-index.test.ts` | 29 passed  /  1 skipped (30) | 0 |
| `10-open.log` | `packages/vault/test/vault.test.ts -t '只读'` | 3 passed  /  77 skipped (80) | 0 |
| `11-restricted.log` | `packages/kernel/test/search-restricted.test.ts` | 20 passed (20) | 0 |
| `12-storage.log` | `packages/vault/test/storage-recovery-matrix.test.ts` | 36 passed (36) | 0 |
| `13-boot.log` | `apps/engine/test/engine.test.ts -t '只读从原'` | 1 passed  /  49 skipped (50) | 0 |
| `14-lock-health.log` | `packages/kernel/test/kernel-exposure.test.ts -t '已建索引'` | 107 skipped (107) | 0 |
| `15-watcher.log` | `packages/vault/test/watcher.test.ts` | 17 passed  /  3 skipped (20) | 0 |
| `16-readonly.log` | `packages/vault/test/index-root.test.ts` | 18 passed (18) | 0 |
| `17-persistence.log` | `packages/kernel/test/kernel-exposure.test.ts -t '持久失败持续告警'` | 2 passed  /  105 skipped (107) | 0 |

14 的筛选词“已建索引”未命中，107 项全跳过，不计作通过。17 用实际名称“持久失败持续告警”重跑，rebuild、refresh 两项均通过。最终 4 项跳过中，09 有一项缺少文件符号链接权限，15 有两项限 Linux 及一项 Windows 跳过的自写回声用例。10、13、17 各有 77、49、105 项因定向筛选未选。01–03、08 的失败、14 的空跑全部保留。没有失败待复验或本单仍在执行的验证。日志中的 Vitest workspace 弃用提示和 Node DEP0190 来自现有配置和共享包装器。

格式化均在同一命令前缀下执行。将 `vitest run` 替换为 `oxfmt` 写入，再用 `oxfmt --check` 复核各行所列相同文件。

- fmt-S4.log · `packages/vault/src/identity.ts packages/vault/src/vault.ts packages/vault/src/write.ts packages/vault/src/watch/snapshot.ts packages/vault/src/watch/watcher.ts packages/vault/src/index/vault-index.ts apps/engine/src/boot.ts apps/engine/src/boot-vault.ts packages/vault/test/index-root.test.ts packages/kernel/test/index-health.test.ts packages/kernel/src/capabilities/health.ts` · exit=0,exit=0
- fmt-S8.log · `packages/vault/src/index/search-corpus.ts packages/vault/src/index/vault-index.ts packages/vault/test/storage-recovery-matrix.test.ts packages/kernel/test/index-health.test.ts` · exit=0,exit=0
- fmt-watch-tests.log · `packages/vault/test/watcher.test.ts packages/vault/test/index-root.test.ts` · exit=0,exit=0

## 资源、回收与范围

每次排队前检查可用物理内存和实际卷，并通过监控日志复查运行期间资源。各单测日志头的最低可用值依次为内存 35.15 GiB、C 盘 42.65 GiB、D 盘 247.23 GiB。NTFS 不提供有效 inode 占用。两次存储矩阵创建的空只读临时目录 `huhu-readonly-dd1d92f2a734`、`huhu-readonly-780c4be04804` 已按时间、位置和内容核实，逐层非递归回收并确认不存在。

收尾核对 `git status --short --branch`、`git worktree list --porcelain`、`hc ls --all`、本地进程、`df -h C:/ D:/` 与 `df -i C:/ D:/`。可用内存 34.97 GiB，C、D 分别可用 42.65、247.28 GiB。已有 4 个检出，6 个本地 Herdr 活动终端，另列远端 ubuntu26 不可达。未发现本树测试、Electron 或开发服务残留。相关目录忽略项仅已有 node_modules，保留指定工作树供 Lead 验收。最后一次 git commit 触发 Git 自动维护，已正常退出，工作树干净。证据目录共 25 个文件、62,307 字节，含 17 份测试日志、3 份格式日志和 5 份资源采样。

## 未验与 Lead 接续

- 未跑 E2E、性能、截图、构建、打包、全仓类型检查、lint 或完整套件，未改超时。未改任务业务、A13、kernel/server、工作台、UI、WS、业务文档、验收脚本或计划数据库。K01 仍按可见语料打分，K09 不以时间戳代替对账，K10 计划库未动，K12 的权限与路径判断没有借用监听缓存。没有性能收益结论。
- 请 Lead 在整合树按同一锁串行复跑 07、09、11、12、13、15–17，独立复核同库 ID、不同实例及取消后部分清理时序。Windows 开启文件符号链接权限并在 Linux 补跑跳过项。用真实宿主补验原生订阅续订、失配时整机启动回滚、恢复后再查、权限变动及多主体交付。此处失配启动回滚证据限监听器退订和静态接线，实际 Engine 正向读板单测已跑。
- 身份检查为多点重新核实，无法保证两次系统调用之间被替换又换回的原子隔离。无法提供目录实例证据的卷按无法核实处理，未实测弱卷或跨平台原生事件时序。恢复后原生降级会话沿用既有轮询。S8 告警由当前进程维护，重开按既有首建流程对账。未实测断电、真实用户资料或跨进程崩溃恢复。整合后的类型检查、L3 同输入 E2 双侧对照及最终套件仍由 Lead 负责。
