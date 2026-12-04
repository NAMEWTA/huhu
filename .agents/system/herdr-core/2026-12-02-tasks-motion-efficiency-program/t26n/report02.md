# Task 02 · Tasks 组织操作与月历提醒固定提交复审

- 状态 `done`。建议修复剩余缺口后再合入本批。
- 固定范围 `afd5118b2d826fc74f64822aa300e9f2f274d72c..026738115d57b844ea1f514a440bc8b8b9e1e6ff`。基线为目标祖先，范围内一个修复提交、28 个文件。代码行号均取自 `02673811`。
- 依据为派发单、nx06/nx08、Tasks S1/S2/S4/S6/S7、批次 B7 的 T2/T3 和工作台动效规格。由固定 Git 对象重算九个原型文件，SHA-256 为 `022fdffd2baf0d07a1817063aa99077914c6a9d1db04e93ef019894ea4886c02`，与 v2 确认记录一致。[派发单](task02.md) · [前置审查](../t26f/report01.md) · [实施回执](../t26j/report02.md)

## 结论

10 项中 **6 项已闭环、4 项仍存缺口**。发现 **3 项 P1、4 项 P2**，未发现 P0。首要问题是原子排序的旧列表快照也进入了最终派发准入及任务 MCP 授权核对，事务期间可能放行已失效的输入或授权。所有判断为静态代码复审。

## 规格轴 · P1

1. **重排和批量移动的列表快照可让已失效的派发资格与已撤销的 MCP 授权继续生效（清单 #5）。** `publishOrder` 在整个 Vault 范围缓存完整旧 `DependencySnapshot`，事务期间所有 `TasksService.read` 都从该快照读取。自动扫描、接受派发和进入 sending 使用图队列。实际发送第一份输入之前，本机与远端 HomeCLI 另走同步 `finalAdmission`，它通过 `sendingIssue` 读取同一份旧任务。已进入 sending 的任务若在上游文件外部变化后才触发该最后检查，例如前置在另一编辑器中被重开，而此时排序还占用快照，检查仍可能通过并发送。这突破 T3 的最终准入。独立的权限路径也有同一问题。桌面修改或清空另一个任务的 MCP 授权只取该任务的写队列，Vault 操作只保留排序涉及的文件，授权变更可在排序期间落盘。凭据的 `current()` 仍经缓存的旧 DTO 比较 revision，已撤销的旧凭据可继续通过当前授权检查，直至排序退出。应让列表展示持有自己的发布快照，让准入与授权核对使用当前事实或在无法判定时拒绝。见 `plugins/tasks/src/engine/task-batch.ts:63–104`、`:167–217`、`plugins/tasks/src/engine/task-dependencies.ts:63–99`、`plugins/tasks/src/engine/service.ts:319–323`、`:493–504`、`plugins/tasks/src/engine/dispatch.ts:219–230`、`:1285–1291`、`:1455–1533`、`plugins/homecli/src/engine/dispatch.ts:390–407`、`plugins/homecli/src/engine/remote-task-dispatch.ts:294–317`、`packages/vault/src/write.ts:117–134`、`apps/engine/src/boot.ts:429–443`、`packages/kernel/src/server/task-mcp.ts:41–69`。
2. **批量提前完成仍可采纳用户未看到的新等待原因（清单 #2）。** 打开批量完成确认，任务 A 因未来 `startAt` 等待，前置 B 已完成。另一窗口重开 B，A 增加了「等待 B」的原因，A 的文件版本不变。现有确认只绑定 A 的 ID，Engine 发现 A 在已确认集合中便完成整组，用户未收到新增原因。若新增等待发生在一个原本可做的任务上，现实现会按要求整组拒绝并返回新清单。应同时校验已披露的等待条件或其稳定身份。见 `plugins/tasks/src/ui/TaskOrganization.tsx:112–114`、`:214–229`、`:353–359`、`plugins/tasks/src/engine/task-batch.ts:109–135`、`plugins/tasks/src/engine/task-dependencies.ts:81–94`、`plugins/tasks/src/shared/task-board.ts:18–33`、`plugins/tasks/test/service.test.ts:487–511`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:16`。
3. **从任务详情返回或切换任务会清掉待核对提醒，重试可建第二个计划（清单 #3）。** 已写入启用提醒但响应丢失时，关掉提醒弹窗会保留意图。随后正常关闭详情，或查看另一项再回来，`TaskDetail` 及其中的 `TaskReminderPlans` 会卸载或换 key。重开详情的 `createTaskReminderWrite` 从 `pending=null` 开始，入口显示「添加提醒」。用户按相同任务和时刻重新提交会拿到新意图，Engine 按新 ID 创建第二个启用计划。列表中出现第一条也不会接续原待核对状态。应让原意图由生命周期覆盖详情切换的 Vault／任务所有者保存。见 `plugins/tasks/src/ui/TasksModule.tsx:290–295`、`:667–695`、`plugins/tasks/src/ui/TaskDetail.tsx:337–340`、`plugins/tasks/src/ui/TaskReminderPlans.tsx:22–26`、`:84–105`、`packages/contracts/src/task-reminder-write.ts:17–18`、`:32–47`、`plugins/automations/src/engine/task-reminder-plans.ts:116–139`。现有三条关窗用例都保留同一个详情实例，见 `plugins/tasks/test/task-reminder-plans.test.tsx:214–246`。

