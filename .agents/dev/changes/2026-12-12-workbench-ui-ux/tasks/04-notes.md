# 04　继续编辑与查找资料

**待确认，未实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J05 · B01–B03、[设计细则](../design.md)和[项目约束](../plan.md)。仅在[用户确认](../prototype-review.md)覆盖本项所需的页面及状态后实施。

在知识库切换文档、阅读、源码和档案，编辑上下文连续。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责知识库文档视图、资料树、检索、Wiki、记忆与档案布局。编辑器坐标系、输入法和文件服务保持原约定，工作台卡片由 03 负责。
- 现有入口以 4b3e1ad5c 为查询起点，实施时复核最新代码。[plugins/notes/src/ui](../../../../../plugins/notes/src/ui) · [packages/editor](../../../../../packages/editor)

## 体验基准

按 [P5 资源版本与确认范围](../prototype-review.md)打开 [notes](../prototype/index.html#notes)、[notes-editor](../prototype/index.html#notes-editor)、[notes-read](../prototype/index.html#notes-read)、[notes-source](../prototype/index.html#notes-source)、[notes-archives](../prototype/index.html#notes-archives)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[notes.js](../prototype/js/plugins/notes.js)、[modules.css](../prototype/css/modules.css)，定位到 `pages.notes`、`noteTree`、`guardNote`、`viewer`、`.doc-canvas` 及 `archives`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按[M03、M04](../motion.md)复核已确认的交互。从工作台「新建」进知识库，从[快捷操作](../prototype/index.html#home-quick)进新建笔记，分别核对原焦点、路径与命令。切换编辑模式时保留选区、内容和未保存提示。
- [ ] 默认宽度下五个筛选项完整，切换视图和路径过滤后能打开指定文件。编辑并在阅读和源码视图核对保存内容。
- [ ] 收窄侧栏、切换工作区，检查长路径、空结果、附件和档案列表。取消重命名或新建，不应产生额外文件或清空当前正文。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [workbench-knowledge](../../../../../tests/e2e/workflows/workbench-knowledge.spec.ts)、[archives-tabs](../../../../../tests/e2e/workflows/archives-tabs.spec.ts)、[viewers](../../../../../tests/e2e/workflows/viewers.spec.ts)、[ui09-professional-content](../../../../../tests/e2e/workflows/ui09-professional-content.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
