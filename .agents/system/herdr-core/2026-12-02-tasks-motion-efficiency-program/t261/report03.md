# Task 03 · mo08 与 mo09 固定提交审查

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端 — `t261`（`codex-review-p1b`）
- 派发单与回执 — `t261/task03.md`、`t261/report03.md`
- 执行结果 — `done`。发现 2 项 P1、8 项 P2，未发现 P0。建议两票修复后再合入。下列问题依据固定提交的静态调用链，浏览器验收另列。
- mo08 — `.agents/dev/worktree/wave-motion`，`b355660ae1cc5c434ef3710a56b41db90bde48d2..7d525c2f7cd4b2a2f7d10d0311099a946c971afe`。[票据](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/08-notes.md) · [验收记录](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/08-notes.md)
- mo09 — `.agents/dev/worktree/wave-motion-adopt`，`b355660ae1cc5c434ef3710a56b41db90bde48d2..56a8373f15fc6f74dbbc0ba9cd98070a854ecec1`。[票据](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/09-mail-automations-ledger-safe.md) · [验收记录](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/09-mail-automations-ledger-safe.md)
- 依据 — 工作台动效规格 01/03/05/07/11/13/14/15 及一致性与验收条款，项目的共享原语、无兼容和样式分层规则。[工作台规格](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md)

## 规格轴 · 必须修复

### mo08 · Notes、档案与查看器

1. **P1 · 07/13 · 档案行的确认可能删除后来占用同一路径的另一份档案。** 打开 A 的删除确认后，如果 A 被另一窗口改名或移走，B 又使用了 A 的旧路径，点确认仍会将 B 送到系统回收站。列表保存了整个原行，写入只传路径。Engine 在执行时重新解析当前位置，初次写入未校验打开确认时的对象身份和版本。回收站后续拒收时的永久删除确认只能约束该次检查见到的对象。新行入口沿用了原详情入口的路径删除能力。应让两处入口都把首次确认绑定到已展示的档案身份与目录版本，发现目标变化时停止并重新确认。见 `plugins/notes/src/ui/archives/ArchivesViews.tsx:235`、`:261`，`plugins/notes/src/engine/archives/capabilities.ts:111`、`:185`，`plugins/notes/src/engine/archives/service.ts:268`、`:482`，`packages/vault/src/system-deletion.ts:67`。

2. **P2 · 13 · 档案刷新先于回执时跳过收缩和邻行焦点。** Engine 在返回删除结果前广播变化，工作台使列表缓存失效。如果删后列表先回到界面，活动列表已没有目标。回执只把路径加进集合，渲染仍只遍历查询数据，无法重新取得离场行。邻行焦点只在该行的 `onCollapsed` 中安排，也就一起跳过。应为这次主动删除保留行与原位置，收到成功回执后播放收缩，再释放快照和移交焦点。取消、拒收或失败应清理待删除状态。见 `plugins/notes/src/engine/archives/service.ts:125`、`:268`，`packages/workbench/src/engine-client/query.ts:185`，`plugins/notes/src/ui/archives/ArchivesViews.tsx:145`、`:225`、`:261`。

3. **P2 · 03 · 知识检索的文档类视图之间缺少 200ms 渐变。** 执行 Raw 检索后改用 Wiki 并提交，同样的问题也适用于切到记忆等文档类视图。所有这些结果共用 `documents` 的动画键，只有进入或离开会话结果才改变键。应使用已执行查询的真实视图作为共享渐变的身份，仍按已有请求逻辑屏蔽过期结果。见 `plugins/notes/src/ui/KnowledgeSearch.tsx:80`、`:115`、`:243`、`:276`、`:308`。

### mo09 · Mail、Automations、Ledger 与 Safe

4. **P1 · Safe · 开启「离开页面时锁定」后，外壳离场仍渲染明文，快速返回可跳过锁库。** 解锁后在账号详情显示密码，再切到另一功能。外壳保留保险箱旧 React 树做 200ms 离场，离场标志只改变命中、焦点和无障碍呈现。保险箱在组件卸载时才发出锁库请求，详情的明文门控也只观察内部视图和弹窗。旧树仍可渲染密码；在离场完成前回到同一模块时，旧 key 可复用，卸载清理也可跳过。此路径来自已有外壳与 Safe 锁库生命周期的组合，属于本票明文验收范围。应在工作台实际离开时以当前会话立即隐藏敏感子树、取消敏感请求并发起锁库，旧层只保留已经脱敏的内容。手动点击锁定与收到有效锁定事件均已有独立的卸载路径。见 `packages/workbench/src/shell/AppShell.tsx:208`、`:467`，`packages/ui/src/components/CrossfadeSwitch.tsx:61`、`:126`，`plugins/safe/src/ui/SafeModule.tsx:72`、`:85`、`:114`、`:151`，`plugins/safe/src/ui/PersonalWorkspace.tsx:294`、`:583`、`:655`。