## 规格轴 · P2

4. **未来时刻只在浏览器验证，启用计划仍能在 Engine 接收时已经到期（清单 #6）。** 在浏览器时钟偏慢，或请求等待跨过预约时刻时，UI 的两次 `Date.now()` 比较都能通过。Engine 进入配置锁后仍接受该时刻并立即 tick，扫描可以立刻递送。应在权威时钟下拒绝新建已到期的启用计划，同时让匹配的原意图可以读回已存在计划。见 `plugins/tasks/src/ui/TaskReminderPlans.tsx:32–43`、`packages/contracts/src/task-reminder-write.ts:8`、`:32–47`、`plugins/automations/src/engine/task-reminder-plans.ts:116–143`、`:186–196`、`plugins/tasks/test/task-reminder-plans.test.tsx:248–264`。
5. **到期且确实未写入的未知提醒无法在当前详情结束核对（清单 #3）。** 第一次请求在 Engine 接受前中止且客户端无法判定结果。经过预约时刻后，共享逻辑只读原 planId。服务端没有计划时返回 null，客户端每次认领失败都保留 `pending`。详情只提供「核对原提醒」，日期输入禁用，关闭再开仍处在同一循环。应在获得可确认的未写入结果后释放原意图，或提供明确结束核对的路径。见 `packages/contracts/src/task-reminder-write.ts:39–59`、`plugins/automations/src/engine/plans.ts:89–97`、`plugins/automations/src/engine/task-reminder-plans.ts:111–114`、`plugins/tasks/src/ui/TaskReminderPlans.tsx:84–94`、`:105–134`。现有用例在第一次 null 后模拟读到迟到的计划，见 `plugins/tasks/test/task-reminder-plans.test.tsx:266–283`。
6. **排序回滚遇到待恢复文件时，正常列表仍会采用部分写入的顺序（清单 #5）。** 若需要改写多行，外部编辑已发布的某一任务并保留其新 order，后置校验会发现版本差异。Vault 为保全外部修改，可回滚其他步骤并把该条留作 `needs_attention`。此时 `publishOrder` 仍在 finally 释放旧投影，排序 UI 的 finally 随即读回，`TasksService.list` 返回带恢复标记的混合顺序。图队列与恢复保护继续阻止受影响任务首次派发，列表的原子可见性仍有缺口。应让待恢复组在正常列表中显式停止使用部分排序结果。见 `plugins/tasks/src/engine/task-batch.ts:63–92`、`:142–164`、`plugins/tasks/src/engine/task-dependencies.ts:63–94`、`packages/vault/src/operations.ts:255–265`、`:442–469`、`plugins/tasks/src/engine/task-recovery.ts:73–91`、`plugins/tasks/src/engine/service.ts:297–316`、`plugins/tasks/src/ui/useTaskOrdering.ts:13–29`。
7. **超过 1000 个未完成任务的合法分类无法手工排序（清单 #5）。** 新接口复用普通批量选择数组的 1000 项上限，同时又要求提交整个分类的未完成读集。UI 对此分类仍显示可操作的手工排序，发出的完整列表必被 schema 拒绝，缩减列表也会被成员校验拒绝。原夹内排序无此上限。应使完整读集表示覆盖允许的分类大小，或为确有必要的上限提供对应交互与规格。见 `packages/contracts/src/task-mutations.ts:11–13`、`:46`、`plugins/tasks/src/engine/task-batch.ts:189–202`、`plugins/tasks/src/ui/TasksModule.tsx:532–534`、`:562–568`、`plugins/tasks/src/ui/useTaskOrdering.ts:48–54`。

