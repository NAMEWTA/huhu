# A12 第四轮实施回执

2026-12-23 · t1gw · Windows · task04

已按独立审查 [t1hd/report01.md](../t1hd/report01.md) 复现并修复 S1–S8。本轮追加 6 个单亲提交，最终 `b393e917b6042b9c7dab9ca34b4ded5ef2734da5`，树 `c75127a0c0d429ae3e8063f24c764f15c7b86419`。最终按每个文件最后一次同范围或更大范围的结果计，**8 个定向文件，331 项通过，0 项失败，1 项平台跳过，96 项筛选未选中**。定向验证均已结束。独立复审和整合验收由 Lead 继续。

- 分支 `feat/a12-restricted-search-and-read-models`，起点 `edd5c0005a8d228d578a8f0e3ef6fc1511e58ad6`。工作树 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`。
- 回执 `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report04.md`。原始日志 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r4/`。编排目录与日志位于主检出，均不纳入产品提交。
- 开始时核对了 topic、manifest、t1gw 独占身份、根 AGENTS、原票 12、task03 范围、dev-build、dev-debug、dev-tdd。分支和工作区与派单一致。未发现同一既有故障已连续两次修复无效的情形。02 和 11 属于夹具输入或运行环境失败，保留首败后才取得相应业务反例。

## 提交与实际差异

| 变更 | 提交 | 父提交前缀 |
| --- | --- | --- |
| S2、S3 委派搜索和读取交付 | `60d07f73ecf06d08b1324e7056f83bfec1ac1262` | `edd5c0005` |
| S4 祖先路径校验 | `88737ac37c3b98e5cd426f302082db098c11f49d` | `60d07f73e` |
| S8 持久失败告警 | `44a8670fb2d4326a3b4cc162d7056f34fcb670e8` | `88737ac37` |
| S5 单项和批量完成确认 | `dd5e2a97aa79bf0a44805fa7640c7d108ac06900` | `44a8670fb` |
| S1 任务授权和执行准入 | `8d9b0112038df5b25e0ecb22e54019fc3a1ac34a` | `dd5e2a97a` |
| S6、S7 清边证明和分类核实 | `b393e917b6042b9c7dab9ca34b4ded5ef2734da5` | `8d9b01120` |

`git diff --shortstat edd5c0005a8d228d578a8f0e3ef6fc1511e58ad6 HEAD` 得到 `16 files changed, 828 insertions(+), 108 deletions(-)`。每次只暂存本族文件或对应测试段，核对暂存清单、统计、`git diff --check`、`git diff --cached --check`，提交后核对父提交、树和提交差异。未改写历史。

| 文件 | 新增 | 删除 |
| --- | ---: | ---: |
| `apps/engine/test/external-plugins.test.ts` | +52 | −0 |
| `packages/kernel/src/capabilities/health.ts` | +13 | −5 |
| `packages/kernel/src/dispatcher.ts` | +44 | −11 |
| `packages/kernel/test/kernel-exposure.test.ts` | +45 | −0 |
| `packages/kernel/test/search-restricted.test.ts` | +24 | −0 |
| `packages/vault/src/index/search-corpus.ts` | +15 | −2 |
| `packages/vault/src/index/vault-index.ts` | +45 | −10 |
| `packages/vault/test/storage-recovery-matrix.test.ts` | +40 | −0 |
| `plugins/tasks/src/engine/dispatch.ts` | +25 | −17 |
| `plugins/tasks/src/engine/index.ts` | +5 | −5 |
| `plugins/tasks/src/engine/service.ts` | +29 | −7 |
| `plugins/tasks/src/engine/task-batch.ts` | +87 | −35 |
| `plugins/tasks/src/engine/task-deletion.ts` | +37 | −14 |
| `plugins/tasks/src/engine/task-recovery.ts` | +1 | −0 |
| `plugins/tasks/test/persistence-http.test.ts` | +111 | −2 |
| `plugins/tasks/test/service.test.ts` | +255 | −0 |

## 可达性、首败和修复依据

