# 07　记账后在明细核对金额

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J08 · B08、B09、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

在同一账本录入，能在明细、摘要、账户与报表之间核对同一笔交易。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责账本导航、摘要、表格、表单、报表和备份页面。保留币种、金额精度、统计时段和恢复保护。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[plugins/ledger/src/ui](../../../../../../../../plugins/ledger/src/ui)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [ledger](../prototype/index.html#ledger)、[ledger-create](../prototype/index.html#ledger-create)、[ledger-records](../prototype/index.html#ledger-records)、[ledger-reports](../prototype/index.html#ledger-reports)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[ledger.js](../prototype/js/plugins/ledger.js)、[workspaces.css](../prototype/css/workspaces.css)，定位到 `pages.ledger`、`entryEditor`、`balance`、`trend` 与 `.summary`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按[M03、M04](../motion.md)复核已确认的交互。从加号进入记一笔，核对当前账本和默认值。切换月份时仅变化的金额反馈，币种、正负号、整数、小数与两位精度可辨。和原流水逐笔对齐。
- [ ] 录入带小数的支出，核对正负号、单位、小数位、排序与筛选，切换时段和窄栏检查图表尺寸更新。
- [ ] 用无效金额尝试提交，留在原表单。取消后无流水变化。更换账本、备份恢复预览均明确作用对象。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [ledger-ux10](../../../../../../../../tests/e2e/workflows/ledger-ux10.spec.ts)、[ledger](../../../../../../../../tests/e2e/workflows/ledger.spec.ts)、[t3-ui-03-tables](../../../../../../../../tests/e2e/workflows/t3-ui-03-tables.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
