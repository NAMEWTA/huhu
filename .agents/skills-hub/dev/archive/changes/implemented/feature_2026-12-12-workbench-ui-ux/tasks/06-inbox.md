# 06　按对象处理收件

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J07 · B06、B07、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

快速收件、搜索、完整编辑及转为不同对象，选中范围和处理结果明确。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责列表、详情、转换面板及批量工具。转档案、归档、转任务与删除分别保留现有入口和结果语义。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[plugins/inbox/src/ui](../../../../../../../../plugins/inbox/src/ui)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [inbox](../prototype/index.html#inbox)、[inbox-create](../prototype/index.html#inbox-create)、[inbox-bulk](../prototype/index.html#inbox-bulk)、[inbox-task](../prototype/index.html#inbox-task)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[inbox.js](../prototype/js/plugins/inbox.js)、[modules.css](../prototype/css/modules.css)，定位到 `pages.inbox`、`actions.convert`、`archiveMany` 和 `.inbox-detail`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 由[转为档案](../prototype/index.html#inbox-archive)选择非默认类型、填写字段。取消或重名不能改变来源，成功仅创建一个目录，目标链接打开该记录。核对来源回跳、撤权、重复提交与“已归档”队列区分。与 U04 共用档案标识和字段定义。
- [ ] 把已挂载的快速捕获交给 02、03 复用。接[原收件箱失败](../../process_2026-12-13-seven-integrated-verification/tasks/01-web.md)的两条 ID，逐步核对点击、选中、缩窄、返回和读回，不能把列表位置当记录身份。
- [ ] 按[M03、M04](../motion.md)复核已确认的交互。从加号和快速捕获快捷键打开同一表单。取消再进核对草稿。用方向键切换筛选、进入详情再返回，焦点与所选对象一致，转为任务只创建一次。
- [ ] 从一条长记录打开详情，改标题后回列表。筛选两条执行批量动作，核对范围。打开转换检查来源和目标。
- [ ] 先取消再完成一次转任务，从目标读回，原条目按已有规则更新。必填项不完整、列表为空和窄窗返回仍能继续整理。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [inbox-ux08](../../../../../../../../tests/e2e/workflows/inbox-ux08.spec.ts)、[inbox-long-list](../../../../../../../../tests/e2e/workflows/inbox-long-list.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
