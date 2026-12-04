# Stage 1 · 工作台交互按原型 v2 落位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program
- terminal_address — t27p
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md
- 执行结果 — blocked。可写范围内的改动和定向测试已交回。14 项指派状态中的收件箱新建、筛选两项需 Lead 协调写入归属。视觉验收由 Lead 重采。
- 工作区 — /home/wta/projects/huhu-program-work，feat/tasks-motion-efficiency，基线 58fcab16c41c1c77f9c1cf7bed2fefe1d0919cb6。改动留在共享工作树。
- 业务验收报告 — Lead 汇入工作台交互动效 Change 的现有逐票记录和阶段一视觉复审。

## 逐状态成果

源码依据均相对于 .agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/。已查看任务所列并排图，参照 prototype-review.md:5 确认的 v2。截图、单测及后续真实操作证据各有独立验收范围。

| 状态 | 修前问题与处理 | 原型或规格依据 |
| --- | --- | --- |
| motion-12-flip | P0，末排操作被目录底缘截断。卡片目录采用正文独立滚动的 Dialog，底缘留白完整滚入视区。卡片最小列宽 205px、最小面高 134px，背面按标题、推荐尺寸、来源排列并使用强调色浅底。添加和恢复按钮均在翻转面外。见 packages/workbench/src/home/DashboardCatalog.tsx:62、:106、packages/workbench/src/home/dashboard.css:300、:335、packages/ui/src/styles/components/overlays.css:238。 | prototype/dashboard.js:107、prototype/views.css:75、spec.md:30 的生产添加／恢复要求。 |
| motion-11-mail-account | 原先 780px 宽、高至边缘，步骤标签横排，主操作在长内容下方。采用 480px 居中 Dialog，共用 StepFlow 在进度条上方只显示当前步。邮箱地址和名称在首行，提供商、认证、密码及真实服务器配置用紧凑字段组，只有启用 SMTP 时显示 SMTP 字段。正文可滚，底部保持「收起／下一步」。见 plugins/mail/src/ui/MailAccountDialog.tsx:391、:424、:431、plugins/mail/src/ui/mail.css:715、packages/ui/src/styles/components/step-flow.css:50。 | prototype/setup.js:54、:69、:71、prototype/views.css:87、spec.md:29 的真实密码与 OAuth 路径。 |
| motion-11-mail-verify | 原先宽扁并有额外取消按钮。复用 480px 布局，测试连接标题、配置摘要和反馈置于进度条下，底部是上一步及验证操作。关闭及 Esc 沿用验证中止和连接会话释放路径。见 plugins/mail/src/ui/MailAccountDialog.tsx:245、:391、:489、plugins/mail/src/ui/mail.css:737。 | prototype/setup.js:71、:74、:93，spec.md:29。 |
| motion-11-mail-folders | 原先宽扁、三步铺满、底部有额外取消。真实文件夹列表以标签和复选框纵向排布，行高 40px，保留不可选提示和 IMAP 成功状态，右下为上一步／保存。见 plugins/mail/src/ui/MailAccountDialog.tsx:295、:391、:521、plugins/mail/src/ui/mail.css:737。 | prototype/setup.js:71、:75、prototype/views.css:94，spec.md:29。 |
| motion-10-tour | 圆点从正文下方居中移入同一底栏左侧。取消头尾分隔与额外留白，现有滑动吸附、候选页与落位语义继续使用。见 packages/workbench/src/launch/WorkbenchTourDialog.tsx:177、:189、packages/workbench/src/shell/shell.css:3810。 | prototype/setup.js:11、prototype/views.css:95、:101。 |
| motion-05-new | 待调整实际入口。高正文和说明行来自 plugins/inbox/src/ui/InboxModule.tsx 的 EditDialog 与 CaptureBodyInput，不是 shell/QuickCapture.tsx。生产富文本正文继续承载斜线菜单、引用和草稿，视觉可限定新建弹窗编辑区约 82px 高，去除新建说明并接入现有 compact Dialog。 | prototype/inbox.js:147、prototype/workbench.css:79、:86、spec.md:19。 |
| motion-05-filter | 待调整实际入口。plugins/inbox/src/ui/InboxModule.tsx 的 FilterDialog 已调用 packages/ui 的 Select 与 FormDialog。应接入 compact，强化本表单 Select 边界并保持原生箭头和焦点。 | prototype/inbox.js:170、prototype/workbench.css:82、:87，spec.md:19。 |
| motion-07-delete | 原先说明分段，取消与确认等宽并有描边。改为紧凑弹窗、轻量取消和实际路径悬挂列表。把拒收及不可撤销合成同一告警，保留调用方的附带说明、取消初始焦点、二次确认与回执控制。见 packages/workbench/src/resources/SystemDeleteDialog.tsx:76、:90、:105。 | prototype/inbox.js:183、:195、prototype/workbench.css:79、spec.md:20。 |
| motion-08-search | 原先结果区扁平并有图标及箭头，旧截图还在异步匹配前命中「在知识库检索」副文案。浮层收至 330px 上限，结果改为纵向文本行、分隔线、浅色高亮，异步提示和空态独立呈现。来源分组和目标路径继续用于真实匹配与消歧。见 packages/workbench/src/command-palette/CommandPalette.tsx:329、:343、packages/workbench/src/shell/shell.css:925、:1215。 | prototype/workbench.css:67、:71、prototype/workbench.js:200、spec.md:21。既有来源分组见归档 feature_2026-11-09-huhu-workbench-definition/modules/workbench.md:39 和 feature_2026-11-13-archives-as-folder-notes/spec.md:173。 |
| motion-06-drawer-dark | 原先行贴边、高亮区分弱、导览有独立底栏。采用 300px 上限、22px 横向留白、5px 行间隔及强调色背景与文字，导览入同一滚动列表。真实模块条目由同一注册表提供。见 packages/workbench/src/shell/AppShell.tsx:322、:337、packages/workbench/src/shell/shell.css:994。 | prototype/workbench.js:173、prototype/workbench.css:83、:85，spec.md:19，派发单允许保留真实条目。 |
| motion-04-rail | 原先空账户也绘制多栏和分隔线。替换为居中单一邮箱账户空态、标题行添加入口和权限提示。已保存草稿、发件箱、搜索和写信仍从模块页头进入。见 plugins/mail/src/ui/MailModule.tsx:560、:732、plugins/mail/src/ui/mail.css:251。 | prototype/index.html 的 page-mail、prototype/setup.js:47、prototype/views.css:84。 |
| motion-ssh-drawer | 原先窄窗以自写遮罩和右侧浮层呈现。窄窗采用共用左侧 SlideDrawer，浏览器提供背景惰性，Esc／关闭回焦，同次连接的文件面板在开关间保持挂载。宽窗沿用可拖动的并排右侧面板。见 plugins/ssh/src/ui/ConnectionWorkspace.tsx:203、:463、plugins/ssh/src/ui/workbench.css:650、packages/ui/src/components/SlideDrawer.tsx:178。 | spec.md:19、:47、:49、:52，decisions.md:16。SSH 专项已确认原型见归档 bug-fix_2026-12-01-v001-ux-repair/prototype/app/mod-ssh.js:66、ssh.css:25，明确连接终端旁的并排面板。 |
| motion-ledger-import | 原先所有步骤都用宽弹窗，步骤横铺，复位时区与说明占多行。文件选择和结果采用紧凑居中布局，四步用同一紧凑分步条。来源时区提示和可用的复位在同一行。核对与修复步骤为真实明细保留宽度。见 plugins/ledger/src/ui/ImportWizard.tsx:161、:364、:395、plugins/ledger/src/ui/ledger.css:2。 | prototype/setup.js:54、prototype/views.css:87，spec.md:57 的四步真实流程。 |
| motion-safe-entry | 原先表单几乎通高，首次打开时底部操作被截。新建弹窗限 78dvh、560px 宽，使用正文滚动和固定可达的底栏，锁定放左侧，取消与保存放右侧，附加账号入口留在组下。见 plugins/safe/src/ui/EntryEditor.tsx:231、:251、:346、plugins/safe/src/ui/safe.css:157。 | prototype/inbox.js:147、prototype/workbench.css:76、:82、spec.md:51。安全字段、标签和多账号仍是生产表单。 |

