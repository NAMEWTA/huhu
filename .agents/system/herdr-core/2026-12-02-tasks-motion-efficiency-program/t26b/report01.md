# Task 01 · 三组固定提交独立审查

三组均已完成规格轴和项目规范轴的静态复审。未发现 P0。mo10 有 1 项 P1，Git 认证清除确认可以作用于确认打开后替换的新凭据。后端前置五项的原触发场景均已闭环，另有扫描候选漏选和普通批量删除的同类缺口。mo09 的七项中，Safe 的重读失败反馈仍有窄屏缺口。

| 审查组 | 固定范围 | 发现 |
| --- | --- | --- |
| Tasks / Automations 后端 | `2e5576cb45f734c942f6a1bbaeb319a1bce51a18..804aa80ba51f17e7e903f9d4845d16631dc79acc` | 2 P2 |
| mo09 修复 | `56a8373f15fc6f74dbbc0ba9cd98070a854ecec1..6dabf9009ee2e7e4c76ac02bb72bc2cd3073a6ee` | 2 P2 |
| mo10 实现 | `7d525c2f7cd4b2a2f7d10d0311099a946c971afe..825cd5eb9d08b047e283057e827a021991746632` | 1 P1、7 P2 |

每组只有一个目标提交。代码、规格、原型确认记录和测试均从固定 Git 对象读取。派发单明确列出的三个回执作为前置记录独立读取。除明确标注基线外，代码行号取自各组目标提交。发现来自静态调用链，运行证据状态见末节。[后端前置复审](../t261/report04.md) · [mo09 前置审查](../t261/report03.md) · [mo10 实施回执](../t264/report01.md)

## 一、Tasks / Automations 后端

### 规格轴 · 前置五项

| 前置发现 | 结论与证据 |
| --- | --- |
| 原第 3 项 P1，分类删除恢复可删除已移出原子树的任务 | **已闭环。** 每次尝试前及系统删除的最后回调核对原根仍存在、任务分类是原集合成员且仍在原根下。移出后返回逐项冲突，旧永久删除确认无法继续。原任务路径、文件版本、系统 revision 与操作归属仍分别校验。固定测试断言覆盖恢复前及删除提交回调前移出两种时序。见 `plugins/tasks/src/engine/task-deletion.ts:136`、`:251`、`:260`、`:282`，`packages/vault/src/system-deletion.ts:67`，`plugins/tasks/test/service.test.ts:522`。 |
| P2，分类删除自身清边使剩余项的版本和确认过期 | **已闭环。** 仅凭本操作已提交清边步骤的实体 ID、路径及前后版本推进选中项的 `cleanupVersion`，旧确认换成按新系统 revision 取得的确认，外部编辑仍报告冲突。先保存删除日志，再释放事务证明。清边落盘后日志写入中断时，恢复入口先吸收保留的证明。固定测试覆盖重新确认、并发外部编辑及中断重开。见 `plugins/tasks/src/engine/task-deletion.ts:184`、`:269`、`:321`、`:354`、`:363`、`:379`，`packages/vault/src/operations.ts:127`、`:509`，`plugins/tasks/test/service.test.ts:547`。 |
| P2，已有会话探测持有 Vault 图锁 | **原锁占用已闭环。** 预览和发生冻结先在锁外批查，会话目标按工作区共享一次列表读取。首次受理及明确未送达重试在两次短临界区之间执行预检，回锁复核输入、目标、工作区 revision 及当前准入，回执落盘前再校验。规则变更可在探测期间进行，计划发生的最终受理有同步撤销检查。固定测试覆盖预览、冻结、人工受理、重试与停用规则五种慢读取场景。新出现的候选处理见下方 P2。见 `plugins/tasks/src/engine/agent-dispatch-executor.ts:163`、`plugins/tasks/src/engine/dispatch.ts:802`、`:819`、`:875`、`:929`，`plugins/automations/src/engine/task-scan-occurrences.ts:364`、`:494`，`plugins/automations/test/task-scan-occurrences.test.ts:1079`。 |
| P2，Automations 三个会话原因码显示为机器字串 | **已闭环。** 详情和编辑器共用字典，`session-busy`、`session-unavailable`、`session-unsupported` 均有中文。编辑器仍可显示后端附带的诊断详情。见 `plugins/automations/src/ui/i18n.ts:82`、`RuleDetails.tsx:105`、`RuleEditor.tsx:526`（后两者同目录）。 |
| AW6 AU17，只读重启断言漂移 | **已同步。** 只读启动的 durable 写入断言现在匹配外层 `READ_ONLY_VAULT` 和中文消息，仍检查计划不可操作。上方源插件停用的 `INVALID_INPUT` 断言保留。见 `plugins/automations/test/task-scan-occurrences.test.ts:1846`、`:1855`、`:1858`，`apps/engine/src/boot.ts:691`、`packages/kernel/src/dispatcher.ts:235`。 |

