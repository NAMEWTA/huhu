# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d7
- task — task06.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\task06.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\report06.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\07-ledger.md（交回前未见该文件，由 Lead 维护，本轮未编辑）
- 执行结果 — done（实施交回，等待 Lead 验收）

## 成果与运行指针

- 在本机 Core 核对了 HC_TERMINAL_ID、topic.md、manifest.tsv 和任务路径。工作目录为 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。源码观察和提交指针由终端交回，无附件。
- 派发基准为 14506644ed0bab9fe9279888c981c3d085fd7ada。共享分支已有其他提交，实际父提交为 48686e836c5a667fc50acebc7c40ab46ad7cb352。
- 本轮提交为 a12de5aa34a6a0da2569f5d251b06b70ce7da732。使用 git -c core.symlinks=false commit --only -- 按下列 14 个路径列名提交。未改引擎、共享壳、其他分工、.claude 或业务报告。未再派发、合并、推送或清理。
- 依据主树 2026-12-12-workbench-ui-ux 的 tasks/07-ledger.md、J08、J18–J20、设计细则、P7、M03/M04 和 D20。前端实施前已按主树 zh-modern-web-guidance 做 search 和 retrieve，查阅响应式表格、容器布局、表单校验、错误提示、键盘可达与减少动效。复用现有 PageLayout、Card、DataTable、Dialog、FormDialog、日期控件、动效策略、图表和宿主接口。
- 记账入口沿用工作台加号和账本九页。表单标出当前账本、默认币种和实际账户币种。金额不合法时保留原输入、标记并聚焦出错项。转账两端分别按账户币种校验，防止重复提交。保存反馈可打开原流水，账本切换后清除原账本入口。
- 总览按业务月读取数据，摘要与最近五笔使用同一份流水查询。当前月统计至业务当日，其他月份按整月。摘要按币种分组，以精确整数最小单位和字符串显示。金额变化只移动变动的数字 6px，直接显示终值，减少动效时跳过。摘要间隔 10px，内容宽度 850px 及以下改两列，按 20、16、15px 分档，尊重较大的用户字号，小数至少 12px。
- 汇总按期间、币种、类型和排除平账条件进入流水，账户按账户 ID 进入流水。事项打开原流水，保留日期、分类、交易对方、备注、凭证和账户信息。返回流水、账户或总览保留对应上下文。日历、报表接收所选月，报表按本页筛选打开明细。保留可调列宽、行操作、图表尺寸监听与数据表格。
- 导入、导出显示作用对象。恢复预览区分当前账本、来源、模块和新账本，保留逐项处理、取消与失败后核对原恢复。确认成功后切换新账本。更换账本时重置期间、关联流水与筛选。

### 提交文件

- plugins/ledger/src/ui/Accounts.tsx
- plugins/ledger/src/ui/Backups.tsx
- plugins/ledger/src/ui/ImportWizard.tsx
- plugins/ledger/src/ui/LedgerLayout.tsx
- plugins/ledger/src/ui/OverviewActivity.tsx
- plugins/ledger/src/ui/RecordEditor.tsx
- plugins/ledger/src/ui/Records.tsx
- plugins/ledger/src/ui/Reports.tsx
- plugins/ledger/src/ui/index.tsx
- plugins/ledger/src/ui/ledger.css
- plugins/ledger/src/ui/presentation.tsx
- plugins/ledger/test/motion-adoption.test.tsx
- tests/e2e/workflows/ledger.spec.ts
- tests/e2e/workflows/ledger-ux10.spec.ts

## 阻碍与接续

没有已知阻断实施的共享缺口。以下口径及未覆盖条件请 Lead 在整合版本复核。

- 账本当前总资产按账户余额分币种汇总，遵守期初基准。回看历史月份时已提示这一口径。预算与固定收支提醒仍按当前业务状态显示。流水按引擎的发生时间倒序、同一时间按 ID 排序，未增加仅对当前页生效的排序。
- 币种精度取真实业务定义。CNY、TWD 保留两位，JPY 无小数，KWD 三位。KWD 用例通过既有能力建立账户，沿用现有新建账户币种菜单。摘要、明细、报表下钻和账户显示按精确值核对，图表坐标仍按既有图表能力绘制。
- M03 加号菜单和焦点归还、工作台抽屉切换、跨模块与浏览器历史由共享壳负责。页内返回状态限定于当前账本和本次打开的模块。请 Lead 核对实际权限、插件禁用、只读、归档、双端切换账本和快速操作时的焦点及过期反馈。
- 请对照 P7 同视口、主题、字号、密度复核桌面和独立 Web，覆盖 850、480、390px、紧凑与触摸、键盘、正常与减动、长金额和图表缩放。恢复另需实测文件损坏、时区冲突、撤权、确认回执中断和取消后原账本未变。

### 未运行的验证

按 task06 约定，Lead 独占验证额度。本轮未运行任何单测、Playwright、类型检查、lint、构建、安装、开发服务、截图或人工界面验证。以下用例仅完成编写或列为待复跑，无通过结论。

### 待 Lead 串行执行

按主树资源门槛逐条执行，每次一项。新增或调整的重点用例如下。

- plugins/ledger/test/motion-adoption.test.tsx 的 U07 三例覆盖业务月、闰年与跨年、超大金额精确终值、仅更新变化项、减少动效、JPY 和 KWD 两端精度。
- tests/e2e/workflows/ledger.spec.ts 新增「U07 快捷记账校验与取消，摘要、流水、账户和报表按同一笔核对」「U07 Web 跨月快切后核对排序、窄栏图表与表格，换账本重置期间」「U07 跨币转账拒绝截断，分别按日元和科威特第纳尔核对两端」。L9 独立 Web 恢复补充核对源与目标、取消再预览。U05 核对拆分显示和流水符号。
- 复跑 ledger-ux10 的「账本即时筛选、流水撤销和独立 Web 报表下钻」、T3 的「双表 390px 五种状态与固定操作列」、U03 的「快捷操作逐项展开、中途逆放和记账取消」。账本既有 L1–L5、L8、L9 和 P02 对应选账、凭证、导入、平账、报表、贷款原流水、恢复和时区切换。

    $env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
    $env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
    pnpm exec vitest run plugins/ledger/test/motion-adoption.test.tsx
    pnpm exec vitest run plugins/ledger/test/money.test.ts
    pnpm exec vitest run plugins/ledger/test/report-charts.test.ts
    pnpm exec vitest run plugins/ledger/test/backup-engine.test.ts
    pnpm e2e tests/e2e/workflows/ledger.spec.ts -g 'U07|U05|L[1-5] |L8 |L9 |P02' --workers=1
    pnpm e2e tests/e2e/workflows/ledger-ux10.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/t3-ui-03-tables.spec.ts -g 'T3 双表 390px' --workers=1
    pnpm e2e tests/e2e/workflows/u03-home.spec.ts -g 'U03 快捷操作逐项展开' --workers=1

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/07-ledger.md)。
