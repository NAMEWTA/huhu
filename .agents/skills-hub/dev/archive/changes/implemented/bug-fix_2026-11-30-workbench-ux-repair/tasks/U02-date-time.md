# U02 统一日期、日期时间、时刻与区间组件

用 React Aria Components 1.22.1 实现 Huhu 的日期组件族，替换全部共享调用方和 15 处原生输入，删除旧组件。

- **规格范围**　规格 §2.5，审计 D1–D3。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　U00 的日期原型已确认，可直接开始。沿用现有输入框尺寸变量，与 U01 分开写入。
- **实施范围**　`packages/ui` 新组件，`@internationalized/date` 与 `HostDateField` 的映射；6 个文件中的 9 处共享组件调用与 15 处原生输入；删除 `DateInput`、`DateCalendar`、`DateTimePicker` 与 `calendar-date.ts` 中不再使用的部分；新增禁止原生日期输入的 lint。

当前实现与参考：[DateTimePicker](../../../../../../../../packages/ui/src/components/DateTimePicker.tsx) · [DateCalendar](../../../../../../../../packages/ui/src/components/DateCalendar.tsx) · [HostDateField](../../../../../../../../packages/ui/src/components/host-ui.ts#L42) · [React Aria DatePicker](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/DatePicker.tsx)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#工作台界面)

## 验收

- [x] date、instant、local-date-time 三种值往返无损；Asia/Taipei 之外再用一个有夏令时的时区，验证重复时刻的“较早/较晚”选择和不存在时刻的提示。
- [x] 中文区域下分段顺序为年/月/日，键盘键入、方向键增减、清除、今天、Esc 关闭并返回焦点均可用；所有段与弹层控件高度一致。
- [x] 在产品源码中按 JSX 元素核对原生日期输入已替换（区分共享实现、上游快照、原型及 lint 反例）；lint 对新违规报错。账本报表、任务、自动化、收件箱的原有日期用例全部改为新组件后通过。

## 验证入口

实施者逐文件运行受影响的定向单测，现有入口为[宿主日期合同](../../../../../../../../apps/desktop/test/host-ui-contract.test.ts)。Lead 串行运行[UX05 窄窗日期字段](../../../../../../../../tests/e2e/workflows/workbench-pages.spec.ts)。补分段输入、区间以及夏令时重叠或缺失时刻的往返。

[本票验收报告](../evidences/U02-date-time.md)