motion-homecli-space 在 b3 已通过，本轮保留该状态。

## 定向验证

执行了 14 个单测文件，共 159 项通过。各文件逐次取得共享 verify.lock，锁内检查可用内存、cgroup 与卷余量。启动时约 23 GiB 可用内存、139 GiB 可用磁盘，卷使用率 51%、inode 16%。本轮文件格式化及 git diff --check 通过。

| 文件 | 通过 |
| --- | ---: |
| packages/ui/test/dialog-motion.test.tsx | 16 |
| packages/ui/test/step-flow.test.tsx | 11 |
| packages/ui/test/slide-drawer.test.tsx | 12 |
| packages/workbench/test/dashboard-catalog.test.tsx | 9 |
| packages/workbench/test/workbench-tour-dialog.test.tsx | 20 |
| packages/workbench/test/tour-entries.test.tsx | 2 |
| packages/workbench/test/system-delete-dialog.test.tsx | 11 |
| packages/workbench/test/command-palette-search.test.tsx | 10 |
| packages/workbench/test/app-shell-motion.test.tsx | 13 |
| plugins/mail/test/account-dialog.test.tsx | 19 |
| plugins/mail/test/pane-save.test.tsx | 7 |
| plugins/ssh/test/connection-drawer.test.tsx | 11 |
| plugins/safe/test/personal-workspace.test.tsx | 14 |
| plugins/ledger/test/import-engine.test.ts | 4 |

