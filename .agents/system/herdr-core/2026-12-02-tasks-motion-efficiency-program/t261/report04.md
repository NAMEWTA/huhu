# Task 04 · Tasks 后端修复复审

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端 — `t261`（`codex-review-p1b`）
- 派发单与回执 — `t261/task04.md`、`t261/report04.md`
- 固定范围 — 主仓库 `main` 的 `b355660ae1cc5c434ef3710a56b41db90bde48d2..2e5576cb45f734c942f6a1bbaeb319a1bce51a18`，范围内只有修复提交 `2e5576cb`。下列行号取自目标提交，历史证据单独注明。
- 执行结果 — `done`。原 7 项有 6 项在原触发场景下闭环，第 3 项的恢复路径仍有 P1 缺口。另发现 3 项 P2，其中 2 项由本轮接入引入，1 项在基线已有。AW6 AU17 的既有断言漂移另列。未发现 P0。
- 依据 — 原审查、Tasks S2/S3/S5/S7、批次 B7 的 T2/T3。[原审查](report01.md) · [Tasks 规格](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md) · [分类与批量](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/06-folders-and-batch.md) · [派发准入](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/07-dispatch-admission.md) · [T2/T3](../../../../dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/tasks/20-proof-closure.md)

## 原报告第 1–7 项

1. **已闭环 · P1 · 原记录明确未送达时，重试重新走首发准入。** `definitelyUnsent` 仅识别未绑定执行、因目标不可用或不支持而阻塞的记录。该重试在受理、受理落盘前、领取和 `sendingIssue` 都调用同一首发阻断逻辑，后者重查任务就绪、前置、`startAt`、只读与恢复冻结，并核对原快照的当前工作区配置。受理与发送还各查 `availableAt`，最后的宿主准入复用 `sendingIssue` 与原回执证据。确认失败后重试仍须有原执行失败回执，并保持同一 run、原快照及身份检查。定向用例覆盖重开前置、文件只读、工作区失效、未来开始时间、预检延迟、发送态落盘后外部重开及宿主最后回调。见 `plugins/tasks/src/engine/service.ts:99`，`plugins/tasks/src/engine/dispatch.ts:871`、`:897`、`:922`、`:1401`、`:1435`、`:1450`、`:1484`，`plugins/tasks/test/persistence-http.test.ts:737`、`:1151`。

2. **已闭环 · P1 · 远端准备后改绑，提交前停在旧目标之外。** 远端在预留写入后、调用提交前重读原工作区 revision，核对 machine、Core 和 root。尚未尝试提交时，释放同一绑定的预留并持久化未送达原因。重交和 inspect 可读取该原因，Tasks 的发送与对账路径都会消费此回执。回归测试在预留持久化之后改绑，验证原控制目录没有收到额外输入、重新打开适配器后仍取到未送达。见 `plugins/homecli/src/engine/spaces.ts:233`、`:254`，`plugins/homecli/src/engine/remote-task-dispatch.ts:205`、`:293`、`:320`、`:352`，`plugins/tasks/src/engine/agent-dispatch-executor.ts:45`、`:200`，`plugins/homecli/test/remote-task-dispatch.test.ts:154`，`plugins/tasks/test/agent-dispatch-executor.test.ts:57`。

3. **仍存缺口 · P1 · 首次提交绑定预览，恢复时仍可删除已移出原子树的任务。** 首次提交的服务端契约已经要求 `expectedTreeVersion`、`expectedGraphVersion` 和 `tasks: [{ id, expectedVersion }]`，拒绝重复 ID，支持空分类。服务端核对树、图与成员集合，保存并使用客户端预览中的每项版本。测试覆盖预览后新增成员、编辑后续任务，以及仅清理成功移除的关联。**剩余路径**是分类 A 下含子分类 B，删除 A 时 B 中的任务由回收站拒收并返回永久删除确认。另一窗口通过 `tasks.folders.move` 将 B 移到 A 外，任务自身的路径、版本及 `folderId` 未变。用户沿原 operation 继续确认时，`resume` 直接进入 `advance`，`attempt` 仍接受原任务与 token。外部分类树变化到最后移除分类节点时才被检查，此时任务文件可能已永久删除。恢复前及各删除副作用前应重新核对原分类范围，对已移出的任务返回冲突，请求新的预览和确认。现有测试没有在两次提交之间移动子分类，也未覆盖有内部依赖的部分成功，见下节。见 `packages/contracts/src/task-mutations.ts:9`、`:34`，`plugins/tasks/src/engine/task-deletion.ts:75`、`:135`、`:192`、`:249`、`:356`，`plugins/tasks/src/engine/folders.ts:167`、`:221`，`packages/vault/src/system-deletion.ts:75`，`plugins/tasks/test/persistence-http.test.ts:360`，`plugins/tasks/test/service.test.ts:487`、`:555`。

