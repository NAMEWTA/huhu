# Task 01 · Tasks 固定提交独立审查

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端 — `t261`（`codex-review-p1b`）
- 派发单 — `t261/task01.md`
- 回执 — `t261/report01.md`
- 执行结果 — `done`。审查交回 Lead，建议暂缓合入。
- 工作区 — `/home/wta/projects/huhu`。固定范围 `e0602f56af0f4e495153cc5ef80ab4b2b16ec2c3..6a5e6ebd6dbdaa4b20514e59f74dcb3b8849287f`，包含 `30d1eedc`。以下代码行号均以目标提交为准。
- 业务验收记录 — nx [06](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/06-folders-and-batch.md)、[07](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/07-dispatch-admission.md)、[09](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/09-external-entry.md)。

## 规格轴 · 合入前须修复

5 项 P1、3 项 P2。所有发现均为固定提交的静态调用链结论。

1. **P1 · nx07 / T3 · 原记录明确未送达时，重试可以成为绕过可做校验的首次投递。** 任务首次因目标暂不可用而获得 `blocked/target_unavailable`，没有执行绑定。随后重开前置，或把任务的 `startAt` 移到未来，再让目标恢复。工作台允许重试这种记录。重试受理、领取、`sendingIssue` 和宿主最后回调经过的重试分支只要任务仍 open/agent、无正文结构问题即可跳过前置与 `startAt`。重试对比的输入摘要也不含这两项。此时被发送的是该输入的第一份内容。对原记录明确未送达的重试，应沿用首次派发的可做与配置校验，并保留原有回执证据检查。证据见 `plugins/tasks/src/engine/dispatch.ts:849`、`:877`、`:888`、`:895`、`:1355`、`:1388`、`:1418`，`plugins/tasks/src/engine/service.ts:125`。

2. **P1 · nx07 / T3 · 远端工作区改绑后，已准备的首发仍会投向旧工作区。** 远端派发开始时验证 `spaceRevision` 并读取宿主和目录，然后等待远端准备、进程绑定和预留落盘。期间原工作区可保留同一 ID、递增版本并切换目标。提交前的 Tasks 回调只检查该 ID 对应的当前工作区可用，校验成功后仍沿用早先的 `machine`、`worker.root` 与绑定。应在远端提交前复核原工作区版本、宿主和目录，变化时释放预留并保留明确未发送的证据。证据见 `plugins/homecli/src/engine/spaces.ts:233`、`:254`，`plugins/homecli/src/engine/remote-task-dispatch.ts:213`、`:274`、`:287`、`:295`、`:308`，`plugins/tasks/src/engine/index.ts:753`。

3. **P1 · nx06 / S2、S4、S7 · 分类删除可回收用户预览后已编辑的任务版本。** 删除预览返回逐项 `expectedVersion`，提交接口只接受树版本和可选图版本。若另一窗口在预览后编辑正文或追加评论，树和图版本都不会变。提交端重新取当前任务并用新版本构造删除条目，系统回收的版本因此可能超出用户原确认。省略图版本时，提交甚至可纳入预览后新建的任务。应绑定原预览的任务 ID、版本与影响范围，让有改动的条目进入冲突结果并保留原文件及链路。证据见 `packages/contracts/src/task-mutations.ts:27`、`:37`，`plugins/tasks/src/engine/task-deletion.ts:88`、`:96`、`:246`，`plugins/tasks/src/engine/task-dependencies.ts:71`。

4. **P1 · nx06 / S7、T3 · 自定义文件名任务的未完成批量写入可以漏掉恢复冻结。** 任务仓储以 frontmatter 的 `huhu.id` 识别任务，合法自定义文件名没有 ID 后缀。批量日志的冻结范围却只从操作路径调用 `idFromFilename`。若批量完成先写入自定义文件名的前置，另一步尚未完成或回滚进入 `needs_attention`，任务读取可将第一步的新状态视为有效，相关后续也能被判为 ready。应在恢复记录中保存并按稳定任务 ID 投影受影响范围，无法解析身份时应关闭相关准入。证据见 `packages/vault/src/semantic/repository.ts:73`、`:84`，`packages/vault/src/semantic/filename.ts:24`，`packages/vault/src/operations.ts:184`、`:189`、`:257`，`plugins/tasks/src/engine/task-batch.ts:43`，`plugins/tasks/src/engine/task-recovery.ts:79`，`plugins/tasks/src/engine/task-dependencies.ts:73`。

