# mo09 报告：Mail / Automations / Ledger / Safe 接入工作台动效原语

- 分支：`feat/wave-motion-adopt`，提交：`56a8373f`（单个提交，已附 Co-Authored-By）。
- 范围：只改 `plugins/mail|automations|ledger|safe/*` 与 4 个 E2E spec；未触碰 `packages/ui`、`packages/workbench`、其他插件和 `.agents/dev/changes/`。未派发子 Agent。
- 只调用 `@huhu/ui` 已交付的原语（`MasterDetailPane`、`CrossfadeSwitch`、`SwipeCategoryBar`、`SwipeActionRow`、`SortableList`、`StepFlow`、`Dialog`/`FormDialog`），没有新增转场、抽屉或手势。被替换的自建栅格、返回键、焦点/滚动恢复、分段控件已在同一提交删除。

## 验证结果总览

| 项 | 结果 |
| --- | --- |
| 单测（每次 1 个文件，持 `verify.lock`） | `safe/test/personal-workspace.test.tsx` 6/6；`ledger/test/motion-adoption.test.tsx` 5/5；`automations/test/motion-adoption.test.tsx` 4/4；`mail/test/motion-adoption.test.tsx` 4/4；`mail/test/composer-attachments.test.tsx` 1/1；既有 `mail/test/pane-save.test.tsx` 6/6（改了 MailModule，顺带回归） |
| 单包 typecheck（持锁） | `@huhu/plugin-mail`、`-automations`、`-ledger`、`-safe` 均通过 |
| oxlint（4 个插件 + `tests/e2e/workflows`） | 0 个问题 |
| stylelint（4 个插件的 CSS） | 通过 |
| CSS 静态检查 5 项 | `check-ui-colors`、`check-css-layers`、`check-css-classes`、`check-css-ownership`、`check-css-duplicates` 均通过（中途 3 项报出我引入的问题：未定义 class 2 处、重复选择器 1 处，已修复后复跑通过）；`check-lint-rules` 通过 |
| oxfmt | 所有改动文件已格式化。`oxfmt --check` 仍列出 3 个**不属于本次改动**的文件（`mail/src/ui/MailAccountDialog.tsx`、`mail/test/account-dialog.test.tsx`、`tests/e2e/workflows/viewers.spec.ts`），未处理 |
| Safe 测试的有效性 | 做过变异验证（拿掉清明文逻辑后对应用例失败）；其余三个插件的单测没有做变异验证 |

## 未运行的验证（不得记为通过）

- 全部 E2E（下面各模块列出的用例只改未跑）。E2E spec 本身只过了 oxlint/oxfmt，没有单独类型检查。
- 全量 Vitest、全量 Playwright、构建、打包、全仓 typecheck/lint、`pnpm knip`、视觉截图取证。
- 窄宽度下的真机手势（触摸左滑）、`prefers-reduced-motion` 的真实浏览器表现；单测里 `Element.prototype.animate` 是桩，只证明状态机，不证明动画观感。

## 需要 Lead 留意的行为变化

1. **Automations 桌面分栏下不再有「返回计划目录」按钮**（分栏时目录与详情并排，返回键只在单栏出现）。`automation-center.spec.ts` 已按此改写；窄屏 Web 用例（390px）仍走返回键。
2. **Mail 单栏打开阅读栏后，焦点落在阅读栏容器，不再是「返回邮件列表」按钮**（`MasterDetailPane` 的统一行为）；返回后焦点回到打开它的那一行。`mail.spec.ts` 的断言已改。
3. **Mail 附件行**的「移除」按钮改为 `SwipeActionRow`：先点「<文件名>的操作」，再点「删除 <文件名>」。
4. **Ledger** 的 `SortableControls` 按钮名为「上移账户余额」（无空格），`ledger.spec.ts` 已同步。

## Mail

