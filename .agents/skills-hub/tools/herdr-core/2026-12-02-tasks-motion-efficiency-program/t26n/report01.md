# Task 01 · Tasks 工作台与关系图固定提交复审

- 状态 `done`。建议修复剩余缺口后再合入该批。
- 固定范围 `60b12154e999adccc95096dd57b568b477840c4d..afd5118b2d826fc74f64822aa300e9f2f274d72c`，基线是目标的祖先。比较包含一个修复提交、28 个文件。下文代码行号均取自 `afd5118b`。
- 复核依据为派发单的 17 项与两条 E2E、Tasks S1/S3/S4/S7、批次 B1/B2/B8/Q3、工作台动效规格 03/07/13 及减少动效条款。目标提交的九个原型文件重算 SHA-256 为 `022fdffd2baf0d07a1817063aa99077914c6a9d1db04e93ef019894ea4886c02`，与 v2 确认记录一致。[派发单](task01.md) · [nx04 前审](../t261/report02.md) · [nx05 前审](../t261/report05.md) · [实施回执](../t26j/report01.md)

## 结论

17 个实现项中，10 项已闭环，7 项仍存缺口。E2E 的 P03 脚本已修正，分类轨道与关系图脚本仍有资源覆盖缺口。共发现 **1 项 P1、7 项 P2**，未发现 P0。以下为静态复审结果。

## 规格轴 · 剩余缺口

