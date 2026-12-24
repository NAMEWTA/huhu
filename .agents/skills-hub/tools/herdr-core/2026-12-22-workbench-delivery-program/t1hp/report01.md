# A12 第四轮第二组独立审查 · t1hp

**REQUEST_CHANGES，仅限 S1、S5、S6、S7。** 三轮报告中的四组原反例在指定目标上都有对应修复。沿实际调用方和断点继续检查，仍有一处执行准入缺口、两处确认或清边范围缺口，以及一处分类恢复入口缺口。下文为固定源码和测试断言的静态推演，未在本机复现故障，不评价整票。

## 比较依据

- 2026-12-23，Windows，`HC_TERMINAL_ID=t1hp`，manifest 为 `t1hp task01.md active`。先执行 `git status --short --branch`，主检出 `main...origin/main [ahead 1]`，有其他会话的编排及回执改动。已核对 topic、manifest、根 AGENTS、dev-huhu-mode、dev-review。按单由同一独立审查者分轴核对，未派发。
- 固定检出 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`。执行 `git -C <检出> diff 44a8670fb2d4326a3b4cc162d7056f34fcb670e8..b393e917b6042b9c7dab9ca34b4ded5ef2734da5` 的统计及分目录差异，以 `git log`、`git show -s` 核对单亲链 `44a8670fb → dd5e2a97a → 8d9b01120 → b393e917b`。目标树 `c75127a0c0d429ae3e8063f24c764f15c7b86419`。以 `git grep -n <模式> <SHA> -- <范围>`、`git show <SHA>:<路径>` 读取调用方及原件，不计活动树后续差异。前端确认调用方按本地 zh-modern-web-guidance 做了 `search "confirm modal dialog"` 和 `retrieve dialog,accessibility,html`，只核对数据传递。
- 共 8 文件，+550/−80。下文 T 指 `plugins/tasks/src/engine` 下的 `dispatch.ts`、`index.ts`、`service.ts`、`task-batch.ts`、`task-deletion.ts`、`task-recovery.ts` 及相关调用方，P 指 `plugins/tasks/test` 的 `persistence-http.test.ts` 和 `service.test.ts`。U 指 `plugins/tasks/src/ui`，V 指 `packages/vault/src`，K 指 `packages/kernel/src`，H 指 `plugins/homecli/src/engine`。行号均指目标 SHA。
- 契约为 Change A `tasks/12-restricted-search-bm25-and-read-models.md`、`spec.md:15,31,50`、`performance-engineering.md:55,59,63,67–76`、`breakthrough.md` 中读模型与授权约束，以及 [第三轮反例](../t1hd/report01.md)、[返修单](../t1gw/task04.md)、[实施回执](../t1gw/report04.md)。K09 核对连续性和内容证据，K12 核对执行、撤权与写前判断。排除另组 S2、S3、S4、S8。

## 规格轴

### S1 · Blocker · 原生问题回答重放仍可能按旧的开放状态外发

**原反例通过。** T/service.ts:364–378、task-dependencies.ts:78–97 与 V/semantic/repository.ts:123–158,200–203 从同一份严格核盘结果投影任务和依赖，按文件内容版本复用解析。T/dispatch.ts:300–332 同时检查运行身份、任务可用性、授权修订及完整授权内容。T/index.ts:1296–1297 接到 `apps/engine/src/builtin-engine-registry.ts:351–369` 和 K/server/task-mcp.ts:47–65,88–96，K/server/http-app.ts:98、mcp-http.ts:84–87,178–193 在入口及返回前检查。授权撤销后旧凭据关闭。

新派遣、重试、领取、发送及最终回调见 T/dispatch.ts:1073–1097,1178–1189,1280–1292,1354–1362,2009–2046,2084–2139,2158–2169。相同请求重取原回执不会再建派遣。H/index.ts:326–357、dispatch.ts:619–655、remote-task-dispatch.ts:480–501 在本地写入或远端提交前实际调用。P/persistence-http.test.ts:4785–4882 通过真实服务和凭据、模拟执行器检查热列表、同 ID 冲突、撤权、完成后拦截及零次发送。测试先撤权再完成，不能据此断言单独撤 MCP 授权就取消整个派遣。原排序在途两例在 1393–1495。

**阻断证据。** T/index.ts:877–894,1169–1178 的 `tasks.reply` 进入 T/dispatch.ts:421–433，普通回答改走实时读，`native_deferred` 仍进入 T/native-replies.ts:173–221 的普通读。T/dispatch.ts:1648–1676 恢复原回答时，T/native-replies.ts:259–295,304–332 在补评论前及占槽前都用 `tasks.read` 检查是否完成。T/dispatch.ts:748–754 另查重试和停止状态，未检查任务文件。已存在同 ID 回答评论时，T/service.ts:692–703、V/markdown/regions.ts:216–218 直接返回，绕过会核盘的 patch。监听复用在 `apps/engine/src/boot-vault.ts:64–69,100–116` 启用，V/watch/watcher.ts:189–195,304–305 默认合批 250 ms，普通读可以连续命中旧模型。

该分支调用 T/agent-dispatch-executor.ts:413–421 的 `homecli.runs.answer`，经 H/dispatch-capabilities.ts:126–159、dispatch.ts:364–389、sessions.ts:1590–1618 检查原会话和原生请求后可提交。它没有经过新派遣的 `finalAdmission`。这是基线已有的相邻执行入口遗漏，未发现前述 MCP 凭据检查本身再绕行。

**最小复验。** 沿 P/persistence-http.test.ts:2904–3005 的规则占槽夹具，原问题保持 awaiting，第一轮让回答评论落盘但取槽失败，回执仍 pending。保持原会话活跃，预热含评论的开放任务，在无其他事务或缓存失效的情况下直接把该文件改为 completed，立即给原回答放行槽并重放。可在 watched 仓储直接控制 `replay` 的取槽回调先 false 后 true，排除计时波动。按代码两次检查均可读到 open，去重不写评论，最终走 answer。应按原 replyId 过期、零次 answer、仅一条评论。另测受理前已完成直接拒绝，以及 sending/unknown 只走 inspectAnswer。建议受理和 pending 发送都用实时核盘，保留越过发送边界后只对账的分支。

### S5 · Major · 单项确认未绑定用户看到的等待原因

**原反例通过。** T/service.ts:622–653 首次核盘，授权后按原路径和文件版本重查，未确认的重开及请求中新增的等待原因会被拒绝。V/semantic/repository.ts:222–242,300–319,354–380 保留条件写与重试回调。T/task-batch.ts:53–75,130–152,328–358 先核盘校验选择和图，即使串联零步骤也已做首次判断。图版本不含完成状态，见 T/task-dependencies.ts:81–88。

批量入口 T/index.ts:302–309,1443、`packages/contracts/src/task-mutations.ts:50–59` 和 U/TaskOrganization.tsx:201–206,357–381,575–583 传递并重新展示具体等待集合。T/task-batch.ts:87–127,164–218 在提交、逐步发布和定稿核对已发布步数对应的路径及版本，按本批原状态和外部最新状态计算等待原因。V/operations.ts:464–494,531–558 区分回滚成功与待核实。P/service.test.ts:957–1028,2348–2429 覆盖原因集合、早期及授权后重开、第二步发布、原字节、事件及空操作。未见新增用例单独在批量定稿钩子注入变更。

**阻断证据。** U/EarlyTaskCompletionDialog.tsx:19–40 展示保存下来的等待原因。U/useTaskStatusChanges.ts:23,157–169,219–255,271–275 只保留布尔确认，部分入口还会延迟 5 秒提交，见 U/HomeWidget.tsx:89–105 和 TasksModule.tsx:828,1509–1511。T/index.ts:717–729,1619–1621 与 `apps/cli/src/main.ts:382–402` 也只传目标版本及布尔值。T/service.ts:634 把处理请求时的全部等待原因视为已确认。P/service.test.ts:2389–2410 只在服务首次读取后添加等待项，最后相同参数的 true 调用直接成功，没有提交任何新披露内容。

**最小复验。** B 依赖开放的 A 和已完成的 C，弹窗只展示 A。确认后、请求到达前合法重开 C，保持 B 原版本，再提交原确认。无需监听延迟，首次核盘会把 A、C 一并计为确认，写入 B 和完成评论。应拒绝、返回含 C 的原因、B 字节不变且无成功事件。建议复用批量的披露内容校验，同步切换描述符、服务、工作台、首页与 CLI。另测原持久意图重放只取旧回执，不重复写评论。

### S6 · Major · 清边证明限定了移除项，仍会漏掉发生同 ID 冲突的已知后续任务

**原反例通过。** T/task-deletion.ts:270–294,478–545,548–567 和 task-recovery.ts:25–38,74–99 在写边或退休标记前持久保存排除项、关联 ID 和 `cleaningIds`，按原记录消费已提交证明，集合不符拒绝，先保存再释放。V/operations.ts:329–342,465–477,995–1014 保护未释放的提交证明。P/service.test.ts:2109–2193 覆盖只清 C、丢回执、移走 A 双副本、原号恢复、核实 A 后再清、退休顺序、B 原字节与冻结、回收两次。另见 1331–1428 的永久删除确认刷新及 2280–2322 的单项重放。这里重建 TasksService 时复用了原 deps，未模拟进程断电。

**阻断证据与最小复验。** 在原 S6 夹具的 `restore` 中再复制一份 B 到同任务目录的另一普通 Markdown 文件，其他步骤保持不变。两条 removed 已持久化，A 有双副本，B 的原件及副本都含 A、C。T/task-deletion.ts:98–113 已把 B 记作关联项，但 V/semantic/repository.ts:160–176 把两份 B 仅列入 ID_CONFLICT。T/task-deletion.ts:494–540 只核对移除项缺失，按 entities 构造 affected。只要冲突持续到提交，图版本比较仍相等，C 的模板退休步骤可单独提交，证明中没有 B 的补丁。

按原用例丢失提交回复，移走 A 的副本及 B 的额外副本，再用原 operationId 恢复。此时 B 已可唯一读取，仍含 C。第 487–496 行只比较 C 的移除范围，已有 proof 就跳过生成补丁，第 560–565 行可核销 C。随后核实 A 只会清 A，最终可返回 complete 而 B 原文件仍含 C。可见边会隐藏不存在的前置，见 `plugins/tasks/src/shared/dependency-index.ts:17–31`，必须查 B 原字节和 prerequisiteIds。

建议将已知受影响的后续身份纳入证明或待核实范围，无法确认时保持冻结，消除冲突后按原记录和当前版本补清，不能改写冲突副本。复验要求 C 未清前不报整批完成，最终 B 无残留、模板标记正确、回收仍仅两次。无关 ID 冲突不应全库阻塞。

### S7 · Major · 分类冲突回滚后若待核实记录未写成，重开会丢失工作台恢复入口

**原反例通过。** T/task-deletion.ts:321–337,573–629 在计划、提交、发布和定稿检查原路径、实体、声明 ID 及诊断，定稿另查原分类集合。清过边的项目保留 cleaned，282–287 行阻止再次回收。P/service.test.ts:2195–2278 在三处注入同 ID 双副本及一组无关冲突，核对树原字节、事件、重开冻结、移走前拒绝核实、移走后原号完成和单次回收。正常保存待核实记录时，这条恢复链成立。

**阻断证据与最小复验。** 沿 finalize 例保留双副本，允许分类回滚成功，仅让随后首次含 uncertain 的删除记录写入在真正落盘前失败。T/task-deletion.ts:560–563 已先保存 removed 且 cleaned 的记录，591–596 的冲突仅改变内存，V/operations.ts:535–558,811–846 回滚分类，T/task-deletion.ts:300–308 才持久化待核实结果。若该写入失败，重开时磁盘仍是全部 removed 且 cleaned、foldersRemoved 为空、无 recoveryProblem 的旧记录。该断点也可用保存失败模拟，无需假定真实断电已发生。

第 221–249 行把它投影为 partial，T/task-recovery.ts:83–112 不冻结关联项。U/TasksModule.tsx:468–475,1417–1421 虽读取删除记录，但 U/TaskOrganization.tsx:46–61,294–298 会过滤这条记录，且无法继续提交。后端仍可手工通过原 operationId 调 resume，不能据此认为工作台也可恢复。建议清边核销时持久标记分类阶段未决，待分类提交、明确冲突或完成恢复后再解除。复验重开仍能从原记录进入核实，B 保持冻结，树与已清边字节正确，无误发分类删除事件，不重复回收。另测回滚自身失败并保留 needs_attention 的情况，未推断实际文件损失。

## 规范轴

依据根 AGENTS「按行为验收改动」「直接替换旧实现，保留现有能力」分别判断。

1. **Blocker，执行调用方未同步。** S1 新派遣及 MCP 校验已使用内容核盘，原生回答受理和重放仍把监听缓存用于执行判断，违反 K12。测试使用模拟 dispatch 的最终回调，不能代替 answer 分支。
2. **Major，确认与实际写入内容无法对应。** S5 批量契约及调用方一致，单项缺少从用户披露到写入的身份依据。不能仅凭服务入口以后的两次读取证明用户确认过全部等待项。
3. **Major，原回执与恢复结果不能完整回读。** S6 存在已知后续项缺失却可核销的路径，S7 存在原记录未结但工作台不展示的路径。应沿原业务标识处理。T/index.ts:132–139,294–309,334–361,1439–1469 及 U/TaskOrganization.tsx:309–355 已区分删除原操作与恢复输入，并复查原操作权限。K/dispatcher.ts:372–415,793–811 会复用同意图结果，异参拒绝，结果未知时查原记录，不能换键重发删除。

八文件均在返修授权范围。未见新增兼容读取、双写、外发通道、依赖、降低测试断言或调整超时。以上为修复未覆盖的相邻路径或既有阶段间隙，未把全部问题归为三个提交新引入的回归。

## 证据边界

- [实施回执](../t1gw/report04.md) 记载 Windows 逐文件运行 `pnpm --config.verify-deps-before-run=false exec vitest run <文件> [筛选]`。11 的 Engine 夹具超时及清理 EPERM 不算业务反例。16 的 S1 首败后，20 定向 1 通过、69 未选。15 的 S5 六例失败后，18 七例通过。17 的 S6/S7 四例失败、一例通过后，19 五例通过。21 的 service 文件 101 通过。均为实施者工作区记录，未独立读取日志或认定在最终 SHA 统一重跑。
- 本轮仅静态审查。实跑用例 0，失败、跳过和在途验证均无。未运行单测、Engine、服务、E2E、类型检查、构建、截图、性能、故障注入、真实系统回收、真实原生发送或进程崩溃重启。请 Lead 串行复验上述四个最小场景及 P/persistence-http.test.ts:1393,1444 的原排序在途两例，并核对真实 MCP 返回前检查和本地、远端最终提交。无性能结论。

**本组汇总**　规格轴 4 项，最高 Blocker。规范轴 3 类，最高 Blocker。
