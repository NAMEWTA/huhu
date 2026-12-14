# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t251
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report03.md
- 业务验收报告 — 无
- 执行结果 — done（只读复核完成，候选仍有阻塞）

## 成果与运行指针

**结论：仍有阻塞。** 范围固定为 `e1da6fd4c1acdbbbfb5fd732a1b1c5c39c9b5721..5eaadefcb199b92b013eca1f401d10e79619a70e`，78 个文件，新增 1,799 行、删除 491 行。范围覆盖 `b663c64a`（homecli）、`03aaf643`（任务草稿、窗控说明和共享对话框）、`fce20969`（SSH）、`db8d8e8c`（知识库）、`de596fae`（账本与自动化）、`fda78a39`（邮件）及 `73532800`（视觉夹具），在三个双亲合并中核对。行号按目标提交，其他任务留在工作树的改动不计入。原型与规格文件在该范围无变动。[上一轮回执](report02.md) · [规格 R1–R7](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md) · [确认原型](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype-review.md) · [t25g](../t25g/report01.md) · [t25j](../t25j/report01.md) · [t25k](../t25k/report01.md)

### 六项阻塞复核

1. **上一轮 #1，R5/R6 远端归属变更 — 仍有阻塞。** 复核 RPC 成功时新增了归属校验，已有用例覆盖这一分支。仍存在聚合清单已给出明确其他 Vault 归属、单独复核恰好超时或不可达的路径。构建 `live` 时丢掉否决事实，`missing` 把该进程当成普通缺项，`catch` 再把旧行和派生目录作为 offline 追加回去。已拿到的拒绝事实应直接终止保留，只有聚合清单确实缺项才走离线缓存。此外，已打开的流仍只在附着时核对身份。若归属变更应撤回既有访问，当前输入、输出与尺寸调整没有收到这一状态，清理附件 Map 也不关闭已建流。应把明确拒绝传到投影与既有授权的生命周期。定位 `plugins/homecli/src/engine/workbench-agents.ts:223–228,315–357`、`plugins/homecli/src/engine/terminal-bridge.ts:192–197,227–245,261–267`、`plugins/homecli/test/target-workspaces.test.ts:533–552`。
2. **上一轮 #5，R7 Esc 抢占 — 已解决（静态）。** 工作区 capture 识别原生 popover、回退菜单、模态对话框和编辑输入，交由内层处理。内层关闭后，下一次 Esc 可还原最大化或收窄窗抽屉。xterm 隐藏输入保留工作区行为。单测覆盖回退/模态/编辑输入与最大化，P05 新增窄窗原生菜单断言。定位 `plugins/ssh/src/ui/ConnectionWorkspace.tsx:125–139,276–289`、`plugins/ssh/test/connection-drawer.test.tsx:206–253`。运行和真实回焦待 Lead 核销。
3. **上一轮 #7，R3 时区刷新保草稿 — 已解决（静态）。** 首次失败显示重试，取得过有效区后即使后台刷新失败仍挂载同一个工作台，保留任务详情、表单和完成撤销窗口。页面按最近一次 Vault 全局区分组，继续显示失败。带最早派遣时间的 Agent 表单拦截未取得当前时区的保存，提醒和跟进仍走各自时区校验。新用例使用真实状态钩子检查草稿、撤销和不落盘。定位 `plugins/tasks/src/ui/TasksModule.tsx:19–37,199–210`、`plugins/tasks/src/ui/TaskEditor.tsx:130–141,200–207,431–443`、`plugins/tasks/test/tasks-module-time-zone.test.tsx:131–177`。
4. **上一轮 #8，R1 符号色与 §2.3 — 仍待实机验收，二号方案条件尚未成立。** 代码变更只有注释。透明方案已有聚焦/失焦选色，但模态打开时颜色仍不变。用当前 token 把 `overlay-scrim` 按 alpha 合到 `sidebar`，失焦浅色的 Claude、Apple、Notion 预估对比度分别为 2.19∶1、2.28∶1、2.52∶1（遮罩前 5.54∶1、5.57∶1、6.24∶1）。这是按源码颜色计算的风险证据，原生悬停与 DWM 实际合成由用户 Windows 实机确认。§2.1 的模态可辨性仍未签收。只有实机证实合成断层、不可辨符号或异常悬停，才按 §2.3 启用替代实现。版本注释只列「符号对比度异常」，规格条件还包括其余两种。定位 `apps/desktop/src/main/window-chrome.ts:15–29,61–83`、`packages/workbench/src/shell/shell.css:650–655,691`、`packages/ui/src/styles/components/overlays.css:250–253`、`packages/ui/src/styles/themes.generated.css:25–31,82,244–250,301,463–469,520`。3∶1 可作图标辨识参照，实际判定依据项目规格和平台行为。[W3C 非文本对比度说明](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
5. **上一轮新阻塞 #1，R7 文件会话解耦 — 原缺陷已解决，改绑后出现新的旧目标竞态。** 连接抽屉的文件会话只随连接代次建销，切换活动分栏只改绑 shell。文件会话 ID、已打开的文件面板和其进行中的文件工作不因此被清掉。新能力仅限桌面，拒绝独立和外部文件会话，要求 shell 正运行于同一主机和连接代次。已生成的目录跟随 token 在改绑时作废。仍需处理「改绑先到 Engine、旧分栏的 prepare 请求后到」的情况，见下。定位 `plugins/ssh/src/ui/FileWorkspace.tsx:54–105,134–141`、`plugins/ssh/src/engine/file-sessions.ts:196–240`、`plugins/ssh/src/engine/index.ts:1011–1015`、`plugins/ssh/src/engine/manager.ts:1649–1673`、`plugins/ssh/test/attached-files.test.tsx:74–127`。既有多主机工作区 `WorkspaceRunView.tsx:252–255` 仍按活动会话 remount，此次初审的同连接抽屉路径已解耦。
6. **上一轮新阻塞 #2，R6 派生保存回执 — 已解决（同一 Engine 且回执仍保留）。** 保存后先记录派生标识到持久 Space，原参数重试在派生项回收后仍返回同一现存 Space。新增断言同时验证只有一份记录。回执上限 32，仅驻留当前 Engine，超出窗口或重启后未承诺恢复。另有一个非阻塞的参数一致性缺口，见下。定位 `plugins/homecli/src/engine/workbench-agents.ts:385–410`、`plugins/homecli/test/target-workspaces.test.ts:506–517`。

