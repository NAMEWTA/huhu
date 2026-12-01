# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t25j
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25j/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25j/report01.md
- 业务验收报告 — 本派发无独立验收文件。由 Lead 回填原验收记录。
- 执行结果 — done

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu/.agents/dev/worktree/final-core`，分支 `v001/final-core`，基线 `73532800`。三个本地提交覆盖 33 个文件。提交后工作树干净，`git diff --check 73532800 HEAD` 通过。

| 提交 | 主要文件 |
| --- | --- |
| `03aaf6434a773bbbf8d974111bb755f44ed3b474` | `window-chrome.ts`、`window-chrome-select.spec.ts`、`DateFields.tsx`、`TasksModule.tsx`、`TaskEditor.tsx`、`SystemDeleteDialog.tsx`、`discover.css`。 |
| `de596fae07d31b2868dc4552f93c6c223b533bd9` | 账本 `RecordEditor.tsx`、`Records.tsx`、`Accounts.tsx`、`Reports.tsx`、图表和 `ledger.css`。自动化 `PlanDirectory.tsx`、`automations.css`、`automation-forms.spec.ts`。 |
| `fda78a392a7c9174f08aebd4f99ebc94e6f51d23` | `MailComposer.tsx`、`MailModule.tsx`、`mail.css`、`packages/contracts/src/settings.ts`、`mail.spec.ts` 及设置和邮件定向测试。 |

### 原任务逐项复核

| 项 | 结论 |
| --- | --- |
| 1 · 任务时区 | 首次读取失败显示重试。刷新失败保留工作台、草稿、完成撤销窗口和最后一次全局时区。空任务页也可重试。等待读取或失败时，阻止带最早派遣时间的 Agent 任务保存。提醒和跟进继续通过各自表单检测时区。定向用例输入标题草稿，用真实状态钩子预览并撤销完成，跨过等待窗口后断言引擎未收到写入。 |
| 2 · R1 窗控 | 保留 `#00000000` 透明叠层、聚焦 `palette.text`、失焦 `palette.muted`。注释按 R1 §2.3 标明 Windows 实测异常是启用模态调色 IPC 的条件。 |
| 3 · P01 跨年 | 测试先选当前显示年的 12 月，再通过下个月进入下一年。选日关闭浮层并断言年分段回写。 |
| 4 · 空账本 | 无账本时隐藏选择器，更新首个账本引导文案，保留创建入口。 |
| 5 · 日期区间 | 双月浮层沿触发字段起点向右展开，沿用 React Aria 视口翻转与 8px 边距。报表支持清除，清除后字段留空，报表查询默认当月范围。旧对照图中右月末两行分别是 2027 年 1 月 18–24 日与 25–31 日，左月末是 2026 年 12 月 28–31 日。三个用例校验每个网格的完整唯一日期和实际周数，另有清除交互用例。 |
| 6 · 流水表 | 日期、类型、资金账户、金额及操作保持单行。筛选按钮并入筛选行，紧凑呈现汇总，复用表格滚动区域。 |
| 7 · 记一笔与转账 | 按原型归并双栏。金额、分类和备注居左，账户、日期、对方和标签居右。转账隐藏分类并显示转入账户、实际转入金额。临时切换类型保留分类草稿，编辑已有转账时保全原有分类元数据。 |
| 8 · 账户、日历与总览 | 账户表余额按千分位展示，操作列收紧。日历只显示一个月份标题，保留表格无障碍名称，日格缩到 46px。总览两个图表用 9.5rem 紧凑高度，Lead 复验 1280×800 首屏露出摘要。 |
| 9 · 自动化启用列 | 「启用」与开关同列居中。更多菜单有独立列及读屏文案。E2E 新增详情打开后周期单行、表头和开关中心对齐的断言。 |
| 10 · 邮件 | 新 Vault 中栏默认取确认原型的 336px，已保存的有效宽度仍受分栏设置与视口约束。窄栏省略搜索快捷键提示，会话列表区收起横向滚动。无邮箱右侧显示对应引导。抄送、密送默认折叠，有地址时显示字段，展开按钮提供可访问状态和关联内容。同步更新邮件 E2E。 |
| 11 · 永久删除 | 系统拒收后，取消按钮在左且收到初始焦点，永久删除在右，显示危险色「此操作无法撤销」。 |
| 12 · 发现与任务 | 发现页复用共享 260px 响应网格。任务无筛选空态用清单图标，搜索无结果用放大镜。Agent 工作目录撑满右栏，派遣目标放在下一行。 |
| k18-automation · 打开详情 | 「何时」单元格使用 `white-space: nowrap`，详情收窄目录时保留「每 60 分钟」单行。运行记录同屏对照由知识库批次复验。 |

按确认原型 `4f8bf797`、`782f1908` 和已有 Linux 并排图核对源码。固定原型位置已写入提交说明。

### 已运行验证

按文件串行执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。17 个文件共 73 例通过。加强后的任务时区用例单独复跑，3 例通过。