## 逐项复核

| 清单项 | 结论与固定行号证据 |
| --- | --- |
| 1 · 冻结首次分类删除预览 | **已闭环。** 初次打开从显式预览或缓存初始化，无缓存时首份可呈现响应即进入本地快照。显示的计数与提交的树、图、逐项版本都来自同一份快照。冲突后通过重新预览主动替换。Engine 验证树版本、图版本及任务集合，逐项按原版本处理。见 `plugins/tasks/src/ui/TaskOrganization.tsx:141–145`、`:169–179`、`:194–205`、`:247–267`、`:340–348`、`plugins/tasks/src/engine/task-deletion.ts:76–86`、`plugins/tasks/test/tasks-module.test.tsx:970–1021`。 |
| 2 · 按任务确认提前完成 | **仍存缺口。** 严格 schema 已用 `confirmedEarlyTaskIds` 替代旧布尔值。新增等待任务 ID 在准备任何写步骤前整组拒绝，最新原因在弹窗呈现并返焦取消。具体 `startAt` 经工作台全局时区格式化。已确认 ID 的等待原因变化仍未触发重新确认，见 P1 第 2 项。证据见 `packages/contracts/src/task-mutations.ts:37–45`、`plugins/tasks/src/engine/task-batch.ts:109–129`、`plugins/tasks/src/ui/TaskOrganization.tsx:214–240`、`:353–359`、`plugins/tasks/src/ui/format.ts:24–35`、`plugins/tasks/test/tasks-module.test.tsx:1023–1055`。 |
| 3 · 提醒共用未知写入恢复 | **仍存缺口。** 详情与中心使用同一共享流程，统一识别未知写入。取消、Esc 和关闭按钮在同一详情内会恢复原输入并重用同一意图键。详情离开后的原意图归属和到期未写入的退出路径仍有缺口，见 P1 第 3 项、P2 第 5 项。证据见 `packages/contracts/src/task-reminder-write.ts:3–8`、`:17–60`、`plugins/tasks/src/ui/TaskReminderPlans.tsx:22–47`、`:84–105`、`plugins/automations/src/ui/TaskReminderEditor.tsx:13–24`、`plugins/tasks/test/task-reminder-plans.test.tsx:214–246`、`:266–285`。 |
| 4 · 删除恢复的分类冲突 | **已闭环。** 树版本冲突和新增任务都使分类保留，理由写入删除记录。读回时只在分类仍存在时返回理由，恢复条保留入口。回执提供重新预览，下一份确认采用重新获取的快照。见 `plugins/tasks/src/engine/task-deletion.ts:155–176`、`:388–425`、`plugins/tasks/src/ui/TaskOrganization.tsx:34–52`、`:247–266`、`:297–306`、`:362–369`、`plugins/tasks/test/service.test.ts:513–537`、`plugins/tasks/test/tasks-module.test.tsx:1057`。 |
| 5 · 原子重排、T2/T3 与权限 | **仍存缺口。** 已注册写、高风险、默认未暴露、持久幂等能力，并在入口传提交权限栅栏。顺序写使用图队列、分类队列、Vault 日志和前后读集验证。成功路径在事务结束后才发布，回滚成功时保留冲突语义。T2 的并发反向加边仍使用同一图队列及循环检查，重排仅改顺序和时间戳。T3 的扫描、接受与进入 sending 共用图队列，实际发送前的独立检查却会读旧快照。权限检查、待恢复可见性与分类大小缺口见 P1 第 1 项、P2 第 6–7 项。证据见 `plugins/tasks/src/engine/index.ts:97–100`、`:264–270`、`:1094–1111`、`plugins/tasks/src/engine/service.ts:337–355`、`plugins/tasks/src/engine/task-batch.ts:45–104`、`:142–218`、`plugins/tasks/test/service.test.ts:539–591`。 |
| 6 · 新建启用提醒须在未来 | **仍存缺口。** 浏览器表单拒绝过去、等于当前时刻及打开后跨过时刻的新建操作，过期未知意图只读原计划。Engine 接收及落盘路径缺少权威时钟判断，见 P2 第 4 项。证据见 `plugins/tasks/src/ui/TaskReminderPlans.tsx:32–43`、`:110–119`、`plugins/automations/src/engine/task-reminder-plans.ts:116–143`。 |
| 7 · 复制回执及移动落点 | **已闭环。** Engine 返回新名称和 ID，复制确认离场后打开副本，回执显示新名并带结构化 ID。跨夹新移入项按提交顺序在目标全量任务的最大 order 后追加，最大值包含已完成项。见 `plugins/tasks/src/engine/task-batch.ts:167–184`、`:321–324`、`plugins/tasks/src/ui/TasksModule.tsx:450–475`、`plugins/tasks/src/ui/TaskOrganization.tsx:335–338`、`plugins/tasks/test/service.test.ts:593`、`tests/e2e/workflows/task-journey.spec.ts:1877–1888`、`:1927–1935`。 |
| 8 · 组织操作及详情提醒的受控离场 | **已闭环。** 分类菜单、分类编辑、组织确认、复制回执及详情新增提醒均传入 `open` 和 `onClosed`。后续确认或回执从离场回调打开。共享 Dialog 在正常动效下先保持原生层、禁用退出中内容，再按 144ms token 关闭并返焦。见 `plugins/tasks/src/ui/TasksModule.tsx:450–464`、`:758–805`、`plugins/tasks/src/ui/TaskOrganization.tsx:269–283`、`plugins/tasks/src/ui/TaskReminderPlans.tsx:97–105`、`packages/ui/src/components/Dialog.tsx:98–123`、`packages/ui/src/components/motion.tsx:15–20`。 |
| 9 · 月历完成标记 | **已闭环。** 月格和日期行均明确标记 due/completed。截止和完成分别使用 `--warning-text` 和 `--success-text`，完成单独出现时也匹配成功色。保留可访问日期名称、图标和同日双标。见 `plugins/tasks/src/ui/TaskCalendar.tsx:41–59`、`:70–84`、`plugins/tasks/src/ui/tasks.css:264–275`、`plugins/tasks/test/tasks-module.test.tsx:724`。 |
| 10 · 两条 E2E 与中文文案 | **已闭环（脚本与文案）。** 月历用例固定渲染时钟与完成夹具，暂停断言匹配计划详情实际渲染的排期段落、「未安排」、「启用」及同一 planId/revision。分类用例限定活跃页路径并使用结构化副本 ID，核对移动后的绝对顺序。前置预检失败码新增中文文案，与 Engine reason 一致。见 `tests/e2e/workflows/automation-center.spec.ts:938–968`、`:1003–1024`、`plugins/automations/src/ui/PlanDirectory.tsx:734–746`、`:771–775`、`tests/e2e/workflows/task-journey.spec.ts:1865–1888`、`:1927–1953`、`plugins/automations/src/engine/service.ts:424`、`plugins/automations/src/ui/i18n.ts:81`。 |

