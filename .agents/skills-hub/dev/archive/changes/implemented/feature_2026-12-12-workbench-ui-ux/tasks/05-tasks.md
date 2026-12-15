# 05　录入与完成任务

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J06 · B04、B05、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

快速录入、打开详情、调整计划、完成再撤销，日历与关系图保留对象定位。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责任务模块页内结构与工具，卡片入口归 03。保留虚拟行、拖动、关系图缩放、捕获与快捷键。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[plugins/tasks/src/ui/tasks.css](../../../../../../../../plugins/tasks/src/ui/tasks.css) · [plugins/tasks/src/ui/task-graph.css](../../../../../../../../plugins/tasks/src/ui/task-graph.css)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [tasks](../prototype/index.html#tasks)、[tasks-create](../prototype/index.html#tasks-create)、[tasks-detail](../prototype/index.html#tasks-detail)、[tasks-calendar](../prototype/index.html#tasks-calendar)、[tasks-graph](../prototype/index.html#tasks-graph)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[tasks.js](../prototype/js/plugins/tasks.js)、[widgets.js](../prototype/js/core/widgets.js)、[modules.css](../prototype/css/modules.css)，定位到 `pages.tasks`、`taskEditor`、`toggleTask`、`taskGraph` 及 `.task-row`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 保留两行分组的长列表与前插时首批身份，核对焦点、展开、图上空格操作及详情退场。结合[七项补验](../../process_2026-12-13-seven-integrated-verification/tasks/01-web.md)记录反馈与完整过渡，性能 04/05 不能用静态替换动画。
- [ ] 按[M02–M04](../motion.md)复核已确认的交互。从加号新建任务。完成时只在目标和成功反馈画勾，观察数量更新，撤销后目标与计数恢复。核对五秒窗口、依赖确认与立即完成各自的原逻辑。
- [ ] 输入中文长标题，创建后从详情修改日期、优先级并在日历和列表查看。测完成外框、圆点与打开行的独立命中。
- [ ] 从一个分组完成，立即撤销，再收起分组。更改筛选或快速点击时无重复记录。空标题不得新增，未提交修改按原规则退出。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [tasks-ux06](../../../../../../../../tests/e2e/workflows/tasks-ux06.spec.ts)、[tasks-motion-combo](../../../../../../../../tests/e2e/workflows/tasks-motion-combo.spec.ts)、[tasks-layout](../../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
