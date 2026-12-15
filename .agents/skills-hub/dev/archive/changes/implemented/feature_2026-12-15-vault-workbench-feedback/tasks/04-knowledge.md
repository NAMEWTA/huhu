# 04　证据、Wiki、记忆与草稿使用内部根

[实施记录](../evidences/04-knowledge.md) · [S1 规格](../spec.md#s1) · V4、V6、V8。见[原始反馈](../brief.md)、[现状与复用依据](../baseline.md)及[统一约束](../plan.md#rules)。

直接依赖　无。

负责 KnowledgeCatalog、受管根登记、知识读写与授权、索引、遗忘、根路径冲突、包和同步策略及知识说明。只允许模块选择的受管子树，保留用户原文路径与明确选择的输出位置。

## 计划验收场景

下列为规划时的场景。实际运行范围、观察结果与限制见本票[实施记录](../evidences/04-knowledge.md)与[整合报告](../evidence.md)。

- 从普通笔记构建 Wiki，生成证据、记忆、技能草稿。查阅来源与引用、维护后重启，输出只在内部根，自建 Wiki 和 Evidence 内容不变。
- 遗忘后重建与导出均不复现内容。无权限读取、受保护链接和冲突写入被拒绝，不能回退到库根。
- 核对实际 Git 候选和包清单，知识授权与排除策略保持，受管根之外的内部状态不可读。

## 验证入口

- 现有单测入口为 `plugins/notes/test/knowledge-wiki.engine.test.ts`。按改动补行为用例。
- 在 `tests/e2e/knowledge/wiki-first-build.spec.ts` 补充或调整“知识生成不占用自建目录”，由 Lead 串行执行。以界面操作和实际副作用为准。
