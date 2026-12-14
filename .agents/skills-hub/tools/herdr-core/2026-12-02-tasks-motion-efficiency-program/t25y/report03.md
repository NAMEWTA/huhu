# Task 03 · Tasks nx01–03 与 mo06 独立只读审查

**建议暂缓合入。** 固定候选有 2 项 P1、5 项 P2，以及 2 项项目规则不符合。两组差异的空白检查均通过。

- Tasks 在 `wave-tasks` 核对 `af60d6a82b6bfc1436d5b744474dbd3f56193dcc..e0602f56af0f4e495153cc5ef80ab4b2b16ec2c3`，包含 nx01 `a8d27ead`、nx02 `fa856d60`、nx03 `e0602f56`。
- 导览在 `wave-motion` 核对 `48e3c8452f7237d9c5482eaa2c878433f4aa7056..ca1a1e93247045d600657d178d244592f3631c16`，包含 mo06。以下定位均为指定目标提交中的 `file:line`。两个工作树的实时改动均未用于定结论。

## 规格轴 · 合入前须修复

1. **P1 · nx03 / T2 · 正常跨设备同步可合出环。** 从同一共享 Vault 的同一提交开两份工作副本。离线在甲加 A→B，在乙加 B→A，各自只有一条边，因此两边本地校验都成功。边分别写进 B、A 的任务文件，Git 会无文本冲突地合并。同步纳入普通任务文件，合并时校验知识策略及保险箱整代，缺少任务图校验。合入后，拓扑推导把两个点降为 `broken`，这能关闭扫描准入，但已发布的持久图已经成环。同一 Engine 的互连队列有效，保护范围没有延伸到同步写入。应在同步候选发布前校验最终图，在环或孤儿边出现时保留双方证据并给出冲突。证据见 `plugins/tasks/src/engine/task-dependencies.ts:9`、`plugins/tasks/src/engine/service.ts:326`、`plugins/versioning/src/engine/sync.ts:101`、`plugins/versioning/src/engine/sync.ts:710`、`plugins/versioning/src/engine/sync.ts:737`、`plugins/tasks/src/shared/task-board.ts:19`、`.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md:29`。
2. **P1 · nx03→nx07 / S5 · 前置已重开，排队后续仍可首次发送。** 让已完成的 A 是 B 的唯一前置，B 的自动派发已领到 `claimed`。在 B 的 `beginSending` 刚读完可做状态、异步暂存 `sending` 文件期间重开 A。B 只锁自身任务，A 可以先提交。派发记录的提交回调和随后第一次调用执行器只复核自动化计划是否仍有效，该检查并不读取前置。B 仍可按已失效资格发送。当前扫描已使用统一派生状态，这个问题在最后的首发交接，由 nx07 承接真实投递验证。证据见 `plugins/tasks/src/engine/dispatch.ts:1263`、`plugins/tasks/src/engine/dispatch.ts:1352`、`plugins/tasks/src/engine/dispatch.ts:1371`、`plugins/tasks/src/engine/dispatch-store.ts:398`、`packages/vault/src/write.ts:199`、`plugins/tasks/src/engine/service.ts:495`、`plugins/automations/src/engine/task-scan-occurrences.ts:252`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:63`。
3. **P2 · nx02 / S2 · 只移动分类也可能重命名用户的任务物理文件。** 保持一项 v3 任务的 `huhu.id` 和标题不变，在 Vault 中给该文件换一个有效的 Markdown 文件名。仓储扫描按 frontmatter ID 认出任务。通过任务编辑或 `tasks.update` 只修改 `folderId`，仓储仍按标题重算标准文件名，并在算出的路径不同于原路径时执行写新路径、删除旧路径。原文件名上的双链可随之失效。分类树和正常文件名的测试不能覆盖此分支。证据见 `plugins/tasks/src/engine/service.ts:451`、`plugins/tasks/src/engine/service.ts:472`、`packages/vault/src/semantic/repository.ts:73`、`packages/vault/src/semantic/repository.ts:153`、`packages/vault/src/semantic/repository.ts:172`、`packages/vault/src/semantic/repository.ts:186`。
4. **P2 · nx01、nx03 / S7 · 非法完成时间与截止日期进入正常查询。** 将 v3 文件设为 `status: completed`、`completedAt: "2026-99-99T12:00"`。公共 `IsoTime` 只查前缀，Tasks DTO 只查非空，状态一致性只查是否为 null，组合会作为正常完成任务进入查询，排序的 `Date.parse` 结果为 NaN。外部创建或更新还可以写入 `due: "2026-99-99"`，截止分组直接按字符串比较，将非法日期分进「以后」。应校验真实日期及有效完成时刻，并让已有异常文件进入文件问题。证据见 `packages/contracts/src/kinds/common.ts:8`、`packages/contracts/src/kinds/task.ts:73`、`packages/contracts/src/kinds/task.ts:88`、`packages/contracts/src/dto/task.ts:47`、`packages/contracts/src/dto/task.ts:85`、`plugins/tasks/src/engine/service.ts:303`、`plugins/tasks/src/shared/task-board.ts:84`。
5. **P2 · nx03 / S3 · 跨过 startAt 的迟到快照可能一直显示等待。** 在 B 的 `startAt` 前由 Engine 生成一份等待态 `tasks.list`，让响应在 `startAt` 后到达首次打开的 Tasks 页面。UI 使用回执的权威 readiness 值，定时器却只挑浏览器当前时刻之后的 startAt。该条过期快照不会安排复核。日历日期不变时，即使分钟 tick 触发重绘也不会刷新。任务要等其他事件、窗口重聚焦或日期变更才可能出现在「接下来」。证据见 `plugins/tasks/src/ui/useTaskToday.ts:15`、`plugins/tasks/src/ui/useTaskToday.ts:23`、`plugins/tasks/src/ui/TasksModule.tsx:45`、`plugins/tasks/src/ui/TasksModule.tsx:85`、`plugins/tasks/src/shared/task-board.ts:29`。
6. **P2 · mo06 / 10 · 按钮启动滚动后，圆点跟踪目标命令，用户反向拖动也不更新。** 第一页点第三个圆点，再在滚动未落位时手势截断并回拖。请求设置了 `pending` 并直接点亮第三个圆点，`onScroll` 在 pending 非空时完全忽略真实位置，直到 scrollend 才修正。更直接的跨会话复现是滚动发起后立刻跳过，再打开同一入口。外层导览组件仍挂载，重开只重置 state，没有清理 pending 或前一次无 scrollend 的定时器。第一次拖动可继续忽略圆点变化，或收到上一轮定时器的提前播报。待达目标、实际候选页和落位页需要独立，关闭须取消上一轮状态和回调。现有单测明示命令滚动期间忽略真实位置。证据见 `packages/workbench/src/launch/WorkbenchTourDialog.tsx:42`、`packages/workbench/src/launch/WorkbenchTourDialog.tsx:55`、`packages/workbench/src/launch/WorkbenchTourDialog.tsx:80`、`packages/workbench/src/launch/WorkbenchTourDialog.tsx:110`、`packages/workbench/src/launch/LaunchPage.tsx:170`、`apps/desktop/src/renderer/workbench.tsx:341`、`packages/workbench/test/workbench-tour-dialog.test.tsx:136`。
7. **P2 · mo06 / 10 · 滚动开始后打开减少动效，当前滚动仍继续。** 正常动效下点最后一个圆点，在原生平滑滚动过程中启用系统减少动效。导览只在下一次 `seek` 读取偏好，未在偏好变化时中断已发出的 smooth scroll、瞬切目标并更新语义页。现有减少动效单测从一开始就置为 reduced，未覆盖播放中变化。证据见 `packages/workbench/src/launch/WorkbenchTourDialog.tsx:35`、`packages/workbench/src/launch/WorkbenchTourDialog.tsx:80`、`packages/workbench/test/workbench-tour-dialog.test.tsx:260`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md:64`。