| 规格点 | 落点 | 说明 |
| --- | --- | --- |
| 01/15 联系人栏 + 阅读栏 | `MailModule.tsx` `Mailbox`（`MasterDetailPane`，断点 600，`masterWidth` 保留可拖动宽度）；`mail.css` `.hu-mail-contact-columns` | 删除 `data-reading`、`.hu-mail-narrow-back`、`@container mail (max-width:699px)` 的显隐规则以及 `messageTrigger`/`conversationTrigger`/`backMessages` 焦点恢复。拖动分隔条放进目录栏右侧 12px，单栏时隐藏。选中会话、目录节点与滚动位置在宽窄切换中不重建，返回时焦点回到打开它的那一行，该行不存在时落到联系人标题 |
| 03 同级面板 | `MailModule.tsx` `Mailbox`（`CrossfadeSwitch`，键为 `message`/`conversation`/`empty`） | 同一种类内换对象就地更新，不触发交叉渐变。草稿/发件箱对话框同一时刻只显示一个，没有同级切换，未接入 |
| 05 撰写与搜索对话框 | `MailComposer.tsx`、`MailSearch.tsx` | 两者原本就是 `Dialog`，**沿用既有实现，本次未改 `MailSearch.tsx`** |
| 05 附件移除只做行高收起 | `MailComposer.tsx`（`SwipeActionRow` + `departing` 状态） | 服务端确认后该行带 `collapsing` 保留到收起结束才离开列表；不弹 07 确认 |
| 07 初始焦点在取消 | `MailComposer.tsx` 丢弃草稿（`keepEditing`）、`MailOutbox.tsx` 删除本地记录、`MailAccountRemovalDialog.tsx` 删除邮箱（原来靠 effect 聚焦，改为 `initialFocusRef`，并加 `busy`） | |

- 单测：`mail/test/motion-adoption.test.tsx`（分栏无返回键；单栏返回后目录节点/滚动/焦点；阅读中变窄再变宽选中不丢；删除邮箱确认初始焦点）、`mail/test/composer-attachments.test.tsx`（无确认框、服务端确认后行仍在并带 `data-collapsing`、收起结束才移除）。
- 未运行 E2E：`工作台手动同步触发 Graph 降权后继续读取并停用该邮箱的发信入口`（丢弃草稿初始焦点）、`邮箱账号行独立刷新与管理两个账号，分栏可拖动且窄屏返回保留焦点`（删除邮箱初始焦点、分隔条拖动、单栏推入与返回焦点）、`桌面邮件用原生选择结果导入受管附件，重开草稿后可移除`（附件「…」→「删除」）。
- 风险：分隔条宽度现在由 `calc(min(宽度, 55%) + 12px)` 给出，拖动 E2E 里对 `联系人对话` 栏宽的断言依赖这一点，需实跑确认。

## Automations

| 规格点 | 落点 | 说明 |
| --- | --- | --- |
| 01/15 计划目录 | `PlanDirectory.tsx`（`MasterDetailPane`，断点 736 = 原 46rem）；`automations.css` | 删除自建栅格、`@container automation-center` 单栏规则、返回按钮、`origin`/`scrollBeforeDetail` 与 rAF 恢复；未选计划时目录仍占满整行。`resolveReturnFocus` 指向搜索框（刚删除的行已不存在） |
| 05 规则/观察/模板对话框与防重复 | `RuleEditor.tsx`、`ObservationEditor.tsx`、`PlanDirectory.tsx`（模板对话框沿用） | 规则与观察对话框此前没有 `busy`，现在写入中 Esc/关闭键被忽略；原有 `submitted` 引用保证重复点击只发一次请求。暂停/运行回执逻辑未动 |
| 07 删除确认 | `PlanDirectory.tsx` `DeletePlan` | 初始焦点已在「取消」，本次补 `busy`；恢复默认扫描对话框也补 `busy` |

- 单测：`automations/test/motion-adoption.test.tsx`（宽屏并排无返回键；窄屏返回后目录节点/滚动/行焦点；删除确认初始焦点；观察编辑器同帧提交两次只发一次请求且对话框 `aria-busy`）。
- 未运行 E2E：`AW2：模板只填草稿，目录组合筛选并保留原计划身份`（桌面无返回键、筛选清掉详情、详情标题获得焦点）；窄屏 Web 用例（390px 返回键与行焦点，文件内未改动）。
- 没有为「规则保存」单独写重复提交单测，覆盖的是观察编辑器；规则编辑器沿用同一 `submitted` 守卫。

## Ledger

| 规格点 | 落点 | 说明 |
| --- | --- | --- |
| 03 子页切换 | `index.tsx`（`CrossfadeSwitch`，键为 `section`）；`ledger.css` `.ledger-sections` | |
| 05 筛选与表单对话框 | `Records.tsx`（窄容器筛选 `FormDialog`「筛选流水」）；`primitives.tsx` `useNarrowContainer` | 阈值 760px，按 `.ledger-content` 自身宽度；宽屏筛选控件原位不变。记录/账户/预算表单原本就是对话框，沿用 |
| 07 删除 | 既有实现 | **本次未改动 Ledger 的删除确认，也没有重新核对其初始焦点**，如需按 07 核验请另行抽查 |
| 09 固定收支/贷款 | `Recurring.tsx`（`SwipeCategoryBar`，替换 `Segmented`） | 面板即 `loans` 属性 |
| 11 导入向导 | `ImportWizard.tsx`（`StepFlow` 4 步） | 每步一个独立 `<form>`，避免 FormData 同名冲突；预览与处理状态在步骤间保留，第 3 步返回第 2 步不丢已核对的行与勾选；取消时撤销暂存预览 |
| 14 总览卡片排序 | `Records.tsx` `OverviewCardsDialog`（`SortableList` + `SortableControls`） | 按钮与拖动走同一份草稿顺序 |