4. **已闭环 · P1 · 自定义文件名的半批状态在跨重启恢复中关闭首发准入。** 创建和补丁步骤从语义实体带稳定 ID，操作日志准备时持久化 ID。Tasks 从未完成日志取 ID，缺失或无效时全域暂停准入，分类树步骤按同一个文件常量识别。读模型将受影响任务标为恢复中，后续的依赖投影因此不能将半批完成视为有效解锁。新增测试把前置改名为 `custom.md`，在首步写入后使回滚需核实，重建服务后断言前置与后续受阻，另断言缺 ID 时不放行无关任务。见 `packages/vault/src/semantic/repository.ts:141`、`:206`，`packages/vault/src/operations.ts:151`、`:175`，`plugins/tasks/src/engine/task-recovery.ts:70`，`plugins/tasks/src/engine/task-dependencies.ts:62`，`plugins/tasks/test/service.test.ts:637`。

5. **已闭环 · P1 · 分类复制与普通任务选择共用桌面写入边界。** 能力将受信 caller 交给原 `workspace-write` 选择校验。每条副本的目标重置为新会话后，在任何步骤发布前校验新执行配置。含写入 profile 的 Web 请求整组拒绝，桌面复制仍可通过，实际配置和执行授权依旧由 HomeCLI 在派发时核对。测试用真实 dispatcher 的 Web caller 请求复制造有该配置的嵌套分类，断言分类树未变及桌面成功。见 `plugins/tasks/src/engine/index.ts:835`、`:1085`，`plugins/tasks/src/engine/task-batch.ts:173`、`:185`、`:215`，`plugins/homecli/src/engine/dispatch.ts:387`，`plugins/tasks/test/persistence-http.test.ts:368`。

6. **已闭环 · P2 · 已结束的已有会话不再作为可派候选或首次受理。** 规则预览和冻结共用 `targetEligibility`，按区分出的会话、历史目标和原因生成跳过结果。受理对已有会话走同一目标查询，明确结束或不支持时拒绝写 pending，临时占用仍可由人工请求排队，扫描将其记作 busy。正式发生在冻结后才发现会话结束时会持久化一项跳过记录。新增测试覆盖占用、结束、人工/工具拒绝，以及冻结之后、受理前结束。该接入还有锁持有时间和用户可见文案两项 P2，见下节。见 `plugins/automations/src/engine/service.ts:337`、`:351`，`plugins/automations/src/engine/task-scan-occurrences.ts:393`、`:478`，`plugins/tasks/src/engine/agent-dispatch-executor.ts:113`、`:135`，`plugins/tasks/src/engine/dispatch.ts:781`、`:816`，`plugins/automations/test/task-scan-occurrences.test.ts:977`、`:1028`。

7. **已闭环 · P2 · 只读后续在回收前拦截，晚到变化保留可恢复状态。** 回收前及系统删除入口的最终回调会检查待清理入边。已知只读时返回逐项冲突，原任务与原边均保留。回收后才发现只读时，记录已移除项、受影响 ID 与恢复问题，并在重启后保持冻结。后续变得可写后可以继续原操作清边，已移除项不再调用回收站。测试分别覆盖两种时序，并断言恢复使用原操作。分类删除的原始确认与清边版本交互见下节。见 `plugins/tasks/src/engine/task-deletion.ts:209`、`:234`、`:257`、`:275`、`:322`，`plugins/tasks/src/engine/task-recovery.ts:74`，`plugins/tasks/test/service.test.ts:595`。

## 本轮补充发现

1. **P2 · 分类删除自己的清边会使已签发的永久删除确认失效。** A、B 同属待删除分类，且 B 依赖 A。系统回收 A 成功、回收 B 拒收时，会先给 B 签发永久删除 token，随后本次操作的清边写入 B。日志保留 B 在最初预览的版本，清边改变了文件版本及 token 对应的修订。沿同一 operation 确认时，`attempt` 在再次调用系统删除前便把 B 记作终态冲突。基线已有该问题。现有同操作恢复测试的待确认项与已移除项无内部依赖。应对由本操作产生的清边版本单独跟踪，并按该版本重新取得明确确认，保留对外部编辑的版本保护。见 `plugins/tasks/src/engine/task-deletion.ts:192`、`:249`、`:281`、`:322`、`:349`，`packages/vault/src/system-deletion.ts:78`、`:95`，`plugins/tasks/test/service.test.ts:498`。