## 项目规范轴

- 组织对话框、系统删除恢复、日期输入、主题色与排序继续调用现有共享实现。提醒新增复用了未知结果判定和同一提交函数。规范问题集中在待核对意图归属及事务快照进入权限校验，分别见 P1 第 3 项和第 1 项。
- 新能力在清单、定义和绑定处均已登记。复核了 Vault 只读、实际被改写任务的只读/恢复保护、逐步骤权限栅栏以及桌面专用分类复制的调用边界。批量状态旧布尔字段已从这条批量写入口移除。
- `git diff --check afd5118b..02673811` 通过。新增月历样式位于既有模块层并使用主题变量。

## 验证及未运行项

- 已读取固定差异、调用方、用例断言并重算原型文件指纹。实施回执记录了 347 项定向测试通过及两条 E2E 的语法检查。该记录来自实施方。
- 本轮未运行单测、E2E、真实 Electron 或 Web、构建、打包、类型检查、lint 和截图。未派发子 Agent。
- 复验重点为阻塞排序期间的本机及远端最终发送检查、授权撤销、回滚待恢复、同一等待任务原因变化、提醒关详情后重开，以及请求到 Engine 时已过期和确认未写入的恢复路径。两条指定 Playwright 场景仍待在固定候选上运行。
- 指定回执是本轮唯一落盘产物。

## Lead 验收

- 2026-12-02 18:46 Lead 核对：接受全部 3 P1 + 4 P2（特别是 `publishOrder` 快照不得进入 `finalAdmission`/`task-mcp` 权威核对的 T3/安全问题）。回收 `t26n`，待 `t26p` 完成当前 8 项提交后立即派发 `t26p/task02.md` 清零这 7 项，随后即合并 `feat/wave-tasks` 进 `main` 进入 Stage 1 全量 Linux 验证。
