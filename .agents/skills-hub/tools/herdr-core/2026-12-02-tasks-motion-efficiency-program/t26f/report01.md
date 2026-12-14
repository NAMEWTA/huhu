# Task 01 · nx06-UI、nx08 与时钟偏快独立审查

**结果：建议暂缓合入。** 规格轴发现 3 项 P1、4 项 P2。项目规范轴发现 2 项违反，另有 1 项可由固定源码确认的 E2E 断言错误。

- 基准 `c8098fe5d34cdf5e099d53f5c9fe19d62999ee5a`，目标 `d3b5f0a3db78c7acc02e61a20c0d2e8ec86b4294`。基准为目标的祖先，范围包含一个提交、26 个文件。下文代码及行号均取目标 Git 对象，固定范围之外的工作区改动未纳入。
- 规格依据为目标提交的 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`、`design.md`、`prototype-review.md`、票据 06/08 及相关动效规格。按仓库指纹算法从 Git 对象重算原型 v2 的九个文件，匹配 `022fdffd2baf0d07a1817063aa99077914c6a9d1db04e93ef019894ea4886c02`。只对照固定原型源码与已记录的确认范围。
- [派发单](task01.md) · [交付回执](../t269/report01.md) · [上轮审查第 8 项](../t261/report01.md)。交付回执中的运行结果是实施方记录，本轮证据为独立静态核对。

## 规格轴

### P1

1. **分类删除在首次确认前可静默替换已显示的预览。** S2/S7 与派发单要求提交用户核对的预览。首次打开未命中缓存时，`deletePreview` 初值为 null。响应到达后仍直接使用可变化的 `preview.data`，直到首次提交才保存快照。另一窗口编辑子树中的任务正文，或在当前弹窗打开期间移入任务，实体事件会使 `tasks.folders.deletePreview` 失效并重查。前者计数完全相同。用户随后点确认时，提交携带的是新任务版本或新任务范围，服务端的树、图及逐项版本校验均可能通过，未出现在用户原确认中的版本也会被送往回收站。有缓存的打开路径及首次提交之后已有锁定。应固定首次呈现的预览，遇变化走版本冲突或明确要求重新预览和确认。现有单测使用预置的静态预览，仅验证提交字段。证据见 `plugins/tasks/src/ui/TaskOrganization.tsx:126–129,147–153,171–179,270–274`、`packages/workbench/src/engine-client/query.ts:7–10,185–192,210–222`、`plugins/tasks/src/engine/task-deletion.ts:75–85,249–255`、`plugins/tasks/test/tasks-module.test.tsx:423–433,477–489`。
2. **批量提前完成可把弹窗未披露的等待项一并完成。** 打开混合完成确认时，A 在等待，B 可做。另一窗口重开 B 的外部前置，B 自身文件版本及图结构版本均不变。确认仍按弹窗中的旧等待数组发送 `confirmEarlyCompletion: true`，引擎重新投影后对全组选中项采纳同一个布尔确认，B 也会被提前完成。即便等待项未改变，`readableReason` 也会移除开始时间原因括号中的具体时刻。S1/S4 要求先说明等待原因及未来时刻，再由用户确认。提交应绑定已披露的等待任务及其原因，新增等待时重新给出确认，时间原因应按全局时区显示。取消当前弹窗本身没有写入。证据见 `plugins/tasks/src/ui/TaskOrganization.tsx:105–107,131,185–199,283–289`、`plugins/tasks/src/ui/format.ts:30–33`、`plugins/tasks/src/shared/task-board.ts:8,21–30`、`plugins/tasks/src/engine/task-dependencies.ts:62–75`、`plugins/tasks/src/engine/task-batch.ts:69–94`。
3. **提醒写入结果未知后关闭弹窗，重试同一提醒可生成第二个计划。** 第一次已持久化、客户端未收到响应时，留在弹窗内点「核对原提醒」会复用请求键。此时 `busy` 已解除，点取消、关闭或按 Esc 都会清掉 `pending`，重开表单并重新提交同一任务与时间会生成另一意图，服务端按意图 ID 派生另一 planId，两条一次性计划都可递送。基准已有关闭时清除意图的路径，本提交新增底部取消入口并继续依赖弹窗内状态。票据 08 的同意图恢复在这条日常路径未闭合。应保留未知结果的意图直到核对落定，并与明确新建另一提醒的动作区分。证据见 `plugins/tasks/src/ui/TaskReminderPlans.tsx:22–27,35–56,94–115,128–140`、`plugins/automations/src/engine/task-reminder-plans.ts:116–143`。新增 JSDOM 用例只覆盖在原弹窗立即核对，见 `plugins/tasks/test/task-reminder-plans.test.tsx:118–165`。

### P2

1. **删除恢复可能留下无说明、入口消失的空分类。** 分类删除进入回收拒收确认后，在另一窗口改动任意分类，再续办原操作。各任务可全部被移除并清边。最终清理因全局树版本变化直接返回，回执为 `partial`、所有任务均 `removed`、`foldersRemoved` 为空，界面没有分类冲突原因。刷新后恢复条会过滤掉此记录。树版本保护应保留，回执需显示分类未移除及重新预览的路径。根因在固定基准的引擎，新增 UI 使用户走到该恢复出口。证据见 `plugins/tasks/src/engine/task-deletion.ts:158–169,356–379`、`plugins/tasks/src/ui/TaskOrganization.tsx:29–48,149–151,292–314`。
2. **夹内顺序写入未验证决定位置的完整读集，多文件重排可发布半批顺序。** 稀疏键分支根据相邻项计算位置，仅验证被拖项的版本。另一窗口在此间移动邻居或改键，当前写入仍可成功，但最终相对于锚点的位置与用户选择不同。碰到并列或相邻整数时，逐项调用 `tasks.update`，每项持久化、发事件、释放锁，其他读取可观察中间顺序，中途失败或退出会留下半批。当前错误提示和列表回读能在会话内呈现已经成功的部分，S7 要求的读集校验及批次发布语义仍缺失。证据见 `plugins/tasks/src/ui/useTaskOrdering.ts:14–27,46–70`、`plugins/tasks/src/engine/service.ts:448–455,468–490`、`spec.md:88`。同父及跨父的分类排序是独立路径，提交树版本和锚点，没有上述逐项写入。
3. **详情可创建已过时刻的启用提醒。** 已确认原型和现有自动化中心创建表单均要求未来时间。详情表单允许任何有效的绝对时刻，几分钟前的时刻照样保存为 enabled，服务端随即扫描已到时的计划，可立即发通知。此缺口在基准已有，仍出现在票据 08 的创建入口。证据见 `prototype/actions.js:508–535`、`plugins/automations/src/ui/TaskReminderEditor.tsx:23–25,90–94`、`plugins/tasks/src/ui/TaskReminderPlans.tsx:33–43,119–140`、`plugins/automations/src/engine/task-reminder-plans.ts:125–143,186–196`。
4. **分类复制及批量移动的操作落点与确认原型有偏差。** 原型复制后直接打开新分类。当前关闭复制回执后仍在原分类，用户需自行从树中找到副本，回执只给出技术 ID。原型把跨夹批量移动按页面顺序追加到目标夹末尾。固定目标使用相同顺序提交所选 ID，但 Engine 只改 `folderId`，源夹顺序键进入目标夹可把任务穿插到原有行中，或使不同源键与 ID 决定移动后的顺序。复制落点来自本次 UI，移动落点来自已存在的引擎能力。证据见 `prototype/actions.js:410–437`、`plugins/tasks/src/ui/TaskOrganization.tsx:168–170,185–193`、`plugins/tasks/src/ui/TasksModule.tsx:360–373,687–691`、`plugins/tasks/src/engine/task-batch.ts:101–112`、`plugins/tasks/src/ui/task-lists.ts:86–92`。

### 已核对的行为

| 路径 | 固定源码结论 |
| --- | --- |
| 分类删除与回收 | 确认提交包含预览的 `treeVersion`、`graphVersion`、逐项 ID/版本，服务端重新验证图与范围并将变更任务记为逐项冲突。版本、找不到等整组错误禁用旧操作并回读，逐项回执有状态和原因。拒收后明确二次确认，按原 operationId 和拒收 revision/token 续办，跳过已移除及冲突项。页面重载读取同一调用身份的记录。若引擎也重启或确认令牌过期，令牌保存在进程内，原恢复会重新尝试回收，仍拒收时返回新令牌供再次确认。证据见 `TaskOrganization.tsx:147–209,228–247,292–323`、`TasksModule.tsx:145–151,534`、`plugins/tasks/src/engine/task-deletion.ts:127–150,175–214,283–298`、`packages/vault/src/system-deletion.ts:70–102`。 |
| 批量操作 | 选择按当前展开组和显示次序计算，恢复保护、只读、进行中的写入和撤销预览排除。选择模式用选择按钮及复选框取代开详情、完成和滑动操作。已完成页只有重开及删除。串联按所选可见序列提交，服务端对整组预检版本和完整图，成环给出路径且未开始发布。批量状态、移动和删除携带逐项版本与意图键，串联和删除另带图版本。证据见 `TasksModule.tsx:247–271,339–358`、`TaskRows.tsx:205–240,258–270`、`TaskOrganization.tsx:69–91,155–209`、`plugins/tasks/src/engine/task-batch.ts:29–38,55–66,115–138`。 |
| 共享排序与分类复制 | 分类树、夹内排序使用 `SortableList` 内的 `useSortable` 及 `SortableControls`。同级拖动、方向键、上下按钮收敛到同一回调，具备 280ms 触屏长按、Esc 和 pointercancel。跨父拖到分类名后追加到其下，键盘可经分类菜单移动并指定锚点，均拒绝自/后代与同父重名。复制创建新 ID、重开任务、重连副本内边，无直接派发调用。Web 复制 `workspace-write` 由 Engine 原权限挡住并原样显示需要本机桌面的原因。证据见 `TasksNav.tsx:79–141`、`TaskFolderViews.tsx:57–74`、`TaskFolderEditor.tsx:39–64,124–142`、`packages/ui/src/components/SortableList.tsx:372–453,456–489,505–549`、`plugins/tasks/src/engine/index.ts:835–839,1084–1089`、`plugins/tasks/src/engine/task-batch.ts:149–218`。 |
| 月历及新建 | 周一首列，翻月选择目标月 1 日，回今天清除手动选日。完成时刻按全局时区投影，自身 due 直接用日期键，忽略继承截止。以每任务的日期集合去重，同日一行双标，跨日分别出现。点行走同一详情。快速入口和详细新建均传所选 due，后者由编辑草稿原样提交。月格仅有完成时，匿名标记 span 仍命中 warning 选择器，与原型的完成色不同，文字及图形标识仍在。证据见 `plugins/tasks/src/shared/calendar.ts:13–44`、`TaskCalendar.tsx:14–25,37–84`、`TasksModule.tsx:230–233,301–313,692–704`、`TaskQuickAdd.tsx:66–74`、`TaskEditor.tsx:124–125,223–226`、`plugins/tasks/src/shared/draft.ts:23–39,75–86`、`plugins/tasks/src/ui/tasks.css:264–272`、`prototype/style.css:949–963`。 |
| 多提醒与降级 | 以任务来源读取及分页，逐条计划复用 `PlanScheduleControls`，暂停、启用、改期和删除带原 planId 与修订，详情链接按原 planId 定位中心。能力不可用或任务/Vault 只读在提醒区单独显示，阅读和完成由 Tasks 自身权限决定。有计划的递送路径在执行前复查原计划与任务可用性，已确认或未知发生沿原发生处理。Tasks 文件和 DTO 无旧 `reminders` 读写，schema 中同名检查用于拒绝退役字段，UI 同名是提醒区引用或文案。证据见 `TaskReminderPlans.tsx:12–43,60–104`、`TaskDetail.tsx:217–220,320–323`、`plugins/automations/src/ui/PlanScheduleControls.tsx:32–61,95–149,171–176`、`packages/workbench/src/AutomationPlanLink.tsx:6–17`、`plugins/automations/src/engine/task-reminder-plans.ts:65–67,146–167,186–196`、`plugins/automations/src/engine/reminder-deliveries.ts:298–307,343–367`、`packages/contracts/src/kinds/task.ts:105–107`。 |

表中省略目录的 Tasks 前端文件位于 `plugins/tasks/src/ui/`，`spec.md` 和 `prototype/…` 位于上述 Tasks Change。

### 上轮第 8 项 · 浏览器时钟偏快

- **数秒偏快的原路径有静态闭合依据。** 客户端到达 startAt 时重读服务端。服务端继续报告该开始时刻的等待原因时，同一个 DTO 引用仍会在 1、2、4、8 秒等间隔复查，间隔最多 15 秒。刷新使用真实 `tasks.list`，首页以新 DTO 的 `readiness` 为准。单纯等待前置或已完成的任务不加入计划。证据见 `plugins/tasks/src/ui/useTaskToday.ts:28–70`、`TasksModule.tsx:62–65`、`plugins/tasks/src/ui/task-lists.ts:45–56`。
- **停止条件可追踪。** 时间原因移除、任务退出集合或更换 startAt 后，旧条目从 Map 移除，effect 清除旧 timer。到 60 秒窗口有最后一次重读，原条目的下一时刻为 Infinity，此后不再设 timer。有效输入集合固定时，每条任务有有限复查，不见静态自激死循环或卸载后残留的 timer/可见性监听器。保留的去重记录上界为当前符合条件的任务数。更大的快钟偏差超出窗口，同一任务届时需靠自然读回、事件、手工刷新或午夜更新解锁。新增时钟单测用同步模拟回读验证了数秒偏差和窗口终止，浏览器慢响应及挂起恢复仍待验证。证据见 `useTaskToday.ts:8–25,45–70`、`plugins/tasks/test/task-today.test.tsx:71–101`。

## 项目规范轴

1. **新对话框绕过共享原语的受控离场。** 新组织弹窗及复制回执以 `open` 常量挂载，取消、关闭、成功切换或收到新回执时由父级直接卸载或改 key。新增提醒创建路径也以 `creating` 条件直接卸载。共享 `Dialog` 的卸载分支明确跳过离场，规范要求正常偏好下有 144ms 离场。组织危险确认和永久确认的初始焦点在取消，忙碌期防重入已接入，问题在离场及跨弹窗焦点链。可参照同一仓库的 `SystemDeleteDialog`，用受控 `open` 和 `onClosed` 通知卸载。证据见 `plugins/tasks/src/ui/TasksModule.tsx:360–373,635–659,675–691`、`plugins/tasks/src/ui/TaskOrganization.tsx:217–245`、`plugins/tasks/src/ui/TaskReminderPlans.tsx:105–144`、`packages/ui/src/components/Dialog.tsx:32–35,94–145`、`packages/workbench/src/resources/SystemDeleteDialog.tsx:26–42,84–96`、动效规格 `spec.md:43,51–53,62–65`。
2. **提醒创建未复用已有意图恢复与离场逻辑。** 固定目标中 Tasks 内联实现的 `CapabilityError` 分支与已有 `uncertainPlanWrite` 表达同一分类，同时重复任务提醒创建提交。中心入口已经用 `useDraftDismissal` 保留未知写入并处理离场，详情重写了生命周期并产生上文 P1-3。两入口可保留各自的选任务方式和初始启用规则，由共同流程拥有意图与未知状态。证据见根 `AGENTS.md:47–65`、`plugins/tasks/src/ui/TaskReminderPlans.tsx:35–56,105–140`、`plugins/automations/src/ui/TaskReminderEditor.tsx:19–43,58–65`、`plugins/automations/src/ui/plan-write.ts:3–6`、`plugins/automations/src/ui/use-draft-dismissal.tsx:84–105,118–122`。

新增 Tasks CSS 位于 `@layer modules`，新增样式颜色使用主题变量。对提交新增 CSS/TSX 行检索了十六进制、RGB 和 HSL 色值，未发现新增硬编码颜色。保留的自定义分类色是数据，编辑默认值取现有色板。共享 `Dialog`、排序、日期输入与中心控件已接入，浏览器和 Electron 共用工作台入口。证据见 `plugins/tasks/src/ui/tasks.css:1–2,217–278,582–592,903–920`、`plugins/tasks/src/ui/TaskFolderEditor.tsx:96–110`、`apps/desktop/src/web/main.tsx:5–6,50`。

## E2E 脚本审查

- **静态确认的断言错误 ·「任务月历选日创建和统一提醒」。** 用例暂停、读回 paused，再定位中心原计划，却等待中心详情的 `time[datetime="${revised.instant}"]`。对暂停计划，`nextAt` 为 null，中心详情唯一相关的 `<time>` 只在有 `nextAt` 时渲染。「何时执行」实际渲染为格式化段落。应断言该段落的工作台时区排期、「未安排」及「启用」，并保留对 planId、revision 和 trigger 的接口断言。证据见 `tests/e2e/workflows/automation-center.spec.ts:995–1009`、`plugins/automations/src/engine/task-reminder-plans.ts:93–101`、`plugins/automations/src/ui/PlanDirectory.tsx:730–748,767–771`。同名两计划用不同 schedule 区分，可验证第二条未被误改。用例的日期取自实时时钟，午夜正好落在读取今日与写完成之间时会使双标场景跨日，宜固定夹具时钟。该用例未覆盖详细新建、丢响应重交、恢复或删除。
- **可由转场触发的严格定位风险 ·「复制分类、批量串联和删除恢复」。** 从「待整理」点新副本后立即用全页 `getByTestId("task-folder-menu-open")`。两个文件夹页在 200ms 渐变同时有同名菜单按钮，出场层 inert 不会从 test ID 匹配中删除。应将菜单、列表和后续操作定位到 `.tasks-views > [data-layer="active"]`，月历一例的快捷添加定位也可用同样范围。用例从可见中文回执 split 新 ID，换措辞可能失效，结构化的 ID 或基于任务/分类接口的定位会更稳。拒收夹具实际替换桌面 trash adapter，能检查 UI/原操作持久化。它重载渲染页，保留 Engine 和同一宿主，未模拟 Engine 崩溃或真实系统回收站。证据见 `tests/e2e/workflows/task-journey.spec.ts:1865–1887,1930–1973`、`tests/e2e/workflows/automation-center.spec.ts:940–962`、`plugins/tasks/src/ui/TasksModule.tsx:438,546–547`、`packages/ui/src/components/CrossfadeSwitch.tsx:109–112,126–148`。

## 待真实浏览器与宿主验证

1. 修正脚本后，在真实 Electron 的正常动效与减少动效分别运行两条指定用例。观察跨分类渐变期间的活跃层命中、危险确认取消的初始/返回焦点、复制到回执和二次删除的连续转场。对照固定 v2 的分类、批量、月历和详情，检查浅深主题、窄屏及较大字号。
2. 两个桌面或 Web 会话同一 Vault 中，打开分类删除后外部改正文、移任务和改图，核对显示的快照、实际回收对象、逐项冲突。覆盖真实系统拒收、取消、永久确认、页面重载及 Engine 重启后获取新令牌。检查批量混合选择后二次新增等待原因、批量移动读回顺序、全选折叠边界和成环零写入。
3. 用真实鼠标、键盘和触屏在嵌套分类树及夹内排序。核对同父排序、跨父移入空夹或根、长按期间原生 contextmenu 是否误开分类菜单、Esc/pointercancel 零写入、动画后焦点、失败回读及相邻行并发改序。共享原语会在顺序变更时寻找未禁用控件，操作期间全列表禁用，须核对实际焦点恢复时机。证据见 `TasksNav.tsx:81–117`、`useTaskOrdering.ts:14–27`、`packages/ui/src/components/SortableList.tsx:230–248,456–481`。
4. 用 UTC 和 Asia/Taipei 跨日、跨月及当地午夜实际操作月历。分别读回快速添加、详细新建的 due，验证同日双标、跨日各一行、继承截止缺席。故意丢弃已写入提醒的响应，覆盖原弹窗核对、重开详情及重连。读回计划数、planId、revision，并观察完成、删除、暂停、重开和未知递送。Web 核对 `workspace-write` 边界，自动化停用及只读降级下检查任务仍可按自身权限阅读和勾选。
5. 保持 Engine 时钟为准，让浏览器快数秒并控制响应延迟，验证仅前置等待无额外轮询，服务端到时后首页自动解锁。另查超过 60 秒、长请求、后台节流、页面回前台和组件卸载，记录实际请求次数及停止条件。

## 验证纪律

`git diff --check c8098fe5 d3b5f0a3` 退出码 0。读取和取证采用固定 Git 对象，原型指纹从目标 blob 重算。未运行单测、E2E、浏览器、真实宿主、类型检查、构建或 lint，未启动子 Agent、工作树或后台服务。仓库代码未修改，本回执为本轮唯一交付写入。

## Lead 验收

- 2026-12-02 17:36 Lead 核对：全部采纳（3 P1 + 4 P2 + 2 项规范 + 月历完成色 + 2 项 E2E 断言与活跃层定位修正）。回收 `t26f`，待 `t26g`（`wave-motion-adopt`）与 `t26h`（`main` 后端）收尾合并进 `main` 并同步进 `feat/wave-tasks` 后，分两批在 `wave-tasks` 一次清零 `nx04`/`nx05`/`nx06-UI`/`nx08` 全部审查项。