### 规格轴 · 其余发现

1. **P2 · 新增 · 锁外预检期间刚变为可派的任务会被记成会话不可用。** 让任务 A 的会话探测等待。此时让一个同窗口内原先未到 `availableAt` 的任务 B 到期，或者完成 B 的前置。B 也指向有效的已有会话。准备阶段只对当时的候选取证，最终冻结使用新的时间和图重新分类。B 会进入最终候选，但缺少预检条目，直接写成 `session-unavailable`，历史目标对应 `history-unavailable`。落盘后的该次发生只能处理 `pending` 项，B 要等下一次触发。这里没有提前派发，发生记录却把「本轮尚未核实」记成了目标不可用。最终集合有新增候选时，可在锁外补证并重核后再冻结，或明确记为预检未完成。见 `plugins/automations/src/engine/service.ts:365`、`:369`、`:389`、`:405`，`plugins/automations/src/engine/scan.ts:93`，`plugins/automations/src/engine/task-scan-occurrences.ts:364`、`:374`、`:395`、`:431`，Tasks 规格 S5 的准入点。
2. **P2 · 基线同类缺口 · 普通批量删除仍无法继续一个因自身清边过期的确认。** 同一次 `batch` 选中 A 和依赖 A 的 B，回收 A 成功，B 返回永久删除确认。清边一样会改写 B，但推进 `cleanupVersion` 的条件只覆盖 `folder`。沿原 operation 确认 B，`attempt` 将 B 记为终态版本冲突，用户需要重新发起。这不影响原分类用例。见 `plugins/tasks/src/engine/task-deletion.ts:90`、`:236`、`:260`、`:336`、`:365`。

### 项目规范轴 · T2、T3 与锁安全

- **T2。** 删除及恢复仍按图锁→分类树锁进入。清边步骤只从当前前置集合减边，并在提交时核对图版本。分类树最终移除还在发布前复核树版本和子树为空。比较范围未改动添加边的成环检查和 Git 候选图校验。见 `plugins/tasks/src/engine/task-deletion.ts:48`、`:336`、`:354`、`:386`，`plugins/tasks/src/engine/task-dependencies.ts:54`、`:89`，`plugins/tasks/src/engine/task-sync-validation.ts:7`、`:26`。
- **T3。** 同一受理 ID 仍串行匹配请求摘要和原回执。两阶段预检回锁后重新读任务及占用，正式提交再次检查准入，`beforeCommit` 与回执独占创建处于同一同步发布路径。规则在受理探测中改期、停用或删除时，回调在发布前拒绝旧计划，旧已受理项保留原回执。领取、发送前复核和执行器的宿主最后校验仍在原路径。静态审查未见新增首发绕过、重复投递或图锁反向获取。见 `plugins/tasks/src/engine/dispatch.ts:723`、`:802`、`:1407`、`:1455`、`:1495`、`:1506`，`plugins/tasks/src/engine/dispatch-store.ts:398`，`packages/vault/src/write.ts:152`、`:289`，`plugins/automations/src/engine/task-scan-occurrences.ts:273`、`:479`。
- **证明状态。** 以上结论限于本 diff 与已追踪调用链。T2/T3 的全域证明与故障变体仍按整合票重验。原派发预留落盘到拒绝回执持久化之间的中断仍待真实宿主取证，已有路径按原执行核实。 [证明闭合票](../../../../dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/tasks/20-proof-closure.md)

## 二、mo09 修复

### 规格轴 · 前置第 4–10 项

