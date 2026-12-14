# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d9（Windows 本机默认 Core，HC_TERMINAL_ID、topic.md、manifest.tsv 当前 active 行与派发单一致）
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d9\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d9\report02.md
- 业务验收报告 — 主树 D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\ 下的 review.md 与 evidences\01–08、15–16 同名票据，由 Lead 负责
- 执行结果 — done（独立只读审查交回，建议暂缓签收此候选）

## 成果与运行指针

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui。alignment/ui 按指定 SHA 固定，git -c core.symlinks=false merge-base、diff、show、grep 只读比较 429675fd3cbb01436078e01055377609d304f8d3...b3fd5b9e9a2a9c34205699d5372f35deb769946a，合并基点为左端。产品行号均取右端提交，不包含工作区或其他分支。主树依据为 AGENTS.md、huhu-development-gpt、dev-review、上述 Change 的 spec J01–09、J16–20，motion M01–05，tasks 和 evidences 对应十票，prototype-review.md:5–13 确认的 P7 实体文件。按主树 zh-modern-web-guidance 用指定缓存现有工具完成 search 和 retrieve，核对键盘焦点、弹层、动效和响应式规则。以下 W 指 packages/workbench/src，N 指 plugins/notes/src，P 指上述 Change 的 prototype。无附件。

### 规格轴 · 按影响排序的代码发现

**1．高，U04，J05/J20，候选审核请求与当前提交的契约不一致，自动查询仍可回查原文。** 桌面可写且有审核权时，进入记忆和审核队列。N/ui/NotesModule.tsx:115–116、N/ui/KnowledgeMemory.tsx:187–195,317–318,373–380 发送 reviewOnly=true。packages/contracts/src/knowledge-capabilities.ts:205 绑定 knowledge-read.ts:162–176 的严格对象，字段不在其中，预期的候选页无法经此契约取得，徽标错误分支返回 0。另用仅存在于获准原文、未命中 Wiki 的唯一词查 auto。N/engine/knowledge/recall.ts:695–707,528–548 仍检索原件，718–721 还保留有条件的向量调用。N/ui/KnowledgeSearch.tsx:107–110 只过滤返回命中，无法阻止此前读取。16–22,120 的路由字典也与 knowledge-read.ts:192–196、recall.ts:790 不同。预期审核可分页，缺口显示原因，只有显式原文才查原件。evidences/04-notes.md:15 已说明引擎待整合。此项属于指定 SHA 的集成阻断，不能据此判断另一分支。knowledge-detail-pane.test.tsx:329–336,427 使用模拟回包，需在整合提交通过真实能力复测请求、路由和来源读取次数。

**2．高，U06，J07/J20，档案转换待恢复时仍留下新建路径。** 在测试库使档案转换日志停在 prepared 或 needs_attention，且收件项仍为原 pending 版本、目标目录尚未建立。plugins/inbox/src/engine/service.ts:160–161,210–239 将绑定与来源更新放在最终写集，异常返回 WRITE_PARTIAL、opId、state 和 open-health，没有 outcome=unknown。plugins/inbox/src/ui/InboxModule.tsx:1264–1278 只对后者设置待核实标记，629–645 只显示错误文字并刷新。若刷新仍是未绑定原项，745、1249、1694、1733–1739 仍可按「创建…」提交，服务端再分配新 UUID。应保留原操作身份，先核对恢复结果。建议在准备后中断，记录错误、按钮和再次操作的 opId。能确认 UI 未保留此恢复指针，底层是否拦截第二笔写入及是否产生重复档案未证实。正常路径 N/engine/archives/service.ts:457–489 有模板、目录身份及来源版本复核。

**3．中，U08，J09，筛选后切账号再返回可能显示另一联系人。** 准备同一账号超过 20 个会话，筛选仅匹配未筛选第二页的联系人，点开后切到另一账号再切回。plugins/mail/src/engine/conversations.ts:309–312 先筛选再分页。plugins/mail/src/ui/MailModule.tsx:112–114,257–259,862–887,1365–1370,1389–1394 按账号和时段只记 id 与筛选后的 offset。重挂时 1129–1143 清空筛选却复用 offset=0，查不到原 id 就取第一页首项。预期恢复原联系人及时间线。建议比对切换前后的 conversationId、aria-current 和详情标题。plugins/mail/test/conversations-engine.test.ts:176–177 的匹配测试没有跨账号恢复步骤。

