# 17　逐页对照最终产品并核验操作闭环

**待确认，未实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J01–J20 · A–F、M01–M05、[设计细则](../design.md)和[项目约束](../plan.md)。仅在[用户确认](../prototype-review.md)覆盖本项所需的页面及状态后实施。

在同一候选版本上逐项核对用户确认过的视图、操作和保留功能。

## 开工条件和范围

- 直接依赖[03](03-home.md)、[04](04-notes.md)、[05](05-tasks.md)、[06](06-inbox.md)、[07](07-ledger.md)、[08](08-mail.md)、[09](09-terminal.md)、[10](10-remote.md)、[11](11-automations.md)、[12](12-capabilities.md)、[13](13-safe.md)、[14](14-versioning.md)、[15](15-system.md)、[16](16-web.md) 的可运行成果和对应验收记录。
- 由 Lead 汇总各票实际结果。确认设计修改全部落在项目既有层，演示支架、假数据和对照开关不进入产品。遇到差异回到所属票修正。
- 现有入口以 4b3e1ad5c 为查询起点，实施时复核最新代码。[tests/e2e](../../../../../tests/e2e) · [packages/workbench/src](../../../../../packages/workbench/src)

## 体验基准

按 [P5 资源版本与确认范围](../prototype-review.md)打开 [home](../prototype/index.html#home)、[home-catalog](../prototype/index.html#home-catalog)、[tasks-detail](../prototype/index.html#tasks-detail)、[theme-claude-dark](../prototype/index.html#theme-claude-dark)、[web](../prototype/index.html#web)、[phone-390](../prototype/index.html#phone-390)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[layers.js](../prototype/js/core/layers.js)、[layers.css](../prototype/css/layers.css)、[tokens.css](../prototype/css/tokens.css)、[tools.js](../prototype/js/review/tools.js)、[shell.js](../prototype/js/core/shell.js)、[home.css](../prototype/css/home.css)，定位到 `modal`、`dismiss`、`closeMenu`、`restoreTrigger`、`.dialog-footer` 和 `:focus-visible`、`measure`、`setLook`、`.widget` 及 `.btn`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按[M01–M05](../motion.md)复核已确认的交互。逐个已确认场景记录对应产品入口、前置状态、关键中间帧、终点、反向、中断、减少动效、功能结果和证据。已确认原型有的都要做，漏项、改动业务和仅有静态终态均不得销项。
- [ ] 同机同内容逐页量尺。对齐图形边界、触摸命中、暗色、缩小、动效、焦点、取消和恢复。重走收件转任务、从工作台打开笔记、网页与桌面互读、布局保存重开。
- [ ] 核对所有可达命令与条件入口。逐一解释新增、缺少或禁用的动作，对未测真机、外部服务与平台分列。不得修改基线掩盖差异，不以截图替代数据结果。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [ux-matrix](../../../../../tests/e2e/workflows/ux-matrix.spec.ts)、[a09-screen-pairs](../../../../../tests/e2e/workflows/a09-screen-pairs.spec.ts)、[ui09-native-ime](../../../../../tests/e2e/workflows/ui09-native-ime.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