| 原项 | 结论与证据 |
| --- | --- |
| 4，Safe 200ms 离场脱敏、快返锁定 | **已闭环。** 外壳的共享渐变立即把离场层标为非活动，嵌套渐变与父活动状态取交集。Safe 同次渲染撤下整个敏感工作区，布局清理同步中止读请求，随后以原实例和代次发起锁库。快速返回仍受同一 Engine 对象上保存的锁请求阻挡，旧会话状态无法重新挂载个人工作区。锁失败展示重试。无动画直接卸载也走锁库清理。见 `packages/workbench/src/shell/AppShell.tsx:467`，`packages/ui/src/components/CrossfadeSwitch.tsx:49`、`:61`、`:157`，`plugins/safe/src/ui/SafeModule.tsx:85`、`:96`、`:111`、`:189`、`:217`，`plugins/safe/src/ui/PersonalWorkspace.tsx:143`，`plugins/safe/test/personal-workspace.test.tsx:316`。 |
| 5，Safe 删除行回弹及重读失败 | **回弹闭环，失败提示局部未闭环。** 成功回执立即从目录移除条目或账号。离场只借用原行，移除快照后旧行不会从旧目录复现，跨该删除回执的旧读也无法覆盖新目录。失败重读保持删除结果。账号列表的窄屏提示缺口见下方 P2。见 `plugins/safe/src/ui/PersonalWorkspace.tsx:124`、`:187`、`:257`、`:294`，`plugins/safe/test/personal-workspace.test.tsx:265`。 |
| 6，Safe 慢读中止后卡忙态 | **已闭环。** 详情变为不活动时断开当前 controller、立即清忙。旧请求退出只允许其仍为当前请求时更新忙态，迟到密码也经过 AbortSignal。固定测试含编辑和删除弹窗两条路径。见 `plugins/safe/src/ui/PersonalWorkspace.tsx:603`、`:614`、`:638`、`:675`，`plugins/safe/test/personal-workspace.test.tsx:290`。 |
| 7，Mail 700px 容器 | **已闭环。** 阅读区测量命名容器 `.hu-mail-workspace`，以 700px 为分界，与同容器的 CSS 等值。测量通过新增的选填容器选择器进入共享原语，既有调用方继续自测量。见 `plugins/mail/src/ui/MailModule.tsx:1103`、`plugins/mail/src/ui/mail.css:4`、`:962`、`:969`，`packages/ui/src/components/MasterDetailPane.tsx:111`，`plugins/mail/test/motion-adoption.test.tsx:151`。 |
| 8，Mail 草稿附件直接移除 | **已闭环。** 可见按钮直接发出带草稿 revision 的移除请求，有成功回执才用原位快照收缩。失败继续保留附件，离场项按 digest 单独释放。见 `plugins/mail/src/ui/MailComposer.tsx:281`、`:360`、`:619`。 |
| 9，Ledger 窄屏筛选 | **已闭环。** 窄屏打开时复制当前条件，只有应用调用设置筛选、页码及行选择的路径。取消、Esc、遮罩共用清除弹窗草稿的入口。宽屏常显选择器保留即时行为。见 `plugins/ledger/src/ui/Records.tsx:95`、`:99`、`:110`、`:121`、`:129`、`:501`，`plugins/ledger/test/motion-adoption.test.tsx:347`。 |
| 10，Ledger 保存映射、返回及取消失败 | **原触发场景已闭环。** 保存映射时在同一个账本改写中，以旧预览、旧账本和旧映射版本为依据，合并全部行级覆盖并产生新预览。向导保留合法选择，往返来源和核对只切步，取消只有收到回执才关闭，重试已取消的 ID 可重获成功。另有替换预览失败时丢失原核对的相邻路径。见 `plugins/ledger/src/engine/imports.ts:269`、`:285`、`:349`，`plugins/ledger/src/ui/ImportWizard.tsx:44`、`:53`、`:129`、`:371`，`plugins/ledger/test/import-engine.test.ts:181`、`plugins/ledger/test/motion-adoption.test.tsx:289`、`:318`。 |