- 单测：`ledger/test/motion-adoption.test.tsx`（四步分步条与焦点；第 3 步返回核对勾选保持且只请求一次预览；取消撤销预览并只提交一次；分类条点击与 Home 键走同一路径；卡片上/下移与边界禁用）。
- 未运行 E2E：`L3 独立 Web 导入四种账单、保留真实重复消费并导出筛选结果`（返回核对保行、分步条标题焦点）、`L5 同一业务午夜在日历和报表可下钻，离线节假日与卡片可以调整`（卡片上移到顶再下移）。窄屏筛选对话框没有新增 E2E，只有单测之外的人工推断，**未验证**。

## Safe

| 规格点 | 落点 | 说明 |
| --- | --- | --- |
| 01/15 | `PersonalWorkspace.tsx`（外层条目/账号、内层账号/详情两级 `MasterDetailPane`，断点 768/480）；`safe.css` | 外层单栏时内层强制单栏；单栏下账号详情推在账号列表上，条目层的返回键隐藏 |
| 05 条目对话框 | 既有 `Dialog` | 沿用，本次未改 |
| 07/13 | `PersonalWorkspace.tsx`（`SwipeActionRow` + 删除确认 `initialFocusRef` 在取消，`busy`） | 回执为 removed 后才行高收起并重载列表；拒收或失败时条目保留、不收起 |
| 安全：锁库清明文 | `PersonalWorkspace.tsx`：`clearSensitive()`（锁定事件与会话结束时同步清空目录、选中、编辑器、删除态、离场快照），`SecretGate` 上下文 + 渲染期重置 | 没有用 `mode="instant"`：转场层会保留旧节点，所以改为让被保留的节点自己读取「可见」上下文，隐藏时在同一次提交里清掉密码并中止进行中的 reveal；删除确认框打开、编辑器打开、管理标签时同样不显示明文 |

- 单测：`safe/test/personal-workspace.test.tsx` 6 项（左滑区域删除的焦点与拒收保行、回执后才收起再重载、减少动效、锁定事件清明文、单栏返回后离场层无明文、删除确认框下不显示密码）。
- 未运行 E2E：`保险箱标签：多标签交集、账号命中、无标签及锁定清除`（既有，选择器未变）、新增 `保险箱条目行：揭示删除键后先确认，取消保留条目，确认后行高收起，锁定后明文清空`。

## 已有实现已满足、本次未改的点

Mail 搜索对话框（05）、Safe 条目对话框（05）、Ledger 记录/账户/预算表单与删除确认（05/07）、Automations 模板对话框与删除确认的初始焦点（07，仅补 `busy`）。

### Modern Web Guidance

已按项目要求执行 `zh-modern-web-guidance` 的 search/retrieve，用到 `dialog`、`swipe-to-remove`、`privacy`、`accessibility` 四篇：

- 对话框：「DO put `autofocus` on the safe action (such as Cancel or Keep) in a destructive confirmation.」——丢弃草稿、删除本地记录、删除邮箱、删除计划、删除保险箱条目的确认框都把初始焦点放在取消上（`initialFocusRef`）。
- 对话框：「DON'T write code to return focus on close. The browser returns it to the invoker.」——`MasterDetailPane` 与 `Dialog` 自己交还焦点，已删除 Mail 与 Automations 里手写的 rAF 焦点恢复；唯一保留的是触发行已不存在时的回退目标（`resolveReturnFocus`）。
- 滑动删除：滑动手势键盘做不了，必须有可见的按钮替代——`SwipeActionRow` 的「…」按钮对所有设备可用，删除键只请求确认，不直接删除。
- 隐私：敏感明文不在被转场保留的离场层、快照里滞留，锁定时同步清除。
- 无障碍与动效：尊重 `prefers-reduced-motion`（`MotionProvider` 的减少动效直达终态，`SwipeActionRow` 在无动画时立即回调 `onCollapsed`）；离场层 `inert` + `aria-hidden`。


---
## Lead 阶段核验（2026-12-02 16:31）
- 清单决定：`task01.md`（`mo09`）阶段实施初审通过（`56a8373f`，6 个单测文件 26 通过、4 包 typecheck 与静态检查全绿），已派发独立只读审查 `t261/task03.md` 并回收临时终端 `t25z`。