### S1 · 撤权和最终派遣

11 用整套 Engine 启动夹具时先触及原 5 秒测试上限，清理报 EPERM。没有据此判定业务结果。保留原超时，改用真实启用监听复用的 SemanticRepository、TasksService、DispatchStore、TaskDispatch 和 TaskMcpCredentials，使用本地模拟执行器，在最终准入处观测发送。16 从公开的 accept 和 check 进入 sending，未操作排序事务、未手动失效，没有等待监听投递。直接将合法任务的 mcpAuthorization 清空后仍能取得凭据主体，再从文件完成任务后最终准入仍返回 `undefined`，即允许发送。

执行专用的 readCurrent 以 snapshotForWrite 同时取实体、诊断和依赖。授权、临时目录归属、执行请求和重试、领取、发送与最后回调按实时结果判断，读错或身份冲突关闭准入。普通详情和列表保留监听复用。20 另核对了热列表不复读任务正文、同 ID 冲突阻止准入和移除副本后恢复。外部执行被模拟，没有实际外发。

### S2 · 命名搜索重放

真实扩展写命令声明 `notes.create` 和 `vault.search`，显式授予 `notes.write` 与 `vault.read`。02 首次使用了长度 6 的步骤名，先收到 INVALID_INPUT。改为符合原约束的 `ranked-search` 后，03 验证了审查意见。命中行仍获准，仅非命中项改成受限标记，同一命名步骤仍给出 1.2992829841302609，当前未命名搜索为 1.0986122886681098。

调度器仍让原步骤账本先核对调用身份与输入。只有成功复用回执或加入并发请求、且本次没有执行的 `vault.search` 才重新执行只读检索，重新生成本次评分与交付证明。05 核对非命中撤权后的完整排名、命中同路径换文后的两次并发复用、同名异参拒绝、写步骤重复调用和原父意图重放。原写入只产生一条笔记。此测试还运行了 G3.4 CLI 与 HTTP 两例。父命令自己构造的普通写入回执仍遵循原意图语义。

### S3 · 交付时的工具选择

01 分别在 CLI 和 HTTP 凭据对应的 MCP 调用路径中，仅在评分微任务关闭搜索工具，旧实现两次都给出成功页。保留原读取能力定义，成功读取在最外层投影后、审计前，以及委派步骤交付前复查定义、主体、插件、工具选择、依赖及命令链。已发生副作用的写入保持原结果。04 核对拒绝码 CAPABILITY_NOT_EXPOSED、拒绝审计和重新开放后新请求恢复。06 覆盖调度器原有回执、授权和生命周期用例。

### S4 · 祖先目录替换

07 在首建让出后、监听更新和自写刷新前，将祖先目录改为指向库外同名文件的 Windows junction。首建和监听记录到打开库外目标，自写错误返回空失败集。复用库相对路径规范化规则，以真实父目录与库根下原逻辑位置对应为准。首次 stat、目录枚举、打开前、打开后读正文前及读后分别核对，继续比较文件描述符和路径身份。09 同时检查没有打开目标、内存没有新旧标题或词项、独立 SQLite 连接没有该行、恢复原目录后能重建。10 保持原末级链接、改名和批量 I/O 约束，Windows 无文件符号链接权限的既有一例按原条件跳过。目录 junction 三例均实跑。

### S5 · 完成确认和无变化判断

15 在监听尚未投递时合法重开前置，具体覆盖单项、批量、二者的写前授权、批量第二步发布以及外部移除已串联的边。原来 6 个请求都错误成功，最后一个返回空 changedIds。首次判断切到写快照。单项以首次确认的原因集合约束发布前状态。批量按选择项身份、版本和已发布步数，在提交前、每步发布前和定稿前核对。计算等待原因时还原本批自己改动的前置状态，批外前置取自当前核盘，不把单纯状态写入图版本。事务确认回滚后才向调用方还原确认错误。18 覆盖 6 个反例并加测已确认的单项在授权后出现另一等待身份，重新确认可以完成。原字节、无成功事件及图版本均有断言。