2. **P2 · 已有会话预检将远端 I/O 加入整个 Vault 的图写队列。** 预览和发生冻结在图锁中逐任务串行查目标，每条现有会话任务都再次读取整个工作区的目标列表。远端一次查询先探测工作区，再逐个核对至多 12 个 worker，单次远端探测可等待 7 秒。一个慢目标因而会让同 Vault 的状态写入、改边、受理和领取一起排队。在首次受理与重试中，同类 I/O 也出现在图锁内。应在图锁之外按工作区汇集目标证据，并在最终短临界区重核任务、规则与证据身份，保留宿主提交前的实际绑定核验。见 `plugins/automations/src/engine/service.ts:323`、`:351`，`plugins/automations/src/engine/task-scan-occurrences.ts:346`、`:359`，`plugins/tasks/src/engine/dispatch.ts:723`、`:783`、`:846`、`:878`，`plugins/homecli/src/engine/remote-task-dispatch.ts:149`、`:178`，`plugins/homecli/src/engine/remote-native-transport.ts:127`。

3. **P2 · 自动化规则预览会直接显示新的机器原因码。** 后端新增 `session-busy`、`session-unavailable`、`session-unsupported`，现有规则详情和编辑器两处均用字典并在未命中时直接显示码值。扫描结果给用户区分跳过原因的覆盖只到后端。应与这三个原因同批补齐可读文案，并保留故障详情供核实。见 `plugins/automations/src/engine/scan.ts:34`，`plugins/automations/src/engine/service.ts:360`，`plugins/automations/src/ui/i18n.ts:76`，`plugins/automations/src/ui/RuleDetails.tsx:105`，`plugins/automations/src/ui/RuleEditor.tsx:526`。

## AW6 AU17 · 基线已有的断言漂移

`plugins/automations/test/task-scan-occurrences.test.ts:1756` 的只读重启分支期望 `INVALID_INPUT`，这条断言由 `4fdef213` 写入，基线 `b355660a` 已包含它。生产行为由基线之前的 `6a5e6ebd` 改动：Engine 向 Dispatcher 传入只读标志，只读启动不创建 durable ledger。该测试调用的 `automations.plans.submit` 是 durable 写入，Dispatcher 在 handler 前即返回 `READ_ONLY_VAULT`。目标 diff 没有改这条测试断言、描述符或 Dispatcher。应同步只读分支的外层错误码及消息，并保留计划状态未变的断言。上方源插件停用路径的内层 `INVALID_INPUT` 属另一个分支。见 `apps/engine/src/boot.ts:691`，`packages/kernel/src/dispatcher.ts:235`，`packages/contracts/src/errors.ts:89`，`plugins/automations/src/engine/plans.ts:129`，`plugins/automations/test/task-scan-occurrences.test.ts:1730`、`:1746`、`:1756`。

## 规范与验证范围

- **T2。** 批量图写入继续在 Vault 图队列内，候选 Git 树使用同一队列并检查重复 ID、缺失前置和环。固定 diff 未更改候选树校验、单边写入成环检查或锁键。删除恢复会在未解决的边清理期冻结受影响项，分类恢复的授权范围仍有上列 P1。见 `plugins/tasks/src/engine/task-dependencies.ts:10`、`:54`、`:89`，`plugins/tasks/src/engine/task-sync-validation.ts:7`、`:26`。
- **T3 与恢复。** 受理继续先匹配同 dispatchId 回执和请求摘要，领取与最终写入复核任务。进程重开后 sending/unknown 只调用 inspect。远端测试覆盖未送达原因完成落盘后重开。若恰在预留落盘到拒绝原因写回之间中断，旧记录仍按未知查询原执行，无法仅凭无回执判成未送达，且没有重发。这个中断窗口的真实恢复证据仍待补。见 `plugins/tasks/src/engine/dispatch.ts:719`、`:1294`、`:1334`，`plugins/homecli/src/engine/remote-task-dispatch.ts:294`、`:352`。
- **只读与权限。** Vault 写入断言、分类复制的 caller 校验、删除恢复的原操作归属与授权检查仍在对应写入边界。缺少批量日志身份按证据不足冻结。见 `plugins/tasks/src/engine/task-batch.ts:144`，`plugins/tasks/src/engine/task-deletion.ts:47`、`:135`，`plugins/tasks/src/engine/index.ts:1098`。
- **交付范围。** 分类删除只复审服务端契约，浏览器 UI 留在后续分支。原报告第 8 项按派发单留给 `wave-tasks`，未计入结论。
- **验证。** `git diff --check b355660a..2e5576cb` 通过。复审读取固定 Git 对象、目录约定、测试及相关历史。测试覆盖均为已读断言，未运行单测、构建、E2E、全仓测试或真实远端适配器。本报告是本轮唯一写入。

## Lead 验收

- 2026-12-02 16:48 Lead 核对：接受全部复审结论（原第 3 项恢复范围 P1 缺口 + 3 项 P2 + `AW6 AU17` 只读断言漂移）。立即派发 `codex-nx-fix3` 在 `main` 上一并闭合修复，不与任何活跃前端 worktree 冲突。