5. **P1 · nx06 / S2、S7 · Web 工作台复制分类时，可给新任务继承仅桌面可选的 `workspace-write`。** 普通任务写入对选择该 profile 要求本机桌面调用。分类复制开放给桌面和 Web，只替换 `target`，把原 `profile` 直接写进新任务。若原工作区仍有通用写入批准，新任务满足扫描条件后可以按此 profile 派发。应复用新任务的执行授权边界，要求对副本的新执行选择重新授权，或保留可重新配置的副本并明确说明欠缺。证据见 `packages/contracts/src/capability.ts:34`，`plugins/tasks/src/engine/index.ts:833`、`:1081`，`plugins/tasks/src/engine/task-batch.ts:189`、`:205`，`plugins/homecli/src/engine/dispatch.ts:397`，`plugins/homecli/src/engine/spaces.ts:424`。

6. **P2 · nx07 / S5 · 已结束的已有会话仍可出现在预览和冻结候选中。** 保持任务和工作区有效并结束它所指向的既有会话。分类器对 `existing` 不做 CLI/会话可用性检查，只有 `resume` 的候选再核验目标。人工/工具受理也只检查工作区、静态配置和可做状态；会话结束要到执行器 `ready` 才识别。用户会看见候选、冻结项或已受理记录，跳过原因出现得过晚。应在规则预览、实际发生冻结和首次受理共用目标资格，并区分已失效与暂时占用。证据见 `plugins/automations/src/engine/scan.ts:126`、`:136`，`plugins/automations/src/engine/service.ts:351`，`plugins/tasks/src/engine/index.ts:753`，`plugins/tasks/src/engine/dispatch.ts:744`，`plugins/tasks/src/engine/agent-dispatch-executor.ts:133`、`:140`。

7. **P2 · nx06 / S2、S7 · 删除前置后，碰到只读后续无法经原删除操作完成清边。** 仓储仍可读取高版本只读任务的关系字段。删除 A 时只预检选中的 A，系统回收成功后才尝试改写引用 A 的只读 B。仓储拒绝改写并抛 `INVALID_INPUT`，清理只捕获另外三类错误，调用直接中断。日志维持 `removed && !cleaned`，恢复会再次尝试同一不可写后续。应在同意系统删除前检查待清理入边的可写性，并为删除后才出现的变化保留可核实的冲突结果。证据见 `packages/vault/src/semantic/repository.ts:78`、`:188`，`plugins/tasks/src/engine/task-dependencies.ts:21`，`plugins/tasks/src/engine/task-deletion.ts:69`、`:214`、`:224`、`:267`、`:321`。

8. **P2 · S3、S4 · 浏览器时钟走快时，`startAt` 到达后仍可能卡在等待。** 浏览器认为快照已过期，立即刷新并记住该任务和时间；Engine 的时钟若尚未到点，会继续返回等待。此后同一时间点被去重，零事件时当天不会再主动刷新。原报告中时钟一致的迟到响应已补上立即刷新。建议根据权威读模型提供的时间基准或带上限的复查继续处理仍受开始时间阻挡的任务。证据见 `plugins/tasks/src/ui/useTaskToday.ts:23`、`:33`、`:38`，`plugins/tasks/test/task-today.test.tsx:58`。

## 项目规范轴

- **规则违反。** 第 5 项与现有本机桌面执行权限边界不一致。当前写入能力要求新选 `workspace-write` 时验证桌面 caller，复制入口可写出同配置的副本。依据为 `plugins/tasks/src/engine/index.ts:833`、`:1081` 和 `plugins/homecli/src/engine/index.ts:334`。该问题已计入规格 P1。
- **旧字段、设计系统。** `reminders` 已在 v3 校验中显式拒绝，仓储仍保留问题文件原字节。色板新增精确到一个文件的守护例外，编辑器复用数据色板默认值。见 `packages/contracts/src/kinds/task.ts:105`、`plugins/tasks/test/service.test.ts:79`、`scripts/check-ui-colors.mjs:14`、`plugins/tasks/src/ui/TaskFolderEditor.tsx:103`。

## 已对照的路径

