# A12 任务操作与回执 · t1hn

**四条时序均可达，优先堵住 S1 的旧状态外发。** 相对 A12 前的 `a4a190e3e`，S1 的连续旧读窗口随监听复用引入，`8d9b01120` 修了普通派遣，漏了原生回答。S5 的布尔确认、S6 只枚举可见实体、S7 清边与分类分段落盘均已存在。`b393e917b` 新增的定稿检查使 S7 可以由晚到冲突触发，此前会漏检该冲突。

Windows，主检出 `main` 领先 1，已有编排改动。核过 t1hn、topic、manifest、根 AGENTS、A12、K09/K12、[三审](../t1hd/report01.md)、[实施](../t1gw/report04.md)、[四审](../t1hp/report01.md)。按 dev-debug 诊断，已执行 zh-modern-web-guidance 的 search 和 retrieve。源码取 `git -C D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1 show b393e917b6042b9c7dab9ca34b4ded5ef2734da5:<文件>`，与其第九代祖先对照归因。下文引 `plugins/tasks/src/engine`，U 为同插件 ui，P 为 test，V 为 `packages/vault/src`。

## S1　原生回答在等槽期间失去执行资格

`index.ts:1169–1177` → `dispatch.ts:421–433,1648–1677` → `native-replies.ts:184,259–295,304–332`。原运行有效，问题仍 awaiting，首轮评论已写入但没有取到执行槽。预热含评论的开放任务，外部完成后在监听投递前再取槽。`apps/engine/src/boot-vault.ts:64–69,100–116` 启用监听缓存，V `semantic/repository.ts:123–158` 在无事务、无失效时可连续返回旧值。两次 pendingStatus 都读普通模型，`service.ts:697–701` 命中评论 ID 直接返回，条件写核盘没有执行。`receipt-inbox.ts:373–395` 看原运行终态，`dispatch.ts:748–754` 看停止与重试，任务文件完成不会自动关闭原问题。

`agent-dispatch-executor.ts:413–421` 经 HomeCLI `dispatch-capabilities.ts:126–159` 分本地 `sessions.ts:1590–1618` 与远端 `remote-task-dispatch.ts:569–601`。原会话检查通过仍可提交，不能套用只接受派遣 sending 的 `dispatch.ts:2117–2138`。这证明可能发出，未证明提供方已接收。

- 新受理和两次 pending 判断用 `service.ts:369–373 readCurrent`。保留原 actor、绑定、问题版本、停止和槽检查。首发者在落盘 sending 的 await 后、调用 answer 前再核对，确定已完成或失效时按原条目指纹转 expired，读错不放行。重启读到 sending 或 unknown 只走 inspectAnswer。`tasks.reply`、`tasks.reply.read` 和 `U/TaskDispatchPanel.tsx:886–896` 无需变更。该修复截至调用执行器。若覆盖 HomeCLI 等待期间的外改，参照 Tasks `index.ts:1297` 提供内部同步校验，核对原 execution、replyId、sending 条目及实时任务。由 HomeCLI `index.ts:326–357` 注入本地 `dispatch.ts:381` 输入权回调和远端 submit 前，仅发送时调用，缺服务拒发。不得放宽新派遣准入或阻断 inspect。
- 合成复用 P `persistence-http.test.ts:2904–3005,4785–4882`，取槽先否后是，保持热读，不手动失效。分别在受理前、等槽中、sending 写成后完成任务。首例零受理，后两例同 replyId 过期、评论仅一条、answer 零次。另测丢回执只查原回答。

## S5　单项确认丢失披露内容

B 依赖 A、C，A 开放，C 已完成。弹窗仅列 A，点击后、请求到达前合法重开 C。B 的版本不变，`task-dependencies.ts:81–87` 图版本也不含状态。`service.ts:625–651` 把首次实读的 A、C 都当作用户同意。即使每次核盘也会写入完成评论。P `service.test.ts:2389–2410` 只在首次读取之后新增等待项。批量 `task-batch.ts:164–185` 已比较完整集合。

- 唯一须换的公开输入为 `tasks.setStatus`。`index.ts:717–729,1619–1621` 的严格描述符、说明、绑定及 `service.setStatus` 第四参同步把 `confirmEarlyCompletion` 改为可选的非空原因数组，复用 `packages/contracts/src/task-mutations.ts:50` 的 `TaskEarlyCompletionDisclosure.shape.reasons`，目标用原 id 和 expectedVersion。拒绝旧布尔值。首次及每次授权后按原始等待原因集合双向比对，忽略顺序，变动返回 `early_completion_required` 及最新披露，明确再确认。保留状态相同时不写、重开、只读和条件写，不混入 dependencyProblems。
- `U/EarlyTaskCompletionDialog.tsx:37` 仅展示时去 ID。`useTaskStatusChanges.ts:150–205,219–275` 复制并保留弹窗对应的原始原因（含 ID），贯穿 `TasksModule.tsx:279,828,1470,1508` 详情、列表、`HomeWidget.tsx:86–106`、五秒撤销及离场提交。CLI `apps/cli/src/main.ts:382–403` 把同一选项改为 `--confirm-early-completion <json>`，显式传原因数组，不能自行读出新增原因代签。同步 `skills/huhu-guide/references/cli.md:23`、`apps/cli/test/cli.test.ts:609,644`、P 的 service（776、852、2372、2399、2410）、persistence-http（477）、task-status-changes（158、174、410）。批量、能力名和开放范围不变。
- 测请求到达前重开、同名不同 ID、改名、反序及取消。旧确认零写、B 原字节不变、零成功事件。新确认一次评论，原持久意图重放只取回执。

