# 04 辨认卡片归属、一键创建任务与分类

**规格与来源**　T06–T10。使用 [T1–T6 共同样例](../spec.md)、[Issue 原文](../source/issue-27.md) 及[决策记录](../decisions.md)。

**直接依赖**　[02](02-folder-color-allocation.md) 的分类契约及 [03](03-tree-graph-and-selection.md) 的分类 UI 交接。核对用户确认的树行、徽标、新建路线。

**交付与验收**　统一各视图行、分类及普通标签、无归属、消歧与易读颜色。新建分类只填名称。Plus 带草稿和上下文进入详细新建；原有 Enter 和右端提交仍各只写一次。覆盖标签折行、独立点击目标、同名路径、IME 与创建失败。

**主要写入范围**　plugins/tasks/src/ui/TaskRows.tsx、FolderGlyph.tsx、TaskQuickAdd.tsx、TaskFolderEditor.tsx、相关共享主题及视图。跨票写同一文件时使用[批次交接顺序](../../process_2026-12-05-program-issues-21-24-25/program.md)。

**验证入口**　[task-rows.test.tsx](../../../../../../../../plugins/tasks/test/task-rows.test.tsx) · [task-quick-add.test.tsx](../../../../../../../../plugins/tasks/test/task-quick-add.test.tsx)。实施者每次只运行一份受影响单测，补写对应验收用例。E2E 与截图由 Lead 统一执行。 [原型路线与确认范围](../prototype-review.md)