1. **P1 · 快速添加的默认目标和截止日会脱离原创建意图（nx04 #2）。** 在「接下来」用筛选默认夹 A 发送，Engine 已创建但响应丢失。改筛选到 B 后，保留的草稿会显示 B，重试因签名变化生成新 `intentKey`，同一标题可再次创建到 B。默认值没有写入草稿，只有手选目标会持久保留。另一路径是在日历 D1 发出请求，等回执时选 D2。成功清空与失败错误仅比较文字和手选覆盖，仍会作用到 D2 下的草稿。应把实际提交的标题、分类、截止日与身份绑定，按该版本核实或重试，并据此认领回执。现有断言只覆盖手选目标与文字从甲改乙。见 `plugins/tasks/src/ui/TaskQuickAdd.tsx:41–72`、`plugins/tasks/src/ui/TasksModule.tsx:297–301`、`:711–714`、`plugins/tasks/src/ui/TaskCalendar.tsx:47–54`、`plugins/tasks/test/task-quick-add.test.tsx:144–174`。
2. **P2 · Tasks 重新挂载会失去未完成的状态写入与冲突重读锁（nx04 #3）。** 提交后让写入或冲突重读保持延迟，切走至离场结束，再回 Tasks。旧实例继续持有原 promise 和重读，新的 hook 却以空的 `changes` 和 `rejectedVersions` 开始。列表可以保有五秒内的旧 DTO，或仍在刷新旧数据。这时同一行可再次排入并提交旧版本，绕过本次增加的防重提。现有测试只在一个 hook 实例内完成重读，或在离场期间快返。见 `plugins/tasks/src/ui/useTaskStatusChanges.ts:31–37`、`:58–79`、`:140–167`、`packages/workbench/src/shell/AppShell.tsx:208–226`、`packages/ui/src/components/CrossfadeSwitch.tsx:124–139`、`packages/workbench/src/engine-client/react.tsx:50`、`:105–108`、`plugins/tasks/test/task-status-changes.test.tsx:191–228`。
3. **P2 · 离场期间产生的全局失败提示会随旧 Tasks 实例被关闭（nx04 #4）。** 离开 Tasks 后，若保存失败在离场渐变结束前返回，代码确实向常驻的 `reminders` toaster 发消息。但消息的所有者仍是 Tasks 内的 `useWorkbenchFeedback`，组件卸载会 dismiss 它刚发出的消息。默认错误通知可显示 7 秒，这条提示的可见窗口却受 200ms 离场限制。回 Tasks 能读到缓存的错误，持续留在新模块时缺少预期反馈。应让常驻反馈所有者持有这条通知。见 `plugins/tasks/src/ui/useTaskStatusChanges.ts:26–27`、`:40–55`、`:116–129`、`packages/ui/src/components/feedback.tsx:6–21`、`packages/ui/src/components/motion.tsx:15–20`、`apps/desktop/src/renderer/workbench.tsx:352–357`。
4. **P2 · 保存恢复的详细草稿会清掉另一条快速草稿（nx04 #5）。** 从胶囊甲打开详细新建，修改并关闭以保存详细草稿，然后把胶囊改成乙。重开会优先恢复详细草稿，但同时捕获乙的清理函数。保存详细任务后，该函数把文本仍为乙的胶囊清空。乙没有提交。应按详细草稿最初取用的胶囊版本清理，或在恢复独立详细草稿时保留胶囊。见 `plugins/tasks/src/ui/TasksModule.tsx:391–399`、`:792–812`、`plugins/tasks/src/ui/TaskQuickAdd.tsx:41–51`、`plugins/tasks/test/tasks-module.test.tsx:763–793`、`:921–932`。
5. **P2 · 隐藏的关系图仍能在窄屏导航里截获 Esc（nx04 #6、nx05 #8）。** 在窄屏关系图打开连线，打开窄屏导航，从搜索框 Tab 到任一导航按钮后按 Esc。导航打开只用 `hidden` 隐藏主区，图的两层 Crossfade 仍都标记为 active。window 捕获监听允许工作台内任一非输入目标，因而先取消看不见的连线并停止冒泡。导航不会按这次 Esc 关闭，也不会交接标题焦点。堆叠详情遮住图时同样缺少 master 活跃条件。应以画布所属表面的实际可交互状态决定捕获。见 `plugins/tasks/src/ui/TaskGraphView.tsx:128–147`、`plugins/tasks/src/ui/TasksModule.tsx:562–570`、`:588–614`、`packages/ui/src/components/CrossfadeSwitch.tsx:150–157`、`packages/ui/src/components/MasterDetailPane.tsx:235–252`、`plugins/tasks/test/task-graph-view.test.tsx:337–375`。
6. **P2 · 删边的取消按钮绕过忙碌保护，旧回执能关闭下一条确认（nx05 #10）。** 确认删除 A 边后分别延迟写入或重读。底部「保留」按钮仍可关闭对话框，实际操作继续执行。离场完成后点画布上 B 边，`requestUnlink` 没有忙碌检查，会打开 B 的确认。A 最终返回时 `closeUnlink` 会关闭任意当时存在的确认，包括 B。应让自定义按钮服从共享 Dialog 的忙碌契约，并让旧回执只结算自己的确认。见 `plugins/tasks/src/ui/TaskGraphView.tsx:170–184`、`:320–339`、`plugins/tasks/src/ui/dependency-edit.ts:16–35`、`packages/ui/src/components/Dialog.tsx:24–27`、`:147–150`。
7. **P2 · 播放中的图平移未必随减少动效立即结束（nx05 #10）。** 开始平移到视野外节点，等该节点刚完全进入视野、平移仍未到中心时切换系统减少动效。effect 随 `reduced` 重跑，但此时可见性条件已为假，不会执行零时长 `setViewport`，此前的 300ms 移动继续。工作台规格要求偏好即时生效并直接到终态。现有断言只覆盖开始前就设为减少动效。见 `plugins/tasks/src/ui/TaskGraphView.tsx:116–126`、`plugins/tasks/test/task-graph-view.test.tsx:391–399`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md:64–67`。
8. **P2 · 关系图 E2E 的 Worker 观察窗口未覆盖首屏及首次分类列表。** 用例先打开 Tasks 和分类，之后才挂 Worker、请求失败监听和 Worker 构造探针。首开期间若有已终止的 Worker，`page.workers()` 和新装的监听都不会记录它，文档 Resource Timing 也无法替代创建记录。尾部对同线程回退仍只搜 `elk.bundled` 路径，遇到产物拆分或重命名就缺少直接证据。普通同源 Worker 的创建及错误已加断言。应从进入 Tasks 前记录 Worker 尝试，并确认首张图收到布局结果对应的 Worker 回复或核对固定产物中实际回退脚本。见 `tests/e2e/workflows/tasks-layout.spec.ts:114–122`、`:127–184`。