**4．中，U04，J05/J18，翻页后本地筛选产生错误空态，来源列表还会静默截断。** 准备两页现行记忆，某类型只在第一页，在末页选择该类型。N/ui/KnowledgeMemory.tsx:373–394,483,520,546 只筛当前页，未如关键词 477–480 重置游标。623–641 在没有 nextCursor 时显示「没有匹配的记忆」，即使第一页命中。预期回到可检查的起点或明确仅当前页。审核来源另见 346–364,385–388,491–515，最多 25 页各 20 条，N/engine/knowledge/sessions.ts:80–86 返回的后续游标未继续使用，失败也清空来源。契约整合后用第 501 个来源独有的机器及服务商检查选项和缺口提示。普通记忆筛选可独立复测。

**5．中，U03，J04，空看板可绕过定义加载期间的编辑限制。** 隐藏全部卡片并保存，重开后让布局先返回可写，延迟插件目录或能力发现。W/home/HomeModule.tsx:166,211 禁用「自定义」并向下传 definitionsReady，但 W/home/Dashboard.tsx:129,196–199,360–364 的「添加首个小组件」仅检查可写与编辑状态。W/home/useDashboard.ts:111–115 可直接建立草稿。预期两入口在目录未就绪时均禁用并解释。核对是否进入编辑态、目录展示及草稿变化。空态入口沿用基准逻辑，当前差异只补齐了主入口。未发现可据此越权写入的证据。

**6．中，U15，J16/J19、M01，诊断结果缺少逐项出现，辅助行时长不同。** P/js/core/motion.js:109–120 按实高使用 move，结果按 stagger × 行号出现，P/css/tokens.css 的 move 为 240ms、stagger 为 25ms。W/health/HealthModule.tsx:86–109,393–400 在真实请求结束后传入整批数据，DiagnosticTree.tsx:81–119 直接替换各项文字，health.css:104–111,128–176 仅给等待行 220ms 网格过渡、旋转和正常勾动画，未给结果文字逐项延迟。预期正常动效下按 P7 时序展示，减少动效时直接落位。建议录制运行、取消、快速重跑，并读动画时间线。无需人为拖长真实检查。

### 规范轴与既有偏差

- 主树 AGENTS.md 要求替换项和调用方同步切换。第 1 项在此 SHA 未闭合，需在整合候选上确认。未见有依据要求增加兼容读取或旧入口。J20 的业务边界另需 Lead 核对，plugins/mail/src/engine/message-cache.ts:54–56,1235–1267 新增缓存字段 localUnread 和标未读能力，imap-message.ts:141–155 会实际移除远端已读标记。U08 明确要求标回未读，不能把该功能本身定为违规。新增缓存字段是否符合本票持久化边界需明确归属。复测仅用受控本地邮箱。
- **既有中风险，U07，J08/J20。** plugins/ledger/src/ui/Records.tsx:47–57,139–149,233–241,443–444,494,626–646。单币种流水输入最小 100、最大 10，窄屏点完成后导出筛选 CSV。错误分支不生成金额条件，导出只检查 working，仍按其他条件请求，范围可能大于用户预期。左端已有同样行为，建议单列业务记录，对照请求和 CSV 行数，不归为本批新回归。
- **既有差异，U08。** P/js/plugins/mail.js:216–232 的「放弃更改」仅关本轮编辑。产品 MailComposer.tsx:408–411,751–795,319–323 明示「丢弃草稿」并调用 drafts.ts:245–252 删除已有草稿，继续编辑先获焦。用已保存草稿再改一字后关闭核对。基准已有此语义，J09/J20 要保留原业务，需确认是否另补仅放弃本轮修改的路径，未认定无提示删除。

### 尚未证实与其余覆盖