5. **P2 · Safe / 13 · 成功删除后行可回弹，目录重读失败时会留在列表。** 成功回执标记目标行正在离场，动画完成后立即清空该标记，随后才发起目录重读。老目录此时仍含目标行。共享行组件在取消收缩标记时释放动画样式，目标可恢复到原高度，直到读取成功。重读失败时旧目录继续包含可操作的旧对象。条目与账户共用这条路径，应在成功回执到达后同步更新本地投影，或用已删除对象集合屏蔽重读期间的旧行。普通拒收路径保留原行并显示错误。见 `plugins/safe/src/ui/PersonalWorkspace.tsx:123`、`:255`、`:267`、`:278`、`:371`、`:451`，`packages/ui/src/components/SwipeActionRow.tsx:183`。

6. **P2 · Safe · 隐藏敏感详情可让同一密码控件一直显示读取中。** 在分栏态开始读取密码，等响应前打开同一账号的编辑或删除弹窗，再取消。详情保持挂载，门控隐藏时中止请求。结束分支只在信号有效时清除 `pending`，回到同一账号后原控件仍处于忙态，显示和复制入口均不可用。应由当前请求拥有者在中止时清掉界面忙态，同时保留现有的明文丢弃和晚响应保护。见 `plugins/safe/src/ui/PersonalWorkspace.tsx:294`、`:535`、`:583`、`:646`、`:655`。

7. **P2 · Mail / 01/15 · 阅读区改用不同的容器及断点。** 基线在命名容器 `mail` 的 700px 分栏。接入在账号布局内部测量阅读与联系人区域，使用 600px。约 650px 的工作区因此可提前分栏。外层的空态、搜索和撰写仍用 700px 样式策略。应让分栏和推入继续基于同一模块容器及既有阈值。会话选择及撰写草稿各自持有状态，窗口变化本身没有清空它们的路径。见基线 `plugins/mail/src/ui/mail.css:917`，目标 `plugins/mail/src/ui/mail.css:962`、`:969`、`:983`，`plugins/mail/src/ui/MailModule.tsx:864`、`:944`、`:1102`。

8. **P2 · Mail / 07、13 · 草稿附件用了持久对象的手势与隐藏删除入口。** 现有路径没有额外确认，但把附件行包进了 `SwipeActionRow`。删除须先左滑或激活行尾「…」，再点危险按钮。规格给未保存的表单行保留直接移除和行高收起。应保留可见的直接移除入口，复用共享收缩能力，并继续以成功的草稿更新为收缩起点。见 `plugins/mail/src/ui/MailComposer.tsx:619`，`packages/ui/src/components/SwipeActionRow.tsx:227`。

9. **P2 · Ledger / 05 · 窄屏筛选可在取消前改变结果和选中行。** 在窄屏打开筛选弹窗后选择账户或记录类型，共用的选择器立即写入已应用筛选、回到第一页并清掉行选择。弹窗取消只关闭弹窗，清除筛选也会立即写入。应在弹窗中暂存所有条件，应用时一次提交，取消沿用打开时的结果及选择。宽屏常显筛选可沿用即时行为。见 `plugins/ledger/src/ui/Records.tsx:82`、`:195`、`:494`。

10. **P2 · Ledger / 11 · 导入重建会丢失已核对行，取消失败也会丢失恢复入口。** 普通的「返回核对」只清除当前编辑行，已提交的核对仍保留。若先处理 A，再处理 B 时勾选保存映射，向导会取消原预览、重新生成预览，只复用 B 的本次覆盖。A 的跳过、时间消歧或手工映射可丢失，已选行也会按新预览再次过滤。从核对回到文件唯一的入口同样销毁预览。另一路径是取消请求失败，通用动作助手捕获错误，向导仍关闭或清空预览状态。此时服务端内存预览可留到过期，确认导入本身仍有整笔写入边界。基线已有这些业务路径，这次 StepFlow 接入仍需达到保留核对和可靠取消的验收要求。应保留已核对行，区分普通返回、改换来源和明确取消，并在取消失败时保留当前预览及重试入口。见 `plugins/ledger/src/ui/ImportWizard.tsx:52`、`:90`、`:302`、`:366`，`plugins/ledger/src/ui/primitives.tsx:66`，`plugins/ledger/src/engine/imports.ts:226`、`:257`、`:273`、`:285`。

## 项目规范轴 · 规则违反与已核对项

- **规则违反。** Mail 的 600px 接入偏离模块现有容器断点，草稿附件调用了持久列表的删除手势，已分别计入规格项 7、8。Safe 的固定提交仍声明 `safe-workspace` 命名容器，旧查询已删除，固定树中无同名查询。按项目清理规则可去掉这项旧命名，单独核对内联尺寸约束的布局作用。见 `plugins/safe/src/ui/safe.css:35`。
- **共享原语。** 已核对本批新增布局与交互使用 `MasterDetailPane`、`CrossfadeSwitch`、`FormDialog`、`SystemDeleteDialog`、`SwipeActionRow`、`StepFlow` 或 `SortableList`。新增模块代码未见自行实现过渡、覆盖抽屉或手势。知识记忆与技能的旧详情抽屉入口及样式已移除。
- **样式。** 此批修改的 Notes、Automations、Ledger、Mail、Safe 样式规则使用 `@layer modules`。检查固定 diff 中新增界面声明，未见硬编码颜色。逐项核对了主要新增类、旧知识抽屉及响应式规则的关联选择器。发现的断点冲突见规格项 7，运行时级联及实际布局仍待浏览器。
- **差异检查。** 两组固定范围的 `git diff --check` 均通过。