1. **P2 · Safe 窄屏账号删除后的重读失败缺少可见反馈和就地重试。** 删除账号成功后保持在账号列表，自动读失败时设置的 `loadError` 只由外层条目目录渲染。在外层推入态，提示和「重新读取」跟着目录立即变为 inert 和 aria-hidden，用户要返回条目目录才看到它。账号列表及数量已正确更新。应让当前可操作区域显示失败和重读入口。见 `plugins/safe/src/ui/PersonalWorkspace.tsx:136`、`:279`、`:294`、`:366`、`:437`、`:456`，`packages/ui/src/components/MasterDetailPane.tsx:249`。
2. **P2 · Ledger 更换来源时，新预览失败会销毁已经核对的原账单。** 先核对若干行，回文件步骤选择可读但无法解析的文件。点「更换来源并预览」先取消原服务端计划、清掉原预览和勾选，才请求解析新文件。解析或请求失败后留在来源页，依赖原预览的「返回核对」已经消失。新来源通过校验前应保留原账单与核对。见 `plugins/ledger/src/ui/ImportWizard.tsx:67`、`:83`、`:371`，`plugins/ledger/src/engine/imports.ts:226`、`:232`、`:285`。

### 项目规范轴 · 共享原语与清理

- **Safe CSS。** 旧的 `safe-workspace` 命名已去掉，仍保留 inline-size containment。固定树无同名容器查询。见 `plugins/safe/src/ui/safe.css:35`。
- **共享调用方。** 渐变活动态以独立 context 传递，不改变 pane key、200ms 计时、已有 hidden/inert 样式，新增 hook 只有 Safe 消费。MasterDetail 保持旧调用方的默认观测位置、布局和回焦逻辑。SwipeActionRow 仍以原根 DOM 接收样式、测试标记和行属性，揭示与右滑手势仍由原滚动节点拥有。CollapsibleRow 接管同一收缩时长、完成回调和减少动效落位，收起中的行同步变为 inert。已回查 Inbox 和 Safe 调用、Mail 新的原生列表项，以及共用样式。静态未见破坏其他调用方的确定性回归。见 `packages/ui/src/components/CrossfadeSwitch.tsx:126`、`:157`，`packages/ui/src/components/MasterDetailPane.tsx:111`，`packages/ui/src/components/SwipeActionRow.tsx:117`、`:192`，`packages/ui/src/components/CollapsibleRow.tsx:19`、`:53`，`packages/ui/src/styles/components/swipe-row.css:7`，`plugins/inbox/src/ui/InboxModule.tsx:373`。
- **状态归属。** 这一轮使用共享测量、收缩和活动态机制，业务删除、映射及锁定仍由对应模块处理。没发现新增旧格式旁路。上面两项分别涉及活动页面上的失败反馈及换源时的预览状态交接。

## 三、mo10 SSH、HomeCLI 与系统页

依据固定树中的工作台规格 01/03/05/06/07/09/11/13/14/15、票据 10 和 v2 确认。票据的 `evidences/10-ssh-homecli-system.md:3` 在目标仍标「未验证」。实施回执另记录 7 组共 42 项定向单测及静态/单包检查通过，产品 E2E 尚未运行。外壳跨模块终端保活与旧通知 CSS 已由 Lead 派给 t26c，此处未计为发现。[规格](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md) · [票据](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/10-ssh-homecli-system.md) · [验收记录](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/10-ssh-homecli-system.md) · [v2 确认](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype-review.md)

### 规格轴 · P1

1. **P1 · Versioning 07 · 旧确认可清除后来替换的 Git 凭据。** 打开「清除认证」，另一窗口为同一个远端更换凭据。弹窗只保存布尔值，危险动作从点击当下的查询读取 `current.revision`。若查询已刷新，旧确认直接提交新版本。若首次点击时查询尚旧，Engine 返回版本冲突，`useCall` 刷新后弹窗仍可再点，下一次提交同样使用新版本。Engine 的 revision 校验会认可这个新版本，用户因此可能删除刚写入的有效凭据。打开确认时应固定 remote 和 revision，目标变化后让用户关闭、重新核对及确认。见 `plugins/versioning/src/ui/sync/GitAuthPanel.tsx:14`、`:17`、`:19`、`:65`、`:86`，`plugins/versioning/src/ui/useCall.ts:9`、`:15`，`plugins/versioning/src/engine/remote-auth.ts:133`、`:145`。