### S6 · 混合清边证明

17 在 A、C 都已有系统回收记录后让 A 出现两份同 ID 文件。只清 C 的事务提交后模拟回执丢失，移开副本，按原 operationId 恢复时原实现返回 complete，而 B 的原始文件仍含 A。清边前先持久记录排除项、相关任务和实际确认的 cleaningIds。跨写入等待后在操作钩子再次核盘，恢复时要求原确认范围与待核销集合相符。原记录更新成功后才释放证明。19 验证了 B 字节不被重复改写、A 的原始 ID 保留、关联任务冻结、仅 C 模板先退休，以及按原键核实 A 后才清剩余依赖和退休 A。两项合计仅回收两次。

### S7 · 分类晚到冲突

17 另在分类事务的提交前、发布前和定稿前注入原任务双副本，旧实现三例都错误完成，无关 ID 冲突对照通过。分类清理在计划、提交、发布和定稿各点使用同一时点核盘结果交叉核对原路径、声明 ID、文件诊断及范围内实体。已清边的条目仍保留原证明状态，晚到冲突只允许在原记录核实。19 对照分类树原字节、事件、重开冻结、未移走时拒绝核实、移走后同键完成及系统回收一次。无关冲突仍可完成。

### S8 · 已建索引的持久降级

08 用独立连接持有 BEGIN IMMEDIATE，在已成功首建后改正文。显式重建和增量刷新均能看到原持久词项、内部失败和无强制待清，健康页却显示已索引 1 个文件且为 ok。持久层分别记录整代和路径范围，成功更新无关行不能解除原告警。全量失败由完整重建或已确认全清解除，增量失败也可由同路径提交或已确认删除解除。健康页优先报告待清，再以固定提示报告缓存尚未同步，不输出底层错误。测试由 `health.run` 回读，独立 SQL 对照失败、无关更新和原范围追平三种状态。

## 逐文件验证

工作目录为上述 wt-slot-1。PowerShell 中使用 `$prog="D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program"`，PATH 前置 `$prog/bin`，TEMP 和 TMP 指向 `D:/Document/code/huhu/temp/win-tmp`。每条单测单独执行下列前缀加表中参数。所有单测和格式化命令经过同一共享锁，按文件串行，未设置任何超时覆盖。日志中时间戳为进入队列时间，Vitest 的 Start at 与 Duration 为实际执行记录。Windows 包装命令输出的 DEP0190 和 Vitest workspace 弃用提示仍保留。

`node "$prog/with-verify-slot.mjs" -- pnpm --config.verify-deps-before-run=false exec vitest run <表中参数>`

