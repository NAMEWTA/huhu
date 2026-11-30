# U02 统一日期、日期时间、时刻与区间组件

用 React Aria Components 1.22.1 实现 Huhu 的日期组件族，替换全部共享调用方和 16 处原生输入，删除旧组件。

- **规格范围**　规格 §2.5，审计 D1–D3。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　U00 的原型确认；与 U01 共用输入框尺寸变量。
- **实施范围**　`packages/ui` 新组件，`@internationalized/date` 与 `HostDateField` 的映射；6 个共享调用方与 16 处原生输入；删除 `DateInput`、`DateCalendar`、`DateTimePicker` 与 `calendar-date.ts` 中不再使用的部分；新增禁止原生日期输入的 lint。

当前实现与参考：[DateTimePicker](../../../../../packages/ui/src/components/DateTimePicker.tsx) · [DateCalendar](../../../../../packages/ui/src/components/DateCalendar.tsx) · [HostDateField](../../../../../packages/ui/src/components/host-ui.ts#L42) · [React Aria DatePicker](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/DatePicker.tsx)。

## 验收

- [ ] date、instant、local-date-time 三种值往返无损；Asia/Taipei 之外再用一个有夏令时的时区，验证重复时刻的“较早/较晚”选择和不存在时刻的提示。
- [ ] 中文区域下分段顺序为年/月/日，键盘键入、方向键增减、清除、今天、Esc 关闭并返回焦点均可用；所有段与弹层控件高度一致。
- [ ] 全仓 grep 不再有原生日期输入；lint 对新违规报错。账本报表、任务、自动化、收件箱的原有日期用例全部改为新组件后通过。

## 验证入口

定向单测；E2E 由 Lead 按受影响 spec 运行。不做兼容：被替换的旧实现、样式与测试在同一提交删除。

[本票验收报告](../evidences/U02-date-time.md)
