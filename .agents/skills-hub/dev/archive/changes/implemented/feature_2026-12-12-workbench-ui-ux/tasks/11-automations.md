# 11　按计划追溯触发和结果

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J12 · C05、C06、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

从计划目录到表单、启停、触发记录和运行结果，始终能辨认操作对象与结果。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责自动化目录、过滤、批量操作、编辑与记录。不改调度时区、权限、运行器和虚拟表格的索引。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[plugins/automations/src/ui](../../../../../../../../plugins/automations/src/ui)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [automations](../prototype/index.html#automations)、[automations-detail](../prototype/index.html#automations-detail)、[automations-history](../prototype/index.html#automations-history)、[automations-results](../prototype/index.html#automations-results)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[automations.js](../prototype/js/plugins/automations.js)、[shell.css](../prototype/css/shell.css)，定位到 `pages.automations`、`actions.jobNew`、`actions.runJob` 及 `.table-wrap`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 用[归档资格与时间线](../../feature_2026-12-12-markdown-wiki-memory/archive.md)的计划、发生和结果样例走详情及返回。暂停、等待、无变化和实际成功分开表示。与 Wiki 08 联调两处手动运行，核对发生 ID、排期及磁盘。
- [ ] 按[M01、M02](../motion.md)复核已确认的交互。开关反馈以真实启停结果为准。检查等待、运行、取消和失败文案，禁止提前画勾。查看记录后返回同一计划，虚拟行和滚动位置不漂移。
- [ ] 在受控计划上改筛选和排序，打开详情后核对触发方式与计划。暂停、恢复后列表状态与详情一致。
- [ ] 取消确认不会执行。无目标与错误参数可就地修正。仅用无外部副作用的计划验证记录与结果，运行失败不能显示成成功。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [automations-ux09](../../../../../../../../tests/e2e/workflows/automations-ux09.spec.ts)、[automation-workbench-actions](../../../../../../../../tests/e2e/workflows/automation-workbench-actions.spec.ts)、[automation-forms](../../../../../../../../tests/e2e/workflows/automation-forms.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
