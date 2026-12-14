# U1 窄屏日期重开

t2f5 交回 t2dd。候选 3efa79d9d7c80ab30d1542bdf9bb8db59f463642，基线 07e9b7c09，独立分支 batch/seven-u1-calendar。原 batch/seven-compact-cpu 的提交保留。

主检出 temp/dev/2026-12-10-seven-release/visual-template-second.log 记录桌面采样成功。Web 已打开过英文月历，星期列表首项为 Sun，Esc 后焦点返回触发器；填入闰日后的年、月、日 aria-valuenow 断言通过。重开查 selected gridcell 超时。error-context.md 只记录外层断言与源码，缺少超时瞬间的 DOM、月份和宿主提交值，因此无法单凭该日志确定实际失败分支。

核对本机已锁定的 React Aria 源：useCalendarCell 把 aria-selected 置于 td[role=gridcell]，原断言有效；useDatePicker 向 Calendar 传入 state.dateValue，useCalendarState 初次从这个值创建 focusedDate，随后可见月份跟随 focusedDate。宿主直接将草稿的 due 作为受控日期。AnchoredPopover 关闭时立即退回焦点，保留月历子树直到动画结束。在此间编辑日期并重开，保留的子树可以继续显示旧月份，该路径与观察相符。

本提交在弹层保留期间区分再次打开，只重建新一轮日历对话框的子树。退出时保留原动画及触发器；已正常卸载的月历仍按原方式从当前值挂载。新增单测用未结算的退出动画固定重开时序，断言 2028-02-29 的 onChange、选中网格单元和 Escape 焦点。U1 原键盘、闰日、两种清除和焦点断言均保留。若同一断言仍失败，将附 u1-{host}-leap-day JSON，其中有 locale、字段值、分段、焦点、月份、触发器及网格 DOM。

git diff --cached --check 通过，工作树干净。按任务约定未跑单测、构建或 E2E。Lead 串行运行 pnpm exec vitest run packages/ui/test/date-fields.test.tsx；使用含本提交的桌面及 Web 制品运行 pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'U1 Inbox'。本轮实机归因和修复效果待复验。