### 两项非阻塞复核

- **R7 独立 Web 传输 — 已解决（连接抽屉）。** 抽屉传输页给出浏览器上传/下载入口说明，且不再挂载必被拒绝的桌面队列。文件页抽屉底栏同样隐藏桌面队列入口。原有全局状态栏及命令面板还可打开桌面队列，属于另外两个旧入口。定位 `plugins/ssh/src/ui/ConnectionWorkspace.tsx:433–443`、`plugins/ssh/test/connection-drawer.test.tsx:180–192`、`plugins/ssh/src/ui/SshModule.tsx:474,833–835`。
- **R7 无原生 Popover 时 Tab — 已解决（静态）。** 触发器收到 Tab 会关闭回退菜单，关闭不会取消浏览器导航。焦点离开触发器和菜单整体时 blur 也关闭。触发器与菜单内部转移保持打开。定位 `plugins/ssh/src/ui/FloatingMenu.tsx:185–235`。

### 新发现与视觉改动抽查

- **阻塞 · R7 · 在途目录准备可按新绑定 Shell 的相同局部修订号错误获批。** 触发条件是从活动分栏 A 的快照启动文件导航，切 B 的改绑先被 Engine 处理，两者均空闲且目录状态修订号相同。旧请求只携带文件会话 ID、路径和修订号。改绑保留会话 ID，旧请求到达后按当前 B 创建新 token，旧的 `binding.navigation` 清理对此无效。前端等待 RPC 时会重新启用 `mayFollowFile`，旧响应若在改绑成功后返回就可提交到 B。普通 SFTP 列表应照常完成，跟随授权应绑定发起时的具体 shell/绑定代次，并在准备及提交中一起校验。定位 `plugins/ssh/src/engine/capabilities.ts:1013–1045`、`plugins/ssh/src/engine/file-sessions.ts:197–240`、`plugins/ssh/src/ui/FileWorkspace.tsx:84–105,140`、`plugins/ssh/src/ui/FilesPanel.tsx:116–125,142–163`。
- **非阻塞 · R7 · 改绑失败后目录跟随静默不可用。** 改绑失败被吞掉且跟随开关继续因 shell 不匹配禁用。同一分栏的 effect 依赖不变，无法在该画面重试，需切到其他分栏再回来。建议显示与文件操作独立的跟随失败状态和重试，保留文件会话。定位 `plugins/ssh/src/ui/FileWorkspace.tsx:85–105,131–141`。
- **非阻塞 · R6 · 修改保存表单再提交也会命中旧回执。** 回执只比较 agent 与派生 ID。此前保存已落盘但响应丢失时，若用户改了名称或为无 cwd 的会话重新选目录，UI 会把原持久 Space 作为本次提交的结果。原参数重试应继续幂等，参数变化应显示已保存的名称和目录或返回冲突。定位 `plugins/homecli/src/engine/workbench-agents.ts:388–401`、`plugins/homecli/src/ui/HomecliModule.tsx:1598–1631`。
- **视觉与宿主抽查。** 删除对话框的取消键继续是初始焦点，永久删除有明确提示，运行确认与能力路径仍在。邮件抄送/密送只有未填时可收起，非空字段强制可见并保持草稿数据。SSH 新窗口仍经宿主交接，隐藏视图提前附着，IPC 确认后才打开测量并聚焦；H4.3 回放、WS 控制权、失败回退须看 E2E 结果。知识库主要调整筛选、正文滚动和空态，构建入口仍按 `writable` 授权渲染；编辑器整栏的 `overflow-x: hidden !important` 可能裁切没有自身滚动区的长内容，代码块/表格和窄窗仍待实测。账本与自动化改动复用原有表单/查询，抽看转账分类保全、记录列表的筛选和按钮入口。关键定位 `packages/workbench/src/resources/SystemDeleteDialog.tsx:69–105`、`plugins/mail/src/ui/MailComposer.tsx:117–121,541–545`、`plugins/ssh/src/ui/SshTerminalWindow.tsx:69–90`、`plugins/ssh/src/ui/SshWorkspaceWindow.tsx:54–82`、`plugins/notes/src/ui/KnowledgeWiki.tsx:344–365`、`plugins/notes/src/ui/notes.css:1435–1438,2087–2096`、`plugins/ledger/src/ui/RecordEditor.tsx:24–53`。
- **规范证据。** t25g 回执明确记录知识库视觉实施阶段没有单独执行指南 search/retrieve。根 AGENTS 对 HTML/CSS/客户端 TS 包含这条要求。此次复核实际 search/retrieve 了 `menu`、`viewport-aware-dropdowns`、`accessibility`、`forms`、`dialog`、`responsive-table` 等指南，用于核对回退、焦点、表格及固定对话框底栏。本轮静态核对补充了候选证据，实施时的执行记录仍如回执所述。[t25g 实施回执](../t25g/report01.md)