## 规范轴 · 规则违反

1. **nx01 · v3 文件仍接受并保留已退役的 `reminders`。** 将旧 `reminders` 属性放在其他字段有效的 v3 文件中。活动提醒只读取 Automations 计划，旧导入代码已删除。但 v3 使用 looseObject，只明确拒绝 `project`，不会把旧提醒属性归入文件问题。后续普通前置、编辑或状态改写保留未触及的属性。应在现行任务格式中拒绝退役字段并保留用户原字节。证据见 `AGENTS.md:3`、`packages/contracts/src/kinds/task.ts:82`、`packages/contracts/src/kinds/task.ts:105`、`packages/vault/src/semantic/repository.ts:167`、`plugins/automations/src/engine/task-reminder-plans.ts:186`。
2. **nx02 · 分类色常量触发界面颜色守护。** `folder-look.ts` 的 14 个十六进制预设和编辑器的 `#2071f3` 默认值均命中颜色检查器，目标提交的白名单未覆盖这些文件。自定义色是规格要求，可将预设 UI 颜色接入项目 token，或为数据型色板登记精确例外。确认方式是按固定提交的守护匹配式核查，不是已运行全仓 lint。证据见 `plugins/tasks/src/shared/folder-look.ts:2`、`plugins/tasks/src/ui/TaskFolderEditor.tsx:103`、`scripts/check-ui-colors.mjs:7`、`scripts/check-ui-colors.mjs:33`、`.agents/dev/notes/context/design-system.md:33`。