- U05 的五秒预览需区分本地勾选与成功回执。plugins/tasks/src/ui/useTaskStatusChanges.ts:131–151,218–227 写前发 success 加勾，写成后再发一次。tasks.css:682–687 会描勾，test/task-status-changes.test.tsx:100–105 明确断言预览 success。P/js/plugins/tasks.js:351–369 也先画勾，故不把预览本身判作失败误报。建议让第 5 秒写入冲突，核对旧提示消失、计数回滚、无第二次成功和 Space 撤销。工作台 HomeWidget.tsx:68–81,126–157 在 280ms 后就移出卡片，减少动效时立即移出，需分开验证卡片和可延迟列表的撤销可达性。
- U01/02/03/16 静态对应点包括 P/js/core/shell.js:17 与 packages/ui/src/components/SlideDrawer.tsx:48 的 820 含等号，W/shell/shell.css:843–864 及 AppShell.tsx:649–655 的底栏，ModuleRail.tsx:18–44,81–101 的未读和选中位置，QuickCapture.tsx:82–125,151–165 的草稿和合成输入。P/js/core/motion.js:166–195 与 W/home/quick-motion.ts:10–39,66–98 的 320ms、55ms、反向速率 1.35 和位移节点可对照。HomeQuickActions.tsx:83–97 用 appendChild 跨断点移动菜单，apps/web/src/viewport.ts:12–23 只监听 resize，软键盘平移、菜单焦点及末项可见性仍需实机确认。未认定存在遮挡。
- U07 的金额处理见 RecordEditor.tsx:98–127，转账按各账户币种换算后验正数与同币种等额。presentation.tsx:51–73 直接绘制最终金额，变化时移动数字。U15 的 AppearancePage.tsx:14–23,48–75 以当前明暗渲染主题预览。上述路径、启动页、卡片编辑、档案目录、邮件及收件分栏均未进行像素、对比度或命中实测。旧票据结果不能外推为当前版本通过。

## 阻碍与接续

只读审查无阻碍。未运行任何单测、E2E、类型检查、构建、安装、截图、视觉量测、动画录制或真机验证。未改工作树、业务报告、清单，未提交、派发、合并、推送或清理。下列为 Lead 按资源门槛串行执行的建议命令，新增反例需补充，现有用例不等同覆盖全部发现。

~~~powershell
pnpm exec vitest run plugins/notes/test/knowledge-detail-pane.test.tsx
pnpm exec vitest run plugins/notes/test/crossfade-views.test.tsx
pnpm exec vitest run plugins/inbox/test/service.test.ts
pnpm exec vitest run plugins/mail/test/conversations-engine.test.ts
pnpm exec vitest run plugins/tasks/test/task-status-changes.test.tsx
pnpm e2e tests/e2e/workflows/t3-ui-01-controls.spec.ts -g 'P7 工作台'
pnpm e2e tests/e2e/workflows/u02-shell.spec.ts
pnpm e2e tests/e2e/workflows/u03-home.spec.ts
pnpm e2e tests/e2e/workflows/u04-notes.spec.ts
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'U05'
pnpm e2e tests/e2e/workflows/inbox-u06.spec.ts
pnpm e2e tests/e2e/workflows/ledger-ux10.spec.ts
pnpm e2e tests/e2e/workflows/mail-ux10.spec.ts
pnpm e2e tests/e2e/workflows/ux-system-settings.spec.ts -g 'J16'
pnpm e2e tests/e2e/workflows/h5-navigation.spec.ts -g '导航断点'
~~~

J19 需另按同数据、字体、视口、滚动位置及主题对照 P7。建议覆盖 1440×900、819/820/821 双向、390/320 短屏，四主题浅暗、系统与应用减少动效、键盘与输入法、粗指针 44px 九点命中。移动真机键盘、旋转、安全区、回弹、双指缩放及系统返回单列。

## Lead 验收
Lead 已核实范围和基准，六项发现转入[工作台复核](../../../../dev/changes/2026-12-12-workbench-ui-ux/review.md)，由各票跟进。