| 日志 | 单文件及筛选 | 实跑结果与跳过 | 退出码 |
| --- | --- | --- | ---: |
| `01-S3-red.log` | `packages/kernel/test/search-restricted.test.ts -t 'S3'` | 2 failed / 18 skipped (20) | 1 |
| `02-S2-red.log` | `apps/engine/test/external-plugins.test.ts -t 'S2'` | 1 failed / 29 skipped (30) | 1 |
| `03-S2-red.log` | `apps/engine/test/external-plugins.test.ts -t 'S2'` | 1 failed / 29 skipped (30) | 1 |
| `04-S3.log` | `packages/kernel/test/search-restricted.test.ts` | 20 passed (20) | 0 |
| `05-S2.log` | `apps/engine/test/external-plugins.test.ts -t '^[SG][23]'` | 3 passed / 27 skipped (30) | 0 |
| `06-delivery.log` | `packages/kernel/test/dispatcher.test.ts` | 35 passed (35) | 0 |
| `07-S4-red.log` | `packages/vault/test/storage-recovery-matrix.test.ts -t 'S4'` | 3 failed / 32 skipped (35) | 1 |
| `08-S8-red.log` | `packages/kernel/test/kernel-exposure.test.ts -t 'S8'` | 2 failed / 105 skipped (107) | 1 |
| `09-S4.log` | `packages/vault/test/storage-recovery-matrix.test.ts -t 'S4'` | 3 passed / 32 skipped (35) | 0 |
| `10-index.log` | `packages/vault/test/vault-index.test.ts` | 29 passed / 1 skipped (30) | 0 |
| `11-S1-red.log` | `plugins/tasks/test/persistence-http.test.ts -t 'S1'` | 1 failed / 69 skipped (70) | 1 |
| `12-S8.log` | `packages/kernel/test/kernel-exposure.test.ts -t 'S8'` | 2 passed / 105 skipped (107) | 0 |
| `13-matrix.log` | `packages/vault/test/storage-recovery-matrix.test.ts` | 35 passed (35) | 0 |
| `14-kernel.log` | `packages/kernel/test/kernel-exposure.test.ts` | 107 passed (107) | 0 |
| `15-S5-red.log` | `plugins/tasks/test/service.test.ts -t 'S5'` | 6 failed / 94 skipped (100) | 1 |
| `16-S1-red.log` | `plugins/tasks/test/persistence-http.test.ts -t 'S1'` | 1 failed / 69 skipped (70) | 1 |
| `17-S67-red.log` | `plugins/tasks/test/service.test.ts -t 'S[67]'` | 4 failed / 1 passed / 96 skipped (101) | 1 |
| `18-S5.log` | `plugins/tasks/test/service.test.ts -t 'S5'` | 7 passed / 94 skipped (101) | 0 |
| `19-S67.log` | `plugins/tasks/test/service.test.ts -t 'S[67]'` | 5 passed / 96 skipped (101) | 0 |
| `20-S1.log` | `plugins/tasks/test/persistence-http.test.ts -t 'S1'` | 1 passed / 69 skipped (70) | 0 |
| `21-service.log` | `plugins/tasks/test/service.test.ts` | 101 passed (101) | 0 |

### 最终按文件归并

| 文件 | 采用日志 | 通过 | 失败 | 平台跳过或筛选未运行 |
| --- | --- | ---: | ---: | ---: |
| `packages/kernel/test/search-restricted.test.ts` | 04-S3 | 20 | 0 | 0 |
| `apps/engine/test/external-plugins.test.ts` | 05-S2 | 3 | 0 | 27 |
| `packages/kernel/test/dispatcher.test.ts` | 06-delivery | 35 | 0 | 0 |
| `packages/vault/test/storage-recovery-matrix.test.ts` | 13-matrix | 35 | 0 | 0 |
| `packages/kernel/test/kernel-exposure.test.ts` | 14-kernel | 107 | 0 | 0 |
| `packages/vault/test/vault-index.test.ts` | 10-index | 29 | 0 | 1 |
| `plugins/tasks/test/persistence-http.test.ts` | 20-S1 | 1 | 0 | 69 |
| `plugins/tasks/test/service.test.ts` | 21-service | 101 | 0 | 0 |

05 的 27 项及 20 的 69 项为标题筛选未运行，10 的 1 项为平台跳过。初始反例和中间窄筛选不重复累计。验证对象为各次修复后的工作区，提交前格式化。04–06 对应 S2、S3，09–10 对应 S4，12–14 对应 S8 并包含 S4，18 对应 S5，19 对应 S6、S7，20 对应 S1，21 对应本轮任务服务合并后的工作区。没有宣称在同一最终提交上重跑所有文件。

### 格式和资源

每组先运行 `node "$prog/with-verify-slot.mjs" -- pnpm --config.verify-deps-before-run=false exec oxfmt <文件>`，再在 oxfmt 后加 `--check` 使用同一清单。service.test.ts 在 S5 格式化时已包含 S6 和 S7 测试，按变更族分开暂存。