## S6　移除集合匹配仍可漏掉已知后续

更小反例只需普通任务 C→B。批删 C 一项，在 removed 落盘后给 B 增加同 ID 副本。`task-deletion.ts`（下称 D）98–113 已记 B。V `semantic/repository.ts:160–176` 将两份 B 都列入 ID_CONFLICT，D:494–525 只枚举 entities。无模板时步骤为零，D:560–565 仍核销 C，连丢回执都不需要。模板版只提交退休标记，重进 D:485–496 只比 cleaningIds，已有证明就跳过补丁。`shared/dependency-index.ts:22–29` 的 edges 隐去缺失前置，原文件仍含 C。

- D:start 与 `task-recovery.ts:15–38` 的内部记录按移除项保存已知后续 ID、路径。relatedIds 混有上游及被删项，保留作冻结范围。D:394–435 回收前、清边计划含零步、提交、逐步发布、定稿及消费证明时，按本次实际移除范围核对后续唯一性、诊断、路径和对应步骤版本。已有可靠移除证明的后续单独排除。歧义时保留未清和冻结，不选副本，不阻塞无关冲突。
- 消费证明还要核对后续原始 prerequisiteIds。若仍有残边，先持久记录已提交步骤与待补范围，再释放旧证明，按原操作重新核盘，只对路径和身份可核实的唯一可写原件按现版本 `preparePatch`，保留无关改动。禁止覆盖未释放证明或重做回收。D:270 在捕获块外，证明不全也要能从原记录继续，不能每次只抛错。
- P `service.test.ts:2109–2193` 加 B 双副本，并补上述零步例。冲突中不报 complete、不改副本。原版扣住只含退休标记的提交回执，检查恢复不能漏 B。修后消除冲突，再模拟真实补丁提交丢回执，按原号恢复。只清 C 时仍含 A，核实 A 后两边皆空，模板按范围退休，混合例回收共两次。

## S7　树已回滚，记录仍停在清边完成

D:560–563 先保存全部 removed 且 cleaned。D:591–619 定稿发现原任务双副本，uncertain 尚在内存。V `operations.ts:535–558,811–846` 回滚树成功后，令 D:306–307 首次保存 uncertain 在落盘前失败。重开时 D:221–249 算出 partial，`task-recovery.ts:83–112` 不冻结 B。`U/TasksModule.tsx:468–475,1417` 能取回，`TaskOrganization.tsx:46–61,294–298` 过滤且无提交入口。后端原号仍可 resume。正常保存 uncertain 或分类仍在且有 folderConflictReason 时有入口，不能笼统拦截所有 partial。

- 最小改动是 D:result 与 TaskRecovery.frozen 共用持久字段判断。分类操作全部 removed 且 cleaned、foldersRemoved 为空、无明确分类冲突时仍属待核实，投影 `needs_attention` 并冻结关联项。已有分类提交证明则只补记，回滚后按原号重查，仍有副本转 uncertain，凭据不足不推定完成。保留明确分类冲突的重新预览。无需新增公开状态或单改 UI 过滤器。
- P `service.test.ts:2195–2278` 注入上述第二次故障，另测回滚自身失败。重建服务后接 P `tasks-module.test.tsx:1266–1278,2800–2832`，验证“继续恢复”到“继续原删除”，首次只传原 operationId。副本仍在拒绝核实，移走并明确核实后才完成。树回滚字节一致，已清边不还原，成功前无分类删除事件，回收一次。

**共同写边界**　D 由 `tasks.delete` 经 `service.ts:730`、`tasks.batch.delete`、`tasks.folders.delete` 和 `tasks.deletions.resume` 共用。保留 `index.ts:1436–1469,1612–1616` 的原主体、原能力复核和永久确认。`tasks.deletions.list` 查业务记录，`TaskDeletionResult`、`TaskDeletionResumeInput` 无需改动。删除 operationId 与 Kernel 持久意图分开。`TaskOrganization.tsx:309–355` 已传 intentKey，单项状态 hook 目前只传 write，不能假定已有持久键。需对账时发令前留键，以原键 `readOperation` 核对，未知不换键再写（`dispatcher.ts:278–312,371–415,793–812`）。

**未验**　仅静态推演。未运行单测、E2E、服务、真实原生或远端发送、系统回收、故障注入和崩溃重启。仅新增本报告，未改用户资料、产品、Git 或协调清单。