## 已核对的规格路径

- **nx01 · 二态及执行隔离。** 重交同目标状态在版本比较前返回当前记录，只有真变更才更新完成时刻、追加系统评论并发状态事件。过期且目标不同拒绝。活跃或未知的 dispatch 经过占用摘要保留 inputRevision，已结束无占用时才增加。执行器受理更新自己的回执，无任务完成写入。schema 1/2 被 v3 校验拒绝，读取仅记 `INVALID_SCHEMA`，保留原字节。证据见 `plugins/tasks/src/engine/service.ts:495`、`plugins/tasks/src/engine/index.ts:605`、`plugins/tasks/src/engine/dispatch.ts:569`、`plugins/tasks/src/engine/dispatch.ts:1405`、`packages/contracts/src/kinds/task.ts:76`、`packages/vault/src/semantic/repository.ts:78`、`plugins/tasks/test/service.test.ts:77`、`plugins/tasks/test/persistence-http.test.ts:610`。
- **nx02 · 分类。** 写入单个版本化树文件，提交同时核对真实树版本；移入自身或后代、同父重名、缺父、路径分隔符及只读均有校验。只改归属本身不更改正文/执行哈希与 inputRevision。悬空 folderId 保留值并在详情展示原因，任务不可派发。查询省略 folderId 取全树，显式 null 只取根直属项，只有明确 includeDescendants 才扩展。全仓固定树中未发现继续消费 Tasks 业务 `project` 的生产入口，出现于显式拒绝、反例或其他模块同名含义。旧 `tomorrow/week/ended` 查询枚举已移除，`week` 仍是有效期限分组，运行结束词汇属于独立执行状态。证据见 `plugins/tasks/src/engine/folders.ts:34`、`plugins/tasks/src/engine/folders.ts:65`、`plugins/tasks/src/engine/folders.ts:161`、`plugins/tasks/src/engine/folders.ts:209`、`plugins/tasks/src/engine/service.ts:152`、`plugins/tasks/src/engine/service.ts:286`、`plugins/tasks/src/engine/service.ts:470`、`packages/contracts/src/task-folder.ts:5`、`packages/contracts/src/dto/task.ts:8`、`apps/cli/src/main.ts:210`。
- **nx03 · 本地图写入与派生。** 关系的本地同进程队列按 Vault realpath 共用，顺序为图队列→任务队列→文件提交；分类归属的额外队列位于中间。关系提交在文件发布前重读图版本，反向边不能在同一 Engine 通过旧图，两服务及 HTTP 用例都含互连。这批更改已把 GitHub 建任务入口的旧任务锁包裹移开，避免倒序。同图先计算可做与期限再筛分类，同日先选自身、再按来源 ID，已完成的后续截断日期传递。解锁只含有一个剩余未完成前置且时刻已到的直接后续，关联进度由最长深度和高度计算。缺失或损坏前置走问题投影和扫描拒绝。有效未完成前置或未来 startAt 触发明确的提前完成确认，CLI 和桌面都可表达确认。证据见 `plugins/tasks/src/engine/task-dependencies.ts:31`、`plugins/tasks/src/engine/service.ts:326`、`plugins/tasks/src/engine/service.ts:478`、`plugins/tasks/src/engine/github-sources.ts:381`、`plugins/tasks/src/shared/task-board.ts:11`、`plugins/tasks/src/shared/task-board.ts:39`、`plugins/tasks/src/shared/task-board.ts:55`、`plugins/tasks/src/shared/task-board.ts:69`、`plugins/automations/src/engine/service.ts:374`、`plugins/automations/src/engine/scan.ts:87`、`plugins/tasks/src/ui/useTaskStatusChanges.ts:81`、`apps/cli/src/main.ts:263`。
- **mo06 · 导览与入口。** 横向三页用原生整页吸附。纯手势下滚动更新候选圆点，落位更新 `aria-current`、读屏播报、惰性页；无 scrollend 有静默回退。停在某页时改宽按已落定页重置像素位置。启动页传显式返回焦点引用，抽屉关闭后把焦点先交还左上角导航，随后打开同一导览，关闭导览后沿原生 dialog 返回该导航按钮。打开、示例、新建、导入和已获邀 Web 的进入条件不取决于导览。证据见 `packages/workbench/src/launch/WorkbenchTourDialog.tsx:96`、`packages/workbench/src/launch/WorkbenchTourDialog.tsx:158`、`packages/workbench/src/launch/LaunchPage.tsx:129`、`packages/workbench/src/launch/LaunchPage.tsx:170`、`packages/workbench/src/shell/AppShell.tsx:292`、`packages/workbench/src/shell/shell.css:3807`、`apps/desktop/src/renderer/workbench.tsx:321`、`tests/e2e/workflows/web-share.spec.ts:362`。