## 已核对的重点路径

- **Notes 编辑器与详情。** 检查器分区渐变独立于编辑器，`NoteDocument` 身份不随检查器分区改变。由档案列表入记录时，分类和列表保持挂载，共享组件保存打开详情的触发行，未命中时有回退入口。知识筛选使用独立草稿和共享居中表单，应用才写回，取消关闭。档案字段用独立行 ID，改名不改排序及删除身份，共享排序仅在拖动活跃时截获 Esc。见 `plugins/notes/src/ui/NotesModule.tsx:774`、`:860`，`plugins/notes/src/ui/NoteInspector.tsx:112`，`plugins/notes/src/ui/KnowledgeControls.tsx:85`，`plugins/notes/src/ui/archives/TypeEditorDialog.tsx:31`、`:79`，`packages/ui/src/components/MasterDetailPane.tsx:125`，`packages/ui/src/components/SortableList.tsx:401`。
- **Automations。** 普通规则、观察及计划编辑均在首个异步动作前设置同步提交锁，最后释放。规则保存和启用属于一个已有顺序流程。快速双击、Enter 与点击交错、失败重试的实际写入次数仍待验证。见 `plugins/automations/src/ui/RuleDraftDialog.tsx:49`，`plugins/automations/src/ui/ObservationEditor.tsx:65`，`plugins/automations/src/ui/PlanDirectory.tsx:191`。
- **Safe。** 删除带会话及目标 revision，普通拒收或写入错误不会进入收缩。内部返回会撤回详情明文，显式锁库或有效锁定事件会移除工作区。外壳离场、慢读取中止和删除后重读分别见规格项 4–6。见 `plugins/safe/src/ui/PersonalWorkspace.tsx:246`、`:267`、`:284`、`:294`，`plugins/safe/src/ui/SafeModule.tsx:72`、`:151`。

## 非阻塞优化建议

- 没有独立优化建议。

## 待真实浏览器验证

- **mo08。** 使用 `tests/e2e/knowledge/journey.spec.ts`、`system-deletion.spec.ts`、`unified-recall.spec.ts`。在实际工作区宽窄两侧核对档案的列表滚动、原行焦点、原行消失及外部入口的回退焦点。让删除事件先到、回执后到，核对收缩、计数及邻行焦点。覆盖回收站拒收和弹窗打开后目标变化。用实际输入法组合和有选区的文档切换检查器，记录编辑器焦点、组合输入及选区。再验证知识筛选应用与 Esc、记忆与技能的推入和宽窄往返、检索视图切换、HTML 模式切换，以及字段改名后拖动、方向键、Esc 和删除。
- **Mail 与 Automations。** 使用 `tests/e2e/workflows/mail.spec.ts`、`automation-center.spec.ts`。用 Mail 容器 599/600、699/700、919/920px 附近核对选中会话、撰写草稿、附件及返回滚动。草稿附件测直接操作与连续移除。规则编辑测快速重复提交和失败重试，记录 Engine 写入次数。
- **Ledger 与 Safe。** 使用 `tests/e2e/workflows/ledger.spec.ts`、`safe-tags.spec.ts`。导入先处理两行，再保存映射、返回核对，并分别验证成功取消、取消请求失败和重试。验证窄筛选取消时的结果与选择。Safe 在真实 Electron 和 Web 中覆盖手动锁、外部锁、开启离开锁定后切页及立即返回、动画尚在时减少动效、延迟明文读取与点击复制、左滑拒收，以及回执成功后的慢读或重读失败。逐帧核对离场视觉和 DOM 中的密码及其他详情明文，记录实际锁定回执。使用测试专用凭据。
- 正常动效与减少动效各走一遍，另核对键盘路径、焦点、列表独立滚动和连续反向导航。

## 执行范围

已读取固定 diff、相关实现、规格和既有测试。未运行单测、E2E、浏览器、截图、构建、类型检查或 lint。仅原子写入本报告，未派发子 Agent。

## Lead 验收

- 2026-12-02 16:39 Lead 核对：已收到 mo08（1 P1 + 2 P2）与 mo09（1 P1 + 6 P2 + `safe.css:35` 旧命名容器）共 10 项审查结论，均采纳为阻塞合入项。立即派发新 Codex worker 在 `wave-motion-adopt` 修复 mo09 全部 7 项；mo08 的 3 项将在 `t264` 完成 mo10 并经 `t261` 审查后在 `wave-motion` 一并修复。
