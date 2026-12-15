# 03　收件箱与评论归入当前库

[实施记录](../evidences/03-inbox-comments.md) · [S1 规格](../spec.md#s1) · V3、V6、V8。见[原始反馈](../brief.md)、[现状与复用依据](../baseline.md)及[统一约束](../plan.md#rules)。

直接依赖　[01](01-managed-tasks.md) 的语义目录解析和受限刷新，并使用 [02](02-archives.md) 的档案目标路径。

负责 capture、comment 及其保留引用，覆盖收件箱操作日志、转换回执、笔记锚点、重建和包选择。沿用前置任务的目录与链接约定。同步收件箱与评论说明。

## 计划验收场景

下列为规划时的场景。实际运行范围、观察结果与限制见本票[实施记录](../evidences/03-inbox-comments.md)与[整合报告](../evidence.md)。

- 采集两项，分别转任务和档案，回跳和重开能找到目标，重试不重复创建。模拟转化冲突，原条目仍可处理。
- 新增评论、回复、修改原文、解决后重开，锚点与状态一致。导出恢复后评论仍对应原笔记。
- 根部没有新 Inbox 或 Comments。自建同名目录仍可正常使用。

## 验证入口

- 现有单测入口为 `plugins/inbox/test/service.test.ts`。另核对 `plugins/notes/test/comments.test.ts`。按改动补行为用例。
- 在 `tests/e2e/workflows/inbox-u06.spec.ts` 补充或调整“收件箱转化与评论重开保持关联”，由 Lead 串行执行。以界面操作和实际副作用为准。