| 文件 | 通过 |
| --- | ---: |
| `packages/ui/test/date-fields.test.tsx` | 15 |
| `packages/ui/test/shared-layout.test.tsx` | 4 |
| `packages/workbench/test/system-delete-dialog.test.tsx` | 2 |
| `plugins/tasks/test/tasks-module-time-zone.test.tsx` | 3 |
| `plugins/tasks/test/task-today.test.tsx` | 3 |
| `plugins/tasks/test/task-status-changes.test.tsx` | 5 |
| `plugins/ledger/test/money.test.ts` | 2 |
| `plugins/ledger/test/entries-engine.test.ts` | 6 |
| `plugins/ledger/test/reports-engine.test.ts` | 4 |
| `plugins/ledger/test/report-charts.test.ts` | 3 |
| `plugins/ledger/test/books-engine.test.ts` | 2 |
| `plugins/mail/test/pane-save.test.tsx` | 6 |
| `plugins/mail/test/messages-engine.test.ts` | 5 |
| `packages/contracts/test/settings.test.ts` | 1 |
| `apps/desktop/test/window-chrome.test.ts` | 5 |
| `plugins/automations/test/plan-directory.test.ts` | 4 |
| `plugins/automations/test/plan-presentation.test.ts` | 3 |

`pnpm exec oxfmt --check` 覆盖 33 个文件，`pnpm exec oxlint -c oxlint.json` 覆盖改动 TS/TSX，`pnpm exec stylelint` 覆盖 5 个改动 CSS，全部通过。依次运行 `node scripts/check-ui-colors.mjs`、`node scripts/check-css-layers.mjs`、`node scripts/check-css-classes.mjs`、`node scripts/check-css-ownership.mjs` 和 `node scripts/check-css-duplicates.mjs`，全部通过。Vitest 提示 workspace 配置弃用。既有用例「提交时本地时刻缺口不会把上一次有效值当成当前输入」有 React `act` 提示，断言通过。

### Modern Web Guidance

- `viewport-aware-dropdowns` 要求浮层系于触发器并避开视口边界。双月日历沿用 React Aria 的触发器引用、`shouldFlip` 和边距。
- `responsive-table` 要求单元格可辨及列头语义完整。保持日期、金额和周期单行，窄宽溢出由现有可聚焦容器承接。
- `forms` 要求揭示控件提供 `aria-expanded` 和 `aria-controls`。邮件按钮关联唯一的抄送密送内容区。
- `css-layout` 说明 `auto-fill` 重复列按最小轨道宽度排布。发现页复用共享网格，极窄视口最小值随容器收缩。

### Lead 运行和视觉检查

| 入口 | `-g` 用例与检查点 |
| --- | --- |
| `tests/e2e/workflows/window-chrome-select.spec.ts` | 「P01 选择框中线、月年导航与原生回退」「P01 模态窗控与两排操作的安全区」。核对跨年回写和窗控透明。 |
| `tests/e2e/workflows/tasks-layout.spec.ts` | 「U04 1280×800 100% 个人待办和 Agent 双栏键盘创建」「U04 1280×800 125% 个人待办和 Agent 双栏键盘创建」「U04 完成原位停留、撤销恢复进行中、到期写入并可重开」。核对工作目录右栏通宽、任务空态与撤销。 |
| `tests/e2e/workflows/ledger.spec.ts` | 「U05 账本九页共用页头，建立空账后按页面显示空态」「U05 记账后总览、流水、日历和报表对应业务日，筛选无结果保留卡片与表头」「L2 收入、支出与转账得到 95/125，带凭证流水重开后可编辑」。核对带跨月区间的弹层、清除按钮、单行流水、录入双栏、日历及 1280×800 总览摘要。 |
| `tests/e2e/workflows/automation-forms.spec.ts` | 「U07 保存 90 分钟间隔，预览与重开规则一致」。在 `k18-automation` 同态检查详情打开后的 60 分钟行及开关对齐。 |
| `tests/e2e/workflows/mail.spec.ts` | 「邮件空态保留三栏，认证失败保留输入，首个 IMAP 邮箱可同步并从搜索定位原件」「邮件两处分栏随 Vault 重开恢复，窄窗收缩不覆盖保存值」「邮件草稿保存失败时保留工作区，重试后可切换并继续编辑原草稿」。核对空态、搜索完整性、中栏横向滚动、抄送密送展开及正文首屏。 |
| `tests/e2e/workflows/vault-commit.spec.ts` 和 `tests/e2e/visual-audit.spec.ts` | 「F04 获邀 Web 在系统拒收后可取消，按同一修订确认才永久删除」。视觉走查 `ux-knowledge-trash-refused` 与 `ux-extensions-discover`，核对危险文案、按钮顺序及响应网格。 |

### 未运行

Playwright E2E、新截图、Linux 实机几何、Windows 与 macOS 实机、全量单测、包或全仓类型检查、构建、打包、全仓 lint 和 knip。未创建额外 worktree 或后台验证服务。

## 阻碍与接续

无实施阻碍。Lead 已授权同步邮件 settings 契约与 E2E。真实界面和跨平台项目由 Lead 在整合候选验收。

## Lead 验收

- 清单决定：done（2026-12-02，Lead 核对 3 提交并双亲合并 ff9f52ad 回 main，进入终轮复核与全量 Linux 验收）。