### 验证证据与 Lead 入口

- 实际执行 `git diff --check e1da6fd4..5eaadefc`，退出码 0。另使用固定提交的主题 CSS 作只读 alpha 合成对比度计算。实现者的定向单测结果见三份回执。本轮未运行定向单测、E2E、构建、类型检查、截图或实机测试，无运行附件。
- P01 `tests/e2e/workflows/window-chrome-select.spec.ts -g 'P01 模态窗控与两排操作的安全区|P01 选择框中线'`。实机对照浅/深、焦点、模态、WCO 热区及符号，各平台按 P06 记录。Windows 100/125/150% 与真实 DWM 证据决定是否触发 §2.3。
- P02/P03 `tests/e2e/workflows/task-journey.spec.ts -g 'T4.1 与 T5.5'`、`tests/e2e/workflows/tasks-layout.spec.ts -g 'P03|U04'`。检查时区失效时打开草稿可留、重新读取、依赖时区的提交阻止及撤销窗口。
- P04 `tests/e2e/agents/homecli-machines.spec.ts -g 'P04 同目录派生保存与最后退出|P04 外部终端交互、租约和代次重连'`。补聚合清单已有明确禁止且复核失败、撤销已打开访问、最后退出后保存丢回复重试。
- P05 `tests/e2e/ssh/prototype-workbench.spec.ts -g 'P05 抽屉高度、菜单回焦与独立文件页签'`、`tests/e2e/workflows/ssh-workspaces.spec.ts -g 'H6.4'`、`tests/e2e/ssh/remaining.spec.ts -g 'H4.3'`。检查窄窗逐层 Esc/Tab、两方向目录跟随、延迟的 prepare 与同修订号、活动分栏切换保持进行中的文件操作、两条原生接管回放与失败回退。独立 Web 同状态应只出现浏览器传输说明。
- 视觉抽样以 `tests/e2e/visual-audit.spec.ts` 相应知识库、SSH、账本、自动化和邮件状态为入口。检查窄宽内容可达、空态、对话框固定操作区、日期选择和抄送/密送保全。

## 阻碍与接续

同代次跨 Vault 的拒绝事实仍可能在遥测超时后失效。SSH 改绑后旧导航准备仍可能影响另一个分栏。两项均有静态代码证据。窗控继续使用透明方案，模态对比度与 §2.3 启用条件留待约定的实机验收。

## Lead 验收

- 清单决定：done（2026-12-02，Lead 已在主分支修复同代次跨 Vault 拒绝缓存、SSH prepareDirectory shellId 竞态、notes.css ok-root 作用域与 tasks 单测 props，随后回收 t251 进入全量 Linux 候选终验）。