## 非阻塞优化建议

- **Tasks · 依赖派生的读取成本。** 单条 read 也会扫描所有语义任务并计算全图及日期组，派遣预检和收尾反复调用。可按权威变更维护一次快照并按时间重算投影，先测大 Vault 与现有并发准入，避免引入陈旧读。证据见 `plugins/tasks/src/engine/task-dependencies.ts:52`、`plugins/tasks/src/engine/service.ts:308`、`plugins/tasks/src/engine/dispatch.ts:1309`。
- **mo06 · 回退可区分停手与真正吸附。** 无 scrollend 时在移动停止 100ms 后直接四舍五入。手势暂停在页间的设备上，应验证只在像素已对齐、或确定手势结束并吸附后才播报。候选页停顿用例可与 resize/reopen 的状态回归共用。证据见 `packages/workbench/src/launch/WorkbenchTourDialog.tsx:69`、`packages/workbench/src/launch/WorkbenchTourDialog.tsx:110`。

## 待真实运行验证

- **Tasks** · 真实 HTTP、CLI/MCP、只读 Vault、系统删除和双窗口。已读用例位于 `plugins/tasks/test/persistence-http.test.ts:157`、`plugins/tasks/test/persistence-http.test.ts:209`、`plugins/tasks/test/persistence-http.test.ts:610`、`tests/e2e/workflows/task-journey.spec.ts:154`、`tests/e2e/workflows/task-journey.spec.ts:1792`、`tests/e2e/workflows/tasks-layout.spec.ts:256`。重点补双副本同步、临界重开与实际首发计数、旧文件前后字节、夹内外路径、T+7/T+8 以及两种时区午夜。还要核验任务标题跨文件改名时的读隔离，图锁包住写流程，普通 `snapshot()` 读取不取图锁，仓储的写新路径和删除旧路径之间有异步边界。证据见 `plugins/tasks/src/engine/task-dependencies.ts:52`、`packages/vault/src/semantic/repository.ts:186`、`packages/vault/src/operations.ts:189`。
- **交付边界** · nx03 已有五组字段、图与查询。五组实际首页、左树拖放与轨道/关系图、批量删除和最终派发闭环仍随 nx04–07 及整合验收核对。不能将当前下拉分类、有序锚点和单项删除入口当作后续工作区的产品证据。证据见 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/plan.md:12`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/plan.md:41`、`plugins/tasks/src/ui/TasksModule.tsx:245`。
- **mo06** · `tests/e2e/shell.spec.ts:96`、`tests/e2e/shell.spec.ts:167`、`tests/e2e/workflows/web-share.spec.ts:362`。在 Electron 和受邀独立 Web 上验证触摸整页吸附、滚动途中反向、真实读屏播报、320 CSS px/大字/改宽、偏好在播放中变化、无 scrollend 及跳过后重开。启动页要回到导览按钮，工作台要回到左上角导航，现有 Vault 的打开及邀请直达也需实走。

## 证据范围

本轮按固定 Git 对象核对代码、规格、调用链、移除项和测试断言。两组 `git diff --check` 均通过。未运行单测、真实浏览器、产品 E2E、构建、类型检查、lint 或正式形式化验证。静态结论与待取的运行证据已分别标在上文。唯一写入为本回执。


---
## Lead 处理决定（2026-12-02 14:55）
- 清单决定：全部接受（Tasks 2 P1 + 3 P2 + 2 规则项，mo06 2 P2）。
- 后续安排：
  - Tasks 7 项交由 `t25v` 在 `task04.md` 完成后随 `task05.md`（`nx09` + 审查修复）一并修复并加回归测试；
  - `mo06` 2 项交由 `t25w` 在 `task05.md` 完成后快速补修再合入 `main`；
  - `t25y` 上下文已达 92%，先回收临时审查终端与已合流的 `wave-motion-b` worktree 释放资源。
