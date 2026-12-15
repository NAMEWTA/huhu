# 04　继续编辑与查找资料

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J05 · B01–B03、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

在知识库切换文档、阅读、源码和档案，编辑上下文连续。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责知识库文档视图、资料树、检索、Wiki、记忆与档案布局。编辑器坐标系、输入法和文件服务保持原约定，工作台卡片由 03 负责。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[plugins/notes/src/ui](../../../../../../../../plugins/notes/src/ui) · [packages/editor](../../../../../../../../packages/editor)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [notes](../prototype/index.html#notes)、[notes-editor](../prototype/index.html#notes-editor)、[notes-read](../prototype/index.html#notes-read)、[notes-source](../prototype/index.html#notes-source)、[notes-archives](../prototype/index.html#notes-archives)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[notes.js](../prototype/js/plugins/notes.js)、[modules.css](../prototype/css/modules.css)，定位到 `pages.notes`、`noteTree`、`guardNote`、`viewer`、`.doc-canvas` 及 [archiveUI](../prototype/js/plugins/archives.js) 与[档案样式](../prototype/css/archives.css)。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 从[张三](../prototype/index.html#notes-person)新增字段、填写值、改名，通过 `index.md` 更新正文。校样子目录新建笔记、普通文件、文件夹、添加附件。文件树及档案视图读回同一内容，返回保留记录和路径。切到另一条记录只共享模板。验证重名、取消、外改、保存失败、删除恢复和受限附件。
- [ ] 提供打开 NewNoteDialog 的既有表单路径。按 [J05](../spec.md)核对 Wiki、记忆、来源侧栏、候选与重建入口。使用[知识路由](../../feature_2026-12-12-markdown-wiki-memory/tasks/04-recall.md)的命中和覆盖样例检查“有记忆无 Wiki”、过期和拒绝。受邀 Web 不发审核请求，缺口不触发原文查询。
- [ ] 按[M03、M04](../motion.md)复核已确认的交互。从工作台「新建」进知识库，从[快捷操作](../prototype/index.html#home-quick)进新建笔记，分别核对原焦点、路径与命令。切换编辑模式时保留选区、内容和未保存提示。
- [ ] 默认宽度下五个筛选项完整，切换视图和路径过滤后能打开指定文件。编辑并在阅读和源码视图核对保存内容。
- [ ] 收窄侧栏、切换工作区，检查长路径、空结果、附件和档案列表。取消重命名或新建，不应产生额外文件或清空当前正文。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [session-archives](../../../../../../../../tests/e2e/knowledge/session-archives.spec.ts)、[workbench-knowledge](../../../../../../../../tests/e2e/workflows/workbench-knowledge.spec.ts)、[archives-tabs](../../../../../../../../tests/e2e/workflows/archives-tabs.spec.ts)、[viewers](../../../../../../../../tests/e2e/workflows/viewers.spec.ts)、[ui09-professional-content](../../../../../../../../tests/e2e/workflows/ui09-professional-content.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