| 日志 | 文件 | 格式化和检查 |
| --- | --- | --- |
| `fmt-S1.log` | `plugins/tasks/src/engine/service.ts plugins/tasks/src/engine/dispatch.ts plugins/tasks/src/engine/index.ts plugins/tasks/test/persistence-http.test.ts` | exit=0,exit=0 |
| `fmt-S23.log` | `packages/kernel/src/dispatcher.ts packages/kernel/test/search-restricted.test.ts apps/engine/test/external-plugins.test.ts` | exit=0,exit=0 |
| `fmt-S4.log` | `packages/vault/src/index/vault-index.ts packages/vault/test/storage-recovery-matrix.test.ts` | exit=0,exit=0 |
| `fmt-S5.log` | `plugins/tasks/src/engine/service.ts plugins/tasks/src/engine/task-batch.ts plugins/tasks/test/service.test.ts` | exit=0,exit=0 |
| `fmt-S67.log` | `plugins/tasks/src/engine/task-deletion.ts plugins/tasks/src/engine/task-recovery.ts` | exit=0,exit=0 |
| `fmt-S8.log` | `packages/vault/src/index/vault-index.ts packages/vault/src/index/search-corpus.ts packages/kernel/src/capabilities/health.ts packages/kernel/test/kernel-exposure.test.ts` | exit=0,exit=0 |

各次单测入队前复测最低可用物理内存 31.71 GiB、C 盘 42.65 GiB、D 盘 247.42 GiB。均满足 12 GiB 和每卷 40 GiB、使用率不高于 85% 的门槛。NTFS 无可用 inode 使用率。共享锁被其他任务占用时等待，运行期抽查见 monitor 日志。未启动其他 worker 或检出。

收尾执行 `git status --short --branch`、`git worktree list --porcelain`、`hc ls --all`、进程核对和 `df -h C:/ D:/`、`df -i C:/ D:/`。工作树干净，4 个既有检出、6 个本地 Herdr 活动终端。本次为已预留的 t1gw，保留 wt-slot-1 交 Lead 验收，未开新会话。未发现本工作树的测试、Electron 或开发服务残留。物理内存可用 32.23 GiB，C 和 D 分别可用 42.68、247.43 GiB。相关目录的忽略项仅既有 node_modules，未动共享依赖。保留日志 30 个，共 146271 字节。

11 的自动清理失败后，自动审批以策略阻止了递归移除命令。依据首败日志、夹具创建时间、路径、已退出的 writer PID 及无重解析点等信息逐项核对，只移除该测试生成的文件与空目录。另核对并回收了 13 生成的空只读夹具目录。两处均已确认不存在。

## 验证范围与交 Lead 的复验项

- 本轮仅运行下表中的逐文件单测和改动文件格式化。没有改测试超时、删减既有测试、修改共享验证脚本、运行整仓检查、E2E、构建、发包、性能、截图或启动开发服务器。未切分支、合并、推送或派发。未改 kernel/server、工作台、UI、P06、WS、A13 或业务文档。K01 保持纯可见语料排序，K09 保留摘要校验和强制清理，K10 的计划库及其索引、事务和数据包约束未改，K12 的执行与交付判定不使用监听缓存替代核盘。
- 请 Lead 在最终整合树串行复验。先复跑 05、20 和两个原排序在途案例（`plugins/tasks/test/persistence-http.test.ts` 的「排序首步落盘但未提交时，最终准入仍按当前前置状态拦截发送」及「排序未提交时，撤销另一任务的 MCP 授权立即关闭原凭据」）。再对接真实 Engine 的 MCP 返回前校验和原生发送前回调。S1 本轮成功证据限服务与凭据链，整套 Engine 启动在 11 中超时，未完成端到端验收。
- 在有文件符号链接权限的 Windows 和 POSIX 主机补跑 `packages/vault/test/vault-index.test.ts` 及父目录替换三例。S4 是多点路径与句柄复核，不能证明恶意进程在两次系统调用之间持续切换再还原路径时具备原子隔离。S8 告警按当前进程的实际持久结果维护，重开仍依靠首建核对，不增加新的磁盘告警格式。
- 建议重点复审清边范围落盘后、操作提交与回执释放之间的真实崩溃重启，以及分类回滚本身失败的恢复路径。本轮注入丢回执、重建服务并读回原记录，没有对进程断电。按原票再由 Lead 执行整合类型检查、全套验收、L3 同条件 E2 对照和正式宿主取证。这里不报告性能收益。