## nx04 · 逐项复核

| 项 | 结论与固定行号证据 |
| --- | --- |
| 1 · 行内标题 | **已闭环。** 打开时记录原任务，更新使用原 `version` 与 `editHash`。冲突保留文本、提示和编辑态，普通失焦不会重投，Esc 显示已刷新标题。Engine 只在编辑摘要一致时允许跨版本更新。见 `plugins/tasks/src/ui/TaskDetail.tsx:74–107`、`:125–137`、`plugins/tasks/src/engine/service.ts:450–455`、`plugins/tasks/test/tasks-module.test.tsx:855–875`。 |
| 2 · 快速添加 | **仍存缺口。** 视图卸载后页面级 hook 保留文本、手选目标、错误与意图，回执也不清掉不同文本。实际默认目标和截止日仍可漂移，详见发现 1。见 `plugins/tasks/src/ui/TasksModule.tsx:109–115`、`:297–301`、`plugins/tasks/src/ui/TaskQuickAdd.tsx:32–73`。 |
| 3 · 权威投影与冲突重读 | **仍存缺口。** 单实例在完整查询读回前保留写锁，失败取消预览，读失败可重试读取。未见原先只替换目标行的缓存写入。模块离场再回来会丢锁，详见发现 2。见 `plugins/tasks/src/ui/useTaskStatusChanges.ts:58–106`、`:178–181`、`plugins/tasks/src/ui/TasksModule.tsx:162–181`、`plugins/tasks/test/tasks-module.test.tsx:878–899`。 |
| 4 · 离开 Tasks 立即提交 | **仍存缺口。** 失活 layout effect 立即 flush，计时器、离场和桌面退出共享同一 write promise。可见反馈仍由离场组件所有，详见发现 3。见 `plugins/tasks/src/ui/useTaskStatusChanges.ts:84–129`。 |
| 5 · 筛选、详细新建离场和恢复 | **仍存缺口。** 筛选只在应用时变更，关闭走受控 `open=false`，详细新建保存字段和 flush 后正文，取消/Esc/遮罩路径有断言。恢复后提交能误清胶囊草稿，详见发现 4。见 `plugins/tasks/src/ui/TaskFilterDialog.tsx:69–85`、`plugins/tasks/src/ui/TaskEditor.tsx:173–191`、`:259–275`、`plugins/tasks/src/ui/TasksModule.tsx:703–715`、`:792–812`。 |
| 6 · 窄屏导航与详情返焦 | **仍存缺口。** 搜索框里的 Esc/Enter 路径关闭导航并聚焦活动页标题。折叠组加了 inert，详情从消失原行回退时跳过隐藏行。连线模式下窄屏导航按钮的 Esc 仍被隐藏图截获，详见发现 5。见 `plugins/tasks/src/ui/TasksModule.tsx:222–253`、`:290–295`、`plugins/tasks/src/ui/TasksNav.tsx:153–173`、`plugins/tasks/src/ui/TaskRows.tsx:287–295`、`plugins/tasks/test/tasks-module.test.tsx:795–826`。 |
| 7 · 删除消息早于回执 | **已闭环。** 打开确认时保存行与邻接顺序，列表刷新先移除时原视图仍插入快照。收到 `removed` 才标记收缩，动画结束和对话框退出配合返焦。取消、回收站拒收与写失败的断言均核对。见 `plugins/tasks/src/ui/TasksModule.tsx:151–161`、`:339–355`、`:367–387`、`:717–733`、`plugins/tasks/src/ui/TaskRows.tsx:259–267`、`plugins/tasks/test/tasks-module.test.tsx:828–853`、`:901–919`。 |
| E2E · P03 键盘完成与只读行 | **已闭环（脚本）。** 列表定位限定活动页，校验一次键盘状态写入和只读行零附加写入。完成后先等待原行离开，再切「已完成」并按同一 ID 打开详情。见 `tests/e2e/workflows/tasks-layout.spec.ts:8–10`、`:393–450`。 |

