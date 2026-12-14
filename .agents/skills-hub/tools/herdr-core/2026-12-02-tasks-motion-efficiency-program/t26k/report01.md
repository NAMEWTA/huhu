# Task 01 · mo08 与 mo10 固定提交复审

- 状态 **复审完成，候选仍存缺口**。12 项清单中 9 项已闭环、3 项仍存缺口。另在已闭环的冲突错误路径旁发现迟到成功回执问题。合计发现 4 项 P2，未发现新的 P0 或 P1。建议修复这 4 项后复审。
- 基线 `825cd5eb9d08b047e283057e827a021991746632`，目标 `8367b52c90939b8d0ca62ceb7b672c4616602ea9`。直接父链为 `825cd5eb → 874ccde9 → 8367b52c`，共 46 个差异文件。代码、规格和行号均取自固定 Git 对象，以下行号默认为目标提交。
- 契约来自目标树中的工作台动效规格 01、03、05、07、09、13、15 及一致性条款，08、10 票据和 v2 确认。前置发现及交付范围以派发引用的回执定位。[规格](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md) · [v2 确认](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype-review.md) · [前置 mo08 审查](../t261/report03.md) · [mo10 外壳回执](../t264/report01.md) · [前置 mo10 审查](../t26b/report01.md) · [修复回执一](../t26c/report01.md) · [修复回执二](../t26c/report02.md)

## 规格轴 · 发现

### R1 · P2 · 终端后台标签的原生弹窗仍可阻塞新模块

在 SSH 打开「传输中心」或「新建主机」，通过已存在的系统自动化通知切到自动化页。通知由桌面主进程发送点击事件，渲染端直接走 `openModule`。SSH 标签仍开着，因此整个模块继续挂载。传输中心和主机编辑的可见状态没有接受 `active` 门控，原生 `Dialog` 仍保持 `showModal()` 打开的状态。SSH 的主机密钥及交互认证提示已经使用 `active` 门控，形成可复用的现有边界。

原生模态会越过祖先的 `inert`。正常转场时旧弹窗仍在顶层。终端面板随后进入 `display: none`，原生模态仍可阻塞文档，用户会看到已切换的新页却无法操作。减少动效直接进入隐藏态，同样缺少关闭动作。把终端画布的挂载寿命与可阻塞外壳的弹窗状态关联到各自的所有者，切走时让旧模块退出模态状态，并验证返回时的草稿和 PTY 节点。