| 范围 | 固定代码与测试断言 |
| --- | --- |
| T2 与历史同步环 | 本地图写入串行。Git 自动合并、快进和冲突解决都校验候选树，正常的双副本相反边与删除造孤儿会在发布前进入冲突。见 `plugins/tasks/src/engine/task-sync-validation.ts:12`、`plugins/versioning/src/engine/sync.ts:741`、`:796`、`plugins/versioning/src/engine/conflicts/conflicts.ts:235`、`plugins/versioning/test/sync.test.ts:72`。 |
| T3 普通首次派发 | 预览和发生分类共用可做投影，冻结和受理持图队列。受理和首发重新读取任务，`allowEarly` 只覆盖明确记录的 `availableAt`。本机最终输入回调与提交之间无异步等待。发送中或未知重启后先 inspect。同 `dispatchId` 重交读取原回执，不同身份争领受占用检查制约。剩余缺口见第 1、2、4、6 项。见 `plugins/automations/src/engine/task-scan-occurrences.ts:336`、`:383`、`plugins/tasks/src/engine/dispatch.ts:183`、`:719`、`:1290`、`:1427`、`plugins/homecli/src/engine/sessions.ts:1628`、`plugins/automations/test/task-scan-occurrences.test.ts:1112`。 |
| nx06 后端 | 复制分配新树与任务 ID、回到 open、`inputRevision=1`、生成递增副本名、只重映射内部前置。源码未拷评论、运行记录、会话身份、MCP 授权和计划绑定。批量串联全图成环及等待项确认在构造发布前检查。删除仅对已确认 `removed` 清边，拒收、版本冲突和待确认条目保留原边，原回执提供恢复身份。例外见第 3、4、5、7 项。见 `plugins/tasks/src/engine/task-batch.ts:69`、`:115`、`:144`、`:185`、`plugins/tasks/src/engine/task-deletion.ts:187`、`:304`、`plugins/tasks/test/service.test.ts:419`、`:472`、`:532`。 |
| nx09 | CLI/MCP 普通创建由严格入参与受信 caller 推导为 open/human，状态、来源、收件转换身份和回执不能从普通入口自报。显式 `intentKey` 按调用身份、能力、输入绑定持久回执，冷重连重交沿原结果。Inbox 保留 `readConvertedTaskId`，转换继续走原任务标识与 `folderId` 输入。工作台事件使 Tasks 查询失效，恢复连接时重读 Vault 查询，重连回调不提交派发。见 `apps/cli/src/main.ts:253`、`packages/kernel/src/dispatcher.ts:235`、`:383`、`plugins/tasks/src/engine/index.ts:1147`、`plugins/inbox/src/engine/index.ts:130`、`plugins/inbox/src/engine/service.ts:148`、`apps/engine/src/boot.ts:375`、`packages/workbench/src/engine-client/query.ts:185`、`packages/workbench/src/engine-client/react.tsx:77`、`plugins/tasks/test/persistence-http.test.ts:225`。 |
| 上轮其余缺陷 | 分类修改保留自定义文件路径和原双链。截止日期及时间使用严格日历、时区与状态组合校验。时钟一致的迟到快照、`reminders` 及色板原例已补。详见 `packages/vault/src/semantic/repository.ts:157`、`packages/contracts/src/kinds/common.ts:7`、`packages/contracts/src/kinds/task.ts:89`、`plugins/tasks/test/service.test.ts:45`、`:59`、`:79`、`plugins/tasks/src/ui/useTaskToday.ts:23`。 |

上一份独立审查的七项 Tasks 发现中，Git 候选图校验、分类移动保留路径、严格日期和时刻、拒绝退役提醒、数据色板守护五项在原触发条件下已有静态闭合依据。首发准入与迟到时间复核仍有上述剩余路径。

## 非阻塞优化建议

- 无独立建议。

## 待真实运行验证

- **nx07。** 运行 `tests/e2e/workflows/automation-center.spec.ts` 的「任务解锁至自动派发仅受理一次」。在本机及远端真实适配器边界补查重试首发、配置改绑、删除恢复冻结和重启对账。以实际提交次数及原回执为准。
- **nx06。** 运行票据约定的 `tests/e2e/workflows/task-journey.spec.ts` 分类复制与删除恢复场景。核对真实系统回收失败、逐项版本冲突、只读跨边、已删除项跨重启恢复，以及自定义文件名的半批读模型。
- **nx09。** 运行 `tests/e2e/workflows/external-task-web.spec.ts` 的「CLI 与 MCP 创建的待办即时进入 Tasks」。实查 Inbox 自定义分类重交、打开着的页面接收任务及改边、断线后保持草稿、选中项外部删除反馈和开始时间跨时钟。

## 证据范围与接续

`git diff --check e0602f56..6a5e6ebd` 通过。审查只读取固定 Git 对象及派发约定，没有运行单测、E2E、真实适配器、构建、类型检查、lint 或形式化验证。没有任务执行阻碍。Lead 可按上述发现安排复核与修复。

## Lead 验收

- **Lead 处理决定（2026-12-02 16:01）**：全部接受（5 P1 + 3 P2）。
  - 第 1–7 项（纯后端/契约，与进行中的前端 `nx04` 零文件冲突）立即派发 Codex `gpt-6.2-sol · xhigh` 修复并补回归单测；
  - 第 8 项（`plugins/tasks/src/ui/useTaskToday.ts` 浏览器时钟偏快复查）因 `t260` 正在改 `plugins/tasks/src/ui/*`，排入 `t260` 下一轮一并修复，避免冲突；
  - `t261`（Context 43%）暂留待命，供随后独立审查 `mo08`/`mo09`/`mo10` 与 `nx04`–`08`。