单文件命令形式为 flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>。首轮中邮箱空态、删除警告、两处减少动效断言失败，修正为实际桌面 token、当前警告文案和 task03 之后的 MotionProvider 夹具，逐文件复跑已通过。账本单测覆盖导入引擎，向导布局和交互依赖实机验收。

## 阻碍与接续

- motion-05-new 和 motion-05-filter 的唯一生产实现归同工作树 t27n 的可写目录。task04 明确限制本终端写入范围。已提出归属问题，交回时尚无范围调整。二者共用的紧凑 Dialog 已可使用。该目录有并行改动，后续由单一写入者落位。
- 现有 tests/e2e/workflows/mail.spec.ts:606 仍断言旧三栏，须收口为验证 mailbox 区域下只有一个空态、添加入口可用且没有账户栏及阅读占位。:686 的三步用例从第三步关闭时应点原生弹窗标题栏的「关闭」。保留真实 IMAP、输入保留、验证失效及防重入断言。此文件超出本轮 E2E 可写范围。

## Lead 重采及未运行的验证

- 重采 motion-12-flip、motion-11-mail-account、motion-11-mail-verify、motion-11-mail-folders、motion-10-tour、motion-07-delete、motion-08-search、motion-06-drawer-dark、motion-04-rail、motion-ssh-drawer、motion-ledger-import、motion-safe-entry。motion-05-new 和 motion-05-filter 在对应 Inbox 改动合入后重采。
- 卡片目录另核对常用高度、短窗和键盘 Tab 到最末排，确认翻面后仍能操作。SSH 现有 visual-stage1.spec.ts:539 是宽工作区，应另采 SSH 模块宽度不超过 900px 并激活「面板」后的状态，再用宽屏截图复核既有并排路径。
- 搜索采证应等待 option 的 strong 命中真实标题，不匹配提示行。保险箱采证需等待保存按钮出现在视口内。邮箱采证已有实际 loopback 服务器夹具，可观察三步顶部、首步表单和底栏完整性。
- 没有运行 E2E、重采截图、构建、打包、全仓类型检查、lint 或 knip。没有修改 E2E 文件。Lead 的行为复验入口包括 tests/e2e/shell.spec.ts 的 MO06 导览及 08 搜索、tests/e2e/knowledge/system-deletion.spec.ts 的 MO03 和 MO08、tests/e2e/workflows/mail.spec.ts 的首个 IMAP 邮箱与三步流程、tests/e2e/workflows/ledger.spec.ts 的 L3 和 P02、tests/e2e/workflows/safe-tags.spec.ts 的条目编辑与保存。

### Modern Web Guidance

- css-layout。让正文独立滚动，底部操作不随长表单滚走（“Use overflow: auto so scrollbars appear only when content actually overflows”）。
- dialog。仅在 open 状态把紧凑弹窗设为 flex，继续由原生 dialog 控制焦点和背景（“Scope it with dialog[open]”）。
- forms。紧凑进度保留 aria-current="step"，未到达步骤维持 inert（“accessible progress indicators”）。
- navigation-drawer。窄窗用原生模态抽屉，宽窗呈现既有普通侧栏（“The browser makes the rest of the page inert”）。
- branded-select-styling。邮箱字段使用现有 Select 的原生语义和主题箭头，继续沿用该原语的浏览器回退（“Use select::picker-icon to style or replace the arrow icon”）。

## Lead 验收