证据见 `apps/desktop/src/main/index.ts:464`、`apps/desktop/src/renderer/workbench.tsx:145`、`apps/desktop/src/renderer/workbench.tsx:283`、`packages/workbench/src/shell/AppShell.tsx:229`、`plugins/ssh/src/ui/SshModule.tsx:773`、`plugins/ssh/src/ui/SshModule.tsx:901`、`plugins/ssh/src/ui/SshModule.tsx:953`、`packages/ui/src/components/Dialog.tsx:70`、`packages/ui/src/components/Dialog.tsx:98`、`packages/ui/src/components/CrossfadeSwitch.tsx:126`、`packages/ui/src/styles/components/overlays.css:284`。这是固定源码和平台规则推出的路径，浏览器表现尚未执行验证。[HTML 模态与惰性子树](https://html.spec.whatwg.org/multipage/interaction.html#modal-dialogs-and-inert-subtrees) · [CSS 顶层样式](https://drafts.csswg.org/css-position-4/#top-layer-styling)

### R2 · P2 · HomeCLI 确定分类时丢掉正在移动的历史列表

目标机历史在「全部」已有结果时拖向某提供方，拖动中可以看到从「全部」结果投影出的该提供方记录。松手提交后，`provider` 立即参与新的 `catalogScope`，现有结果随即失配，副作用又清空唯一一份目录。查询未回时，仍在移动的「全部」面板和刚才已预览的目标面板都换成占位提示。源列表和下划线未能一起完成吸附。相邻的本机路径从第二页切提供方时也会换掉离场内容，已离场类别固定按第 1 页 `offset: 0` 读缓存。应让离场层保留原页数据，对已读取且范围吻合的目标面板延续预览，继续只在确认分类后发起查询。

证据见 `plugins/homecli/src/ui/TargetHistory.tsx:29`、`plugins/homecli/src/ui/TargetHistory.tsx:44`、`plugins/homecli/src/ui/TargetHistory.tsx:81`、`plugins/homecli/src/ui/TargetHistory.tsx:178`、`plugins/homecli/src/ui/history/HistoryPanel.tsx:58`、`plugins/homecli/src/ui/history/HistoryPanel.tsx:82`、`plugins/homecli/src/ui/history/HistoryPanel.tsx:213`、`packages/ui/src/components/SwipeCategoryBar.tsx:105`、`packages/ui/src/components/SwipeCategoryBar.tsx:245`、`packages/ui/src/components/SwipeCategoryBar.tsx:256`。现有测试观察拖动中预览、提交后请求和 Tab 状态，未覆盖吸附期间延迟回执或离场分页内容。见 `plugins/homecli/test/workbench-motion.test.tsx:173`、`plugins/homecli/test/workbench-motion.test.tsx:192`。

### R3 · P2 · SSH 邻项移组后仍会收到原分组的返回焦点

窄屏使用「全部分组」，从分组甲的 A 打开详情。另一窗口把原邻项 B 移到分组乙，随后移除 A。打开时保存的候选只有主机 ID，回焦时又从整个目录收集按钮。B 仍可见，所以会优先收到焦点，即使甲还有一个位置稍远的 C。规格 01 要求同组相邻行或回退入口。回焦时应根据当前目录校验候选仍在原分组，再按原位置选择有效邻项。

证据见 `plugins/ssh/src/ui/HostDirectory.tsx:75`、`plugins/ssh/src/ui/HostDirectory.tsx:84`、`plugins/ssh/src/ui/HostDirectory.tsx:339`、`plugins/ssh/src/ui/SshModule.tsx:553`、`plugins/ssh/src/ui/SshModule.tsx:569`、`packages/ui/src/components/MasterDetailPane.tsx:125`。现有测试覆盖原行、删除后同组邻项和空组搜索回退，未改变邻项分组。见 `plugins/ssh/test/host-sidebar.test.tsx:173`。

### R4 · P2 · 会话 A 的迟到成功回执会清空会话 B 已完成的选择

A 提交成功后，`useCall` 等待 Vault 查询失效和重新读取才把结果交回界面。冲突列表可先更新为 B，其他查询仍未返回。B 的文件与整文件、区块选择控件可以操作。A 的成功回执随后无条件清空路径选择和所有决策，用户需要重做 B 的选择。取消 A 的成功分支也无条件重置这些状态。消息已按会话过滤，成功回执触发的本地重置仍需按发起会话归属处理。该重置逻辑在基线已存在，本次修复闭合的是旧错误和过期提示。

证据见 `plugins/versioning/src/ui/useCall.ts:9`、`plugins/versioning/src/ui/VersioningModule.tsx:63`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:44`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:93`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:110`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:139`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:228`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:290`。现有回归只以拒绝结束 A 的请求，且在 A 完成后才对 B 选择。见 `plugins/versioning/test/workbench-motion.test.tsx:156`。基线重置分支见 `825cd5eb:plugins/versioning/src/ui/conflicts/ConflictView.tsx:92`。

## 规格轴 · 逐项复核

| 清单项 | 结论与目标证据 |
| --- | --- |
| mo08 1 · 档案删除确认绑定身份和版本 | **已闭环。** 列表行和详情都在打开确认时固定路径与 `deletionRevision`。能力要求提交 `expectedVersion`。目录指纹包含设备、inode、元数据和子树修订，Vault 在写入保留区内校验，回收站宿主在调用系统动作前再校验。需要永久删除时同时校验同一版本和拒收票据。缺版本、同路径替换、空目录和附件修订有测试断言。见 `packages/contracts/src/archives.ts:66`、`plugins/notes/src/ui/archives/ArchivesViews.tsx:240`、`plugins/notes/src/ui/archives/ArchivesViews.tsx:475`、`plugins/notes/src/ui/archives/ArchivesViews.tsx:664`、`plugins/notes/src/engine/archives/capabilities.ts:111`、`plugins/notes/src/engine/archives/capabilities.ts:185`、`plugins/notes/src/engine/archives/service.ts:298`、`packages/vault/src/system-deletion.ts:33`、`packages/vault/src/system-deletion.ts:67`、`apps/desktop/src/main/engine-supervisor.ts:225`、`apps/engine/src/boot.ts:214`、`apps/engine/test/engine.test.ts:401`、`plugins/notes/test/archives.test.ts:262`。 |
| mo08 2 · 先收到刷新事件仍收行回焦 | **已闭环。** 提交前保留原位置的惰性快照。成功回执才触发 `SwipeActionRow` 收缩，并按同一路径与版本压住旧查询中的原行。拒收或出错时释放未收缩快照。动画和原生确认框关闭后，焦点交给下一行、上一行或搜索。测试显式把事件刷新放在回执之前，并分别释放收缩和弹窗退出。见 `plugins/notes/src/engine/archives/service.ts:283`、`packages/workbench/src/engine-client/query.ts:17`、`plugins/notes/src/ui/archives/ArchivesViews.tsx:141`、`plugins/notes/src/ui/archives/ArchivesViews.tsx:225`、`plugins/notes/src/ui/archives/ArchivesViews.tsx:262`、`packages/workbench/src/resources/SystemDeleteDialog.tsx:50`、`packages/workbench/src/resources/SystemDeleteDialog.tsx:87`、`plugins/notes/test/archive-browser.test.tsx:345`。 |
| mo08 3 · 文档类检索按真实查询视图渐变 | **已闭环。** 选择器与已提交请求分开，`active.view` 区分 Raw、Wiki、记忆、自动及会话。共享原语以 200ms 同步渐变，查询键与取消信号隔离迟到结果，策略撤销或 Engine 关闭后切换结果树 key 并清空旧层。见 `plugins/notes/src/ui/KnowledgeSearch.tsx:88`、`plugins/notes/src/ui/KnowledgeSearch.tsx:115`、`plugins/notes/src/ui/KnowledgeSearch.tsx:242`、`plugins/notes/src/ui/KnowledgeSearch.tsx:307`、`packages/workbench/src/engine-client/react.tsx:105`、`packages/ui/src/components/CrossfadeSwitch.tsx:109`、`packages/ui/src/components/motion.tsx:20`、`plugins/notes/test/crossfade-views.test.tsx:231`。 |
| mo10 外壳 1 · SSH、HomeCLI 生命周期及 Safe 常驻限制 | **仍存缺口，见 R1。** 打开的 SSH、HomeCLI 标签用稳定 pane key 跨设置和同级切换保留。标签关闭时 `OpenTerminalTab` 直接撤下终端子树，Vault ID 或 Engine 就绪边界变化后立即卸载旧实例。Safe 仅在激活时进入常规 pane 集合，退出后只剩共享原语的短暂离场层，随后卸载。单测检查常规跨页 DOM、关闭时机、旧 Vault 实例释放及 Safe 离场。后台终端弹窗仍能阻塞目的页。见 `packages/workbench/src/shell/AppShell.tsx:64`、`packages/workbench/src/shell/AppShell.tsx:229`、`packages/workbench/src/shell/AppShell.tsx:498`、`packages/ui/src/components/CrossfadeSwitch.tsx:126`、`packages/workbench/test/app-shell-motion.test.tsx:251`、`packages/workbench/test/app-shell-motion.test.tsx:305`。 |
| mo10 外壳 2 · 通知旧 CSS | **已闭环。** 固定差异删除旧 `.shell-notification-popover` 的常规、窄屏及顶层规则、旧页脚样式和重复登记。目标树在 `packages`、`scripts` 和 `tests` 中无这两个旧类名的引用，抽屉和在用的行样式仍有对应实现。见 `825cd5eb:packages/workbench/src/shell/shell.css:1245`、`825cd5eb:packages/workbench/src/shell/shell.css:3423`、`packages/workbench/src/shell/shell.css:1245`、`scripts/css-duplicates-baseline.json:86`、`packages/workbench/src/notifications/NotificationBell.tsx:109`、`tests/e2e/shell.spec.ts:1231`。 |
| mo10 1 · Git 认证清除 | **已闭环。** 打开时保存远端和修订，写入只使用该快照。远端变化、修订刷新或 Engine 版本冲突后旧确认无法再提交，需要关闭重开。Engine 校验目标远端和凭据修订。见 `plugins/versioning/src/ui/sync/GitAuthPanel.tsx:16`、`plugins/versioning/src/ui/sync/GitAuthPanel.tsx:28`、`plugins/versioning/src/ui/sync/GitAuthPanel.tsx:76`、`plugins/versioning/src/ui/sync/GitAuthPanel.tsx:98`、`plugins/versioning/src/engine/sync.ts:347`、`plugins/versioning/src/engine/remote-auth.ts:133`、`plugins/versioning/test/workbench-motion.test.tsx:131`。 |
| mo10 2 · 05 非敏感新建草稿和遮罩取消 | **已闭环。** SSH 主机和转发、HomeCLI Space、机器和启动环境在表单外保留非敏感字段，新建支持遮罩取消。主机凭据与钥匙选项独立于草稿，机器关闭会清空可能含凭据的自定义命令及交互重试数据，环境保护变量保留名称并清空值。网关工具策略筛选用独立草稿，关闭、Esc 及遮罩只丢弃草稿，「应用」才生效。见 `plugins/ssh/src/ui/HostEditorDialog.tsx:141`、`plugins/ssh/src/ui/HostEditorDialog.tsx:713`、`plugins/ssh/src/ui/SshModule.tsx:953`、`plugins/ssh/src/ui/ForwardingPanel.tsx:83`、`plugins/ssh/src/ui/ForwardingPanel.tsx:115`、`plugins/ssh/src/ui/ForwardingPanel.tsx:419`、`plugins/homecli/src/ui/HomecliModule.tsx:123`、`plugins/homecli/src/ui/HomecliModule.tsx:1585`、`plugins/homecli/src/ui/HcMachinesDialog.tsx:130`、`plugins/homecli/src/ui/HcMachinesDialog.tsx:334`、`plugins/homecli/src/ui/AgentEnvironmentSettings.tsx:160`、`plugins/homecli/src/ui/AgentEnvironmentSettings.tsx:199`、`packages/workbench/src/gateway/ToolPolicyCatalog.tsx:55`。 |
| mo10 3 · 09 分类进度及 SSH 批次筛选 | **仍存缺口，见 R2。** 三处已接入 `renderPanel`，下划线和内容轨道使用同一进度。SSH 批次只列当前类别的子项，批次无匹配子项时隐藏，子项回焦在当前 tabpanel 查找详情。插件中心以对应筛选生成列表。HomeCLI 提交类别后的数据交接仍会替换吸附中的真实内容。见 `packages/ui/src/components/SwipeCategoryBar.tsx:87`、`plugins/ssh/src/ui/TransferCenter.tsx:101`、`plugins/ssh/src/ui/TransferCenter.tsx:124`、`plugins/ssh/src/ui/TransferCenter.tsx:187`、`plugins/ssh/test/ssh-panels.test.tsx:113`、`packages/workbench/src/plugins/PluginCenterModule.tsx:113`、`packages/workbench/src/plugins/PluginCenterModule.tsx:151`、`plugins/homecli/src/ui/history/HistoryFilters.tsx:19`。 |
| mo10 4 · 冲突会话的过期及错误消息 | **已闭环。** 旧会话 ID 随错误保存，当前 B 的横幅、删除确认及禁用条件只读取 B 的消息。现有用例分别覆盖 A 的迟到版本冲突与普通错误后，B 可以确认并发送自己的 ID。成功分支的独立状态问题见 R4。见 `plugins/versioning/src/ui/conflicts/ConflictView.tsx:32`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:44`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:105`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:164`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:172`、`plugins/versioning/test/workbench-motion.test.tsx:156`。 |
| mo10 5 · 窄屏返回和消失对象的回焦 | **仍存缺口，见 R3。** SSH 与发现页均已传入 `resolveReturnFocus`。原触发按钮可用时由共享原语优先恢复，缺席时走就近候选和搜索回退。发现页的这三条路径有现有断言。SSH 尚未按最新分组校验回焦候选。见 `packages/ui/src/components/MasterDetailPane.tsx:125`、`plugins/ssh/src/ui/SshModule.tsx:553`、`packages/workbench/src/plugins/DiscoverPanel.tsx:82`、`packages/workbench/src/plugins/DiscoverPanel.tsx:243`、`packages/workbench/test/system-motion.test.tsx:164`。 |
| mo10 6 · 插件卸载防重入 | **已闭环。** 写入前同步加锁，确认、取消、关闭和擦除选项均在忙碌时冻结。失败保留原目标与错误，解锁后可修改选项并重试。见 `packages/workbench/src/plugins/PluginCenterModule.tsx:73`、`packages/workbench/src/plugins/PluginCenterModule.tsx:444`、`packages/ui/src/components/ui.tsx:18`、`packages/ui/src/components/Dialog.tsx:147`、`packages/workbench/test/system-motion.test.tsx:186`。 |

Safe 的常驻复核只确认保留面板的成员及卸载边界。固定树中 Safe 仍在卸载时根据 `lockOnLeave` 发起锁定，快速返回可能复用离场实例，这是前置 mo09 第 4 项已经报告的风险。该项属于另外的修复范围。见 `plugins/safe/src/ui/SafeModule.tsx:85`、`packages/ui/src/components/CrossfadeSwitch.tsx:61`。[前置记录](../t261/report03.md)

## 项目规范轴

**mo10 8 · 旧 E2E 断言同步，已闭环。** 逐份对照固定树中的定位器和产品入口。下面八个文件均已更新。邀请流程经「创建 Web 邀请」确认后才读链接。MCP 筛选验证应用前后的计数。另有 `tests/e2e/shell.spec.ts:1231` 随旧 CSS 删除一个已退役选择器的否定断言，仍保留实际抽屉互斥及 Esc 关闭断言。

| 固定目标文件 | 核对结果 |
| --- | --- |
| `tests/e2e/ssh/shortcuts.spec.ts:280` | 在独立删除 Dialog 内确认，等弹窗和编辑区关闭，再核对存储。对应 `plugins/ssh/src/ui/ShortcutPanel.tsx:274`。 |
| `tests/e2e/agents/homecli-machines.spec.ts:224` | 目标机历史用 `tablist/tab` 核对提供方条目。对应 `plugins/homecli/src/ui/history/HistoryFilters.tsx:19`。 |
| `tests/e2e/workflows/mcp-aggregation.spec.ts:189`、`tests/e2e/workflows/mcp-aggregation.spec.ts:882` | 来源和状态从「应用」提交。独立 Web 邀请先确认。 |
| `tests/e2e/ssh/workbench.ts:16` | 共享链接助手在邀请确认框内第二击后取链接。 |
| `tests/e2e/workflows/external-task-web.spec.ts:72` | 创建待办的 Web 工作台邀请先确认后取链接。 |
| `tests/e2e/workflows/gateway-package-boundaries.spec.ts:45` | 包边界场景的 Web 邀请先确认后取链接。 |
| `tests/e2e/workflows/ledger.spec.ts:43` | Ledger 的邀请助手先确认后取链接。 |
| `tests/e2e/workflows/web-share.spec.ts:262`、`tests/e2e/workflows/web-share.spec.ts:270` | 两份独立邀请都走确认，取回已有链接沿用原路径。 |

网关入口参照 `packages/workbench/src/gateway/ToolPolicyCatalog.tsx:55` 和 `packages/workbench/src/gateway/WebSharePanel.tsx:234`。按目标树检索上述旧交互和 `archives.delete` 的调用点。档案输入契约与仓库内列表、详情及 Engine 测试调用同批切换，未发现新加的兼容入口。转场、模态、回焦和行收缩沿用 `packages/ui`，该包在两个提交中没有差异。四项规格问题之外未发现独立的项目规范违规。

mo10 第 7 项「通知清已读逐行收起」依派发留给后续提交，固定目标仍在 `packages/workbench/src/notifications/NotificationBell.tsx:142` 走旧整列表渐变。本轮计数排除该项。

## 证据与未运行验证

- 本轮执行了提交对象、父链、固定差异、消费者与静态测试断言核对。`git diff --check 825cd5eb 8367b52c` 通过。前置回执记录两批定向单测分别 70/70、39/39，并记录类型及静态检查结果。上述数字为实施者回执，本轮只核对固定目标中的测试内容。
- 本轮未运行单测、Playwright E2E、浏览器、Electron、截图、类型检查、构建、打包或 lint。未修改代码、创建 worktree 或派发子 Agent。生产验证仍需覆盖真实回收站、PTY 输入/选区/尺寸、正常及减少动效，以及上述四个时序。档案列表现在同步读取每个候选档案的子树元数据，再执行搜索筛选。大量附件时的 Engine 延迟尚无本轮量测。见 `plugins/notes/src/engine/archives/service.ts:310`、`plugins/notes/src/engine/archives/service.ts:353`、`packages/vault/src/system-deletion.ts:40`。
- 通过 zh-modern-web-guidance 的 `search` 和 `retrieve` 辅助核对原生模态、视图 DOM、草稿和回焦。平台规则只用于解释固定代码的浏览器行为。

## Lead 验收

- 2026-12-02 18:06 Lead 核对：全部 0 P0 / 0 P1，接受 4 项 P2（`R1`–`R4`）。立即在 `wave-motion` 派发 `codex-motion-r1r4` 闭合全部 4 项后即合入 `main`；回收 `t26k`。