### 规格轴 · P2

2. **P2 · 05 · 新建 SSH 主机、转发和 HomeCLI 表单关闭后丢草稿，网关筛选等弹窗缺遮罩取消。** SSH 主机、转发以及 HomeCLI Space 和环境的关闭路径清空父层表单选择或卸载拥有字段值的表单，重开得到初始值。HC 机器表单的目标和名称为未受控输入，`Dialog` 退出后移除其 DOM，重开也丢失。上述新增入口及网关工具筛选未开启 `dismissOnBackdrop`，共享 Dialog 默认关闭该行为。网关筛选的「应用」和 Esc 已正确分开。把非敏感草稿保存在表单生命周期之外，并对 05 的入口启用遮罩关闭。见 `plugins/ssh/src/ui/SshModule.tsx:941`、`HostEditorDialog.tsx:689`、`ForwardingPanel.tsx:78`、`:105`、`:404`（后三者同目录），`plugins/homecli/src/ui/HomecliModule.tsx:1118`、`:1575`、`:1599`、`HcMachinesDialog.tsx:319`、`:379`、`AgentEnvironmentSettings.tsx:103`、`:140`（后两文件同目录），`packages/workbench/src/gateway/ToolPolicyCatalog.tsx:55`、`:65`，`packages/ui/src/components/Dialog.tsx:37`、`:101`、`:147`、`:168`。
3. **P2 · 09 · 分类栏与结果没有共用滑动进度，SSH 批次还显示筛选以外的结果。** SSH 传输、HomeCLI 历史、插件状态均只传 `SwipeCategoryBar` 的栏参数，结果在栏外独立刷新。拖动过程中只有指示条在移动。SSH 另外始终渲染全部批次及其子任务，选择失败分类时仍能看见已完成的批次子项，点击此项会查找一个已被筛掉的目标行。解决共享进度及批次与明细的一致性时仍应保持单列表的真实查询边界。见 `packages/ui/src/components/SwipeCategoryBar.tsx:19`、`:105`、`:309`，`plugins/ssh/src/ui/TransferCenter.tsx:105`、`:113`、`:127`、`:136`，`plugins/homecli/src/ui/history/HistoryFilters.tsx:12`、`HistoryPanel.tsx:58`（同目录），`packages/workbench/src/plugins/PluginCenterModule.tsx:254`。
4. **P2 · Versioning 07 · 上一冲突会话的过期提示禁用了新会话的删除提交。** A 提交返回 `VERSION_CONFLICT` 后，状态保存 `stale`。查询切到 B 时按会话 ID 重置路径、内容决策和删除弹窗，但没有重置错误。重新做完 B 的选择后，删除确认仍显示 A 的错误并禁用提交。按同步页返回再进入也保留该实例。应将错误与发出请求的会话 ID 一起保存，只显示或应用于同一会话。见 `plugins/versioning/src/ui/VersioningModule.tsx:63`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:44`、`:92`、`:104`、`:170`、`:182`。
5. **P2 · 01/15 · SSH 主机或发现卡片消失后，窄屏返回没有对应的相邻项回焦。** 两处都按查询结果派生 `open`。远端或另一窗口刷新让选中对象消失时，原触发行不可用，两处均未传 `resolveReturnFocus`，落入共享原语「从头找首个可聚焦元素」的回退。实际优先跳到目录表单或搜索/安装工具栏。应由调用方按原位置选择同组相邻对象或对应新建入口。见 `plugins/ssh/src/ui/SshModule.tsx:547`、`:551`，`packages/workbench/src/plugins/DiscoverPanel.tsx:184`、`:224`，`packages/ui/src/components/MasterDetailPane.tsx:125`。
6. **P2 · 插件中心 07 · 卸载请求进行中仍可取消、改选擦除数据和再次提交。** 新确认补了取消焦点。危险按钮直接发写入，整个卸载流程没有设置 pending、禁用确认、冻结擦除选项或阻止关闭。连续点击可送出多次实际卸载请求，第一次尚未返回时也能改选擦除再发第二次。此缺口基线已有，固定候选仍不满足 07 的忙碌防重入约定。见 `packages/workbench/src/plugins/PluginCenterModule.tsx:400`、`:408`、`:414`、`:421`、`:437`。
7. **P2 · 通知 07/13 例外 · 清已读会替换整份列表，未读行也被重新挂载。** 成功后只增加整个通知区域的渐变 key。旧列表整体淡出，新列表整体淡入，已清记录没有行高收缩，留下的未读节点也换了外层 key。规格为通知清除规定了免确认的行高收起；应按成功回执收起被清掉的行并维持未读行的节点身份。见 `packages/workbench/src/notifications/NotificationBell.tsx:51`、`:66`、`:142`，工作台动效规格第 53 行。

### 项目规范轴 · P2 与覆盖

8. **P2 · 固定候选仍有旧交互断言，妨碍整合验收。** SSH 快捷文本确认在独立 Dialog，旧 E2E 仍在编辑区查确认按钮。HomeCLI 历史旧断言查 `group` 下的 `button`，现用 `tablist/tab`。MCP 旧 E2E 在点「应用」前要求计数变化，邀请旧辅助函数在第一击后立刻取链接。四条漂移与 t264 回执相符，属于待整合的测试更新。见 `tests/e2e/ssh/shortcuts.spec.ts:281`、`tests/e2e/agents/homecli-machines.spec.ts:224`、`tests/e2e/workflows/mcp-aggregation.spec.ts:189`、`:878`，`tests/e2e/ssh/workbench.ts:16`。

| 模块 | 已核对的其余行为与固定对象证据 |
| --- | --- |
| SSH | 主机目录共享主从原语，保留目录及详情的身份，回焦例外见第 5 项。连接右侧工具渐变位于 PTY 网格之外，左侧抽屉走共享原生互斥。转发表单居中，密钥和转发按版本提交，已知主机按完整指纹与路由范围移除，快捷文本冻结库 revision，高亮删除在设置草稿中确认并收行。主机导入 StepFlow 返回选文件时保留文件和勾选，提交由同步锁防重复。五处排序的 drag、方向键、上下移共用业务 ID 变更入口，主机排序约束同组及同置顶状态。见 `plugins/ssh/src/ui/ConnectionWorkspace.tsx:351`、`:414`，`SshModule.tsx:547`、`:856`，`KeyLibraryPanel.tsx:126`、`KnownHostsPanel.tsx:30`、`ForwardingPanel.tsx:243`、`ShortcutPanel.tsx:173`、`TerminalHighlightSettings.tsx:22`、`HostImportDialog.tsx:181`、`:249`，`HostDirectory.tsx:170`、`:279`、`WorkspaceLibrary.tsx:501`、`MonitorDashboard.tsx:130`（其余文件同目录）。 |
| HomeCLI | Space、机器、环境用共享居中 Dialog，机器、Space、审查意见删除均有取消初焦。环境按 ID 和 revision 等成功回执后收行。当前布局内已访问终端标签使用同一个 keyed WorkspaceCanvas，非活动分栏隐藏并保持挂载。目标机画布也保留已访问分栏，常规标签切换不走渐变。见 `plugins/homecli/src/ui/HomecliModule.tsx:250`、`:1431`、`:1521`、`HcMachinesDialog.tsx:465`、`ReviewPanel.tsx:330`、`AgentEnvironmentSettings.tsx:37`、`:70`、`:111`、`TargetWorkspaceCanvas.tsx:346`、`:469`、`WorkspaceCanvas.tsx:231`、`:501`（其余文件同目录）。 |
| Versioning | 历史、Git、同步与冲突使用已访问的 keyed pane，可返回历史及同一会话的编辑草稿。缺失一侧的整文件选择显式写作删除，提交前列出路径并聚焦取消。认证清除和新会话恢复见第 1、4 项。见 `plugins/versioning/src/ui/VersioningModule.tsx:40`、`:63`，`plugins/versioning/src/ui/conflicts/ConflictView.tsx:85`、`:162`、`:170`、`:228`。 |
| 插件中心、网关、设置与通知 | 发现→详情保留搜索和目录，安装仍经过权限确认。插件分区、网关主分类/MCP 分类、已访问设置页用共享渐变。网关工具筛选应用后生效，Web 邀请点确认才写入，邀请/令牌撤销、审计清空、MCP 认证移除和设置清除索引均有确认；SSH 管理授权失败或取消保留，回执成功才收行。通知、SSH 左侧抽屉与工作台导航共用互斥，同模块设置切页保留已访问页草稿。见 `packages/workbench/src/plugins/DiscoverPanel.tsx:184`、`:228`，`PluginCenterModule.tsx:147`（同目录），`packages/workbench/src/gateway/GatewayModule.tsx:241`、`:538`、`McpSourcesPanel.tsx:334`、`:444`、`ToolPolicyCatalog.tsx:65`、`WebSharePanel.tsx:87`、`:234`、`:269`、`SshHostGrants.tsx:201`、`:244`（其余文件同目录），`packages/workbench/src/settings/SettingsModule.tsx:25`、`:70`、`StoragePage.tsx:228`（同目录），`packages/workbench/src/notifications/NotificationBell.tsx:109`、`packages/ui/src/components/SlideDrawer.tsx:99`。 |

除上述行为和验收差距外，已读改动采用了共享原语。SSH 左抽屉的旧遮罩和位置逻辑、目录旧拖放及覆盖式通知入口已替换。新增样式位于既有层，未见新增硬编码颜色或另起一套过渡手势。五处排序和两套终端画布的真实布局证据留待浏览器。

## 待真实浏览器和宿主验证

- **mo09。** 在 Electron 和独立 Web 按帧查看 Safe 的 200ms 离场，覆盖快返、锁失败后重试、外部锁、减少动效中途启用及延迟显示/复制。核对 DOM、剪贴板结果和有效会话回执。删除条目或账号后模拟旧读迟到、重读失败、窄屏重试及连续删除。Mail 走 699/700px 及 919/920px 容器、反复调整宽度、附件直接移除/连续移除与焦点。Ledger 在保留页码和行选中时分别取消、Esc、点遮罩，记录零应用；导入覆盖已核对两行后保存映射、往返、取消请求失败重试和新预览解析失败。入口为 `tests/e2e/workflows/safe-tags.spec.ts`、`mail.spec.ts`、`ledger.spec.ts`（后三者同目录）。
- **mo10。** `tests/e2e/ssh/lifecycle.spec.ts:336` 验证宽窄往返、目录滚动和焦点恢复、右侧工具切换终端 DOM。补五处排序在触屏长按、鼠标和键盘的实际持久顺序，以及传输批次筛选、导入两步、删除回执与拒绝。 `tests/e2e/agents/homecli-terminal-canvas.spec.ts:101` 验证四标签及目标机实机，记录 PTY 实例、会话身份、输入、选区和尺寸。 `tests/e2e/workflows/write-and-restore.spec.ts:27` 加测两个窗口的认证替换和冲突会话变更。 `tests/e2e/shell.spec.ts:1008`、`:1214` 覆盖真实抽屉互斥、回焦、邀请取消零写入、已访问设置页返回；补插件详情目标消失、通知保留未读节点及网关筛选遮罩取消。按设计协议补浏览器布局、触控、正常/减少动效和性能轨迹。
- **后端宿主。** 串行复核慢会话预检期间一次任务由未就绪变为可做时的冻结结果，及普通批量清边后的继续确认。真实回收站和远端 Core 分别验证每个副作用是否仍受原对象 revision 和绑定约束。T2/T3 故障注入留给证明闭合与整合验收。

三组 `git diff --check` 均通过。本轮未运行单测、E2E、浏览器、构建、类型检查、lint 或形式化检查，未派发子 Agent。前端规范轴使用 `zh-modern-web-guidance` 的 search/retrieve 核对对话框焦点与关闭、DOM 状态保留、容器布局及表单往返。唯一交付写入为本回执。

## Lead 验收

- 2026-12-02 17:28 Lead 核对：三组审查全部采纳：
  1. 后端 2 项 P2：立即派发 `codex-be-p2` 在 `main` 闭合修复；
  2. `mo09` 2 项 P2：立即派发 `codex-mo09-p2` 在 `wave-motion-adopt` 闭合修复，完成后即可合入 `main`；
  3. `mo10` 1 P1 + 7 P2：待 `t26c` 在 `wave-motion` 完成当前提交并同步 `main`（含 `CollapsibleRow`）后，一轮集中闭合修复。回收 `t26b`。
