# 知识库、档案与查看器接入

按[全工作台适用规则](../spec.md#全工作台适用规则)接入：Notes 文件树与文档区、档案、知识来源/记忆/技能/检索、各类查看器。状态为待实施。[行为规格](../spec.md) · [确认范围](../prototype-review.md) · [本票验收记录](../evidences/08-notes.md)

**交付行为**　档案列表与记录页按 01/15 进退；知识记忆与技能的详情由覆盖抽屉改为分栏/推入；检查器分区、知识检索视图、HTML 预览模式用 03；新文件、新文件夹、档案分类、知识来源与记忆的表单和知识筛选用 05 居中弹窗；删除走 07；档案记录行用 13；档案分类字段排序用 14。只调用首批票交付的 `packages/ui` 原语，不另写过渡、抽屉或手势。

**直接依赖**　[01](01-shell.md)（同级渐变、抽屉）、[02](02-inbox-navigation.md)（推入/分栏、滑动分类）、[03](03-inbox-actions.md)（居中弹窗、删除确认、行左滑）、[05](05-home.md)（排序）、[07](07-mail.md)（分步条）交付的原语。

**代码入口与归属**　plugins/notes/src/ui/archives/ArchivesViews.tsx、TypeEditorDialog.tsx、KnowledgeMemory.tsx、KnowledgeSkills.tsx、KnowledgeSearch.tsx、KnowledgeSources.tsx、NoteInspector.tsx、viewers/HtmlPreview.tsx。业务数据、排序规则与回执仍归各模块。

**界面依据**　原型中对应规则的参考实现：[外壳](../prototype/workbench.js)、[收件箱](../prototype/inbox.js)、[首页](../prototype/dashboard.js)、[分步](../prototype/setup.js)。可见行为以用户实际确认的候选版本为准。

**验收路径**　编辑中切换分区不丢选区与输入法组合；档案记录返回原行；知识记忆宽窄切换保留选中；字段键盘排序与拖动结果一致；删除拒收与失败保留对象。每个模块逐项核对规格适用表中列出的落点和例外，宽窄两侧、键盘、减少动效各走一遍。

**生产验证入口**　tests/e2e/knowledge/journey.spec.ts、tests/e2e/knowledge/system-deletion.spec.ts、tests/e2e/knowledge/unified-recall.spec.ts。
