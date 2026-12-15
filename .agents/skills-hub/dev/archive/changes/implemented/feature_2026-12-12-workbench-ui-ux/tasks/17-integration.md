# 17　逐页对照最终产品并核验操作闭环

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J01–J20 · A–G、M01–M05、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

在同一候选版本上逐项核对用户确认过的视图、操作和保留功能。

## 开工条件和范围

- 直接依赖[03](03-home.md)、[04](04-notes.md)、[05](05-tasks.md)、[06](06-inbox.md)、[07](07-ledger.md)、[08](08-mail.md)、[09](09-terminal.md)、[10](10-remote.md)、[11](11-automations.md)、[12](12-capabilities.md)、[13](13-safe.md)、[14](14-versioning.md)、[15](15-system.md)、[16](16-web.md) 的可运行成果和对应验收记录。
- 由 Lead 汇总各票实际结果。确认设计修改全部落在项目既有层，演示支架、假数据和对照开关不进入产品。遇到差异回到所属票修正。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[tests/e2e](../../../../../../../../tests/e2e) · [packages/workbench/src](../../../../../../../../packages/workbench/src)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [home](../prototype/index.html#home)、[home-catalog](../prototype/index.html#home-catalog)、[tasks-detail](../prototype/index.html#tasks-detail)、[theme-claude-dark](../prototype/index.html#theme-claude-dark)、[web](../prototype/index.html#web)、[phone-390](../prototype/index.html#phone-390)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[layers.js](../prototype/js/core/layers.js)、[layers.css](../prototype/css/layers.css)、[tokens.css](../prototype/css/tokens.css)、[tools.js](../prototype/js/review/tools.js)、[shell.js](../prototype/js/core/shell.js)、[home.css](../prototype/css/home.css)，定位到 `modal`、`dismiss`、`closeMenu`、`restoreTrigger`、`.dialog-footer` 和 `:focus-visible`、`measure`、`setLook`、`.widget` 及 `.btn`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 把 [P7 四入口](../prototype/README.md#从四张反馈图开始)纳入组合 02、03。分别核对桌面与窄屏、无权和真实失败。产品档案落盘、SSH 连接数与 Git 只读预览必须使用独立真实夹具，原型走查不计为实机证据。
- [ ] 按[D21](../decisions.md#d21-侧栏和按钮跟随主题)联验 01、02、03、16。在四主题各两种明暗中，从设置预览进入工作台，对照侧栏、主按钮、快捷菜单和窄屏抽屉。记录实际计算颜色与交互结果。
- [ ] 按[本批测试范围](../../process_2026-12-13-program-system-alignment/validation.md#本批测试范围)逐项映射全部已确认场景，本机可测项取 P7 同状态证据，不可测项逐项记原因。A09 的六套归档原型只用于历史回归。结合 03、13、16 在窄屏复验加号、末卡和账号逐层返回。四个快捷动作分别取消、提交和读回，快速捕获转任务只产生一个目标。
- [ ] 按[M01–M05](../motion.md)复核已确认的交互。逐个已确认场景记录对应产品入口、前置状态、关键中间帧、终点、反向、中断、减少动效、功能结果和证据。已确认原型有的都要做，漏项、改动业务和仅有静态终态均不得销项。
- [ ] 同机同内容逐页量尺。对齐图形边界、触摸命中、暗色、缩小、动效、焦点、取消和恢复。重走收件转任务、从工作台打开笔记、网页与桌面互读、布局保存重开。
- [ ] 核对所有可达命令与条件入口。逐一解释新增、缺少或禁用的动作，对未测真机、外部服务与平台分列。不得修改基线掩盖差异，不以截图替代数据结果。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [ux-matrix](../../../../../../../../tests/e2e/workflows/ux-matrix.spec.ts)、[a09-screen-pairs](../../../../../../../../tests/e2e/workflows/a09-screen-pairs.spec.ts)、[ui09-native-ime](../../../../../../../../tests/e2e/workflows/ui09-native-ime.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