## nx05 · 逐项复核

| 项 | 结论与固定行号证据 |
| --- | --- |
| 1 · 删边确认固化输入 | **已闭环。** 点边与键盘共用确认入口，打开时保存两端 ID、标题及图版本。提交使用该快照，Engine 对图版本校验，失败触发重读并提示重新确认。见 `plugins/tasks/src/ui/TaskGraphView.tsx:170–184`、`:305`、`:320–350`、`plugins/tasks/src/engine/service.ts:337–355`、`plugins/tasks/test/task-graph-view.test.tsx:294–306`。 |
| 2 · GraphKeys 选择隔离 | **已闭环。** 节点 ID 改变时重挂。当前选项从可见节点中排除自身、只读项和已有边，选值失效时清除，按钮触发时再查候选。见 `plugins/tasks/src/ui/TaskGraphView.tsx:320`、`:384–438`、`plugins/tasks/test/task-graph-view.test.tsx:308–325`。 |
| 3 · Worker 所有权与中止 | **已闭环。** 每次布局构造独立 Worker。替换形状或卸载会 abort 所属布局，旧结果回调检查 signal，finally 只终止当前调用的 Worker。双 Worker 用例断言取消 A 后 B 完成。见 `plugins/tasks/src/ui/TaskGraphView.tsx:90–114`、`plugins/tasks/src/ui/graph-layout.ts:20–47`、`:91–103`、`plugins/tasks/test/task-graph-layout.test.ts:58–74`。 |
| 4 · Worker 故障回退 | **已闭环。** `error`、`messageerror`、10 秒超时和 abort 都进入等待 promise。故障时可用的布局转入按需同线程分支，已 abort 的直接结算，释放事件监听、定时器和 Worker。见 `plugins/tasks/src/ui/graph-layout.ts:18–65`、`:91–103`、`plugins/tasks/test/task-graph-layout.test.ts:76–105`。 |
| 5 · 三类恢复路径 | **已闭环。** 动态资源失败提供重载工作台，组件异常通过 key 局部重挂，布局失败由当前图重新排版。重载工作台会重建内存草稿，此行为实施回执已记录。见 `plugins/tasks/src/ui/TaskFolderViews.tsx:90–130`、`plugins/tasks/src/ui/TaskGraphView.tsx:92–114`、`:266–272`、`plugins/tasks/test/task-folder-views.test.tsx:205`、`plugins/tasks/test/task-graph-view.test.tsx:378–389`。 |
| 6 · 含环图与长链 | **已闭环。** `widest` 改用迭代入度队列，未入队的节点通过保守宽度参与排版。含环图保留显式关系供 ELK 和详情查看。核对了两万节点链、含环组图及 ELK 输出双向边的断言。见 `plugins/tasks/src/ui/graph-scene.ts:39–67`、`plugins/tasks/src/shared/task-graph.ts:80–88`、`plugins/tasks/test/task-graph-scene.test.ts:76`、`plugins/tasks/test/task-graph-layout.test.ts:85–105`。 |
| 7 · 按需边索引与权威就绪 | **已闭环。** 仅非搜索的文件夹页构造边索引。轨道读对应行的 `readiness`，图节点按 DTO 的状态与 `readiness` 区分已完成、可做、等待。见 `plugins/tasks/src/ui/TasksModule.tsx:172–175`、`plugins/tasks/src/shared/task-rail.ts:29–33`、`:50–55`、`plugins/tasks/src/ui/TaskGraphView.tsx:206–224`。 |
| 8 · 自环与 Esc 优先级 | **仍存缺口。** 同点提示、保留前置、活跃渐变层判断和原生 `select:open` 优先均已接入。被导航或窄态详情遮住的画布仍可捕获 Esc，详见发现 5。见 `plugins/tasks/src/ui/TaskGraphView.tsx:128–147`、`:185–194`、`plugins/tasks/src/ui/task-keys.ts:1–4`。 |
| 9 · 稳定页头与图节点返焦 | **已闭环。** 文件夹 `viewKey` 不含列表/图状态，页头和分段控件保持挂载，内容进内层 Crossfade。图按钮登记了自己的任务 ID，宽态关闭详情按任务 ID 查找活动页的合法焦点。见 `plugins/tasks/src/ui/TasksModule.tsx:151–153`、`:223–253`、`:280–295`、`:488–556`、`plugins/tasks/src/ui/TaskGraphView.tsx:452–462`、`plugins/tasks/test/tasks-module.test.tsx:325–356`。 |
| 10 · 减少动效与确认离场 | **仍存缺口。** 已启用减少动效时新平移为零时长，自有高亮过渡由属性关闭。普通取消及确认结算走共享受控离场。播放中偏好切换和忙碌时底部取消仍有缺口，详见发现 6、7。见 `plugins/tasks/src/ui/TaskGraphView.tsx:116–126`、`:320–339`、`plugins/tasks/src/ui/task-graph.css:103–106`。 |
| E2E · 分类轨道与关系图共用依赖 | **仍存缺口（脚本）。** 页标题与图限定活动层，关系图分段键、节点、确认与候选提交已走键盘。图入口脚本、React Flow vendor 脚本与两类 CSS 已分别按产物内容识别。同源 Worker 和错误断言已加入。首屏监听与回退证据仍不完整，详见发现 8。见 `tests/e2e/workflows/tasks-layout.spec.ts:114–184`、`:187–237`。 |

## 项目规范轴

- 固定 diff 继续复用共享的 CrossfadeSwitch、Dialog/FormDialog、MasterDetailPane、系统删除和行收缩原语。Graph 的 React Flow、ELK 和图样式仍经文件夹关系图动态入口加载，同线程 ELK 仅在 Worker 不可用或失败时动态载入。两处样式差异沿用既有层，未见新增颜色字面量。固定差异未添加旧格式入口、迁移、双写或兼容开关。见 `plugins/tasks/src/ui/TasksModule.tsx:522–556`、`:632–644`、`:717–733`、`plugins/tasks/src/ui/TaskFolderViews.tsx:90–97`、`plugins/tasks/src/ui/graph-layout.ts:4–7`、`:50–65`、`plugins/tasks/src/ui/task-graph.css:1–4`、`:103–106`、`plugins/tasks/src/ui/tasks.css:390–396`。
- 共享忙碌保护、即时减少动效和活跃层范围的具体偏差见发现 5–7。工作台反馈的作用域与所有权偏差见发现 3。
- `git diff --check 60b12154..afd5118b` 通过。nx04 前审第 8 项的严格滑动阈值不在本轮清单内。

## 验证及未运行项

- 已读固定差异、相关调用方与单测/E2E 断言，重算固定原型文件指纹。实施回执记载 16 个 Vitest 文件 147 项通过及既有类型诊断无增量，这些是实施侧记录。
- 本轮未运行单测、Playwright、真实 Electron 或 Web 交互、视觉截图、构建、打包、类型检查或 lint。真实原生下拉、冷启动资源请求与 Worker 故障回退仍需在候选产物重放。
- 复验应覆盖两条指定 E2E，并补上本报告的回执延迟、重新挂载、默认目标变化及播放中偏好变化路径。重点核对实际创建意图、写入次数、焦点、图资源及 Worker 回复。
- 未派发子 Agent。指定回执是本轮唯一落盘产物。

## Lead 验收

- 2026-12-02 18:20 Lead 核对：接受全部 1 P1 + 7 P2。保留 `t26n`（Context 31%）待命复审 `t26j/task02.md`（`nx06-UI`+`nx08` 修复），随后在 `wave-tasks` 一轮集中清零上述 8 项与任何 Pass 2 发现即可合入 `main`。
