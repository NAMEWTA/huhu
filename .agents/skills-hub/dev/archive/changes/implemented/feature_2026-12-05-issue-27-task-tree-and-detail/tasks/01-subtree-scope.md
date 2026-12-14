# 01 统一分类范围与任务投影

**规格与来源**　T01–T03。使用 [T1–T6 共同样例](../spec.md)、[Issue 原文](../source/issue-27.md) 及[决策记录](../decisions.md)。

**直接依赖**　无。可先交付计算契约和单测。

**交付与验收**　复用父优先的 folderScope，根的集合含 null。把共享范围供列表和关系图调用，按任务 ID 去重，保留现有完成日期及拓扑顺序。用共同样例核对 A、叶子、空类和根，图只补直接外部邻居。根包含引用未知分类 ID 的任务并单列其「分类不可用」归属；使用模型夹具验证列表、图和计数一致，保留原始 folderId。当前选中与展开保持独立。此票交付纯数据路径；可视树和勾选在 03 接入。

**主要写入范围**　plugins/tasks/src/shared/folders.ts、ui/task-lists.ts、ui/graph-scene.ts。跨票写同一文件时使用[批次交接顺序](../../process_2026-12-05-program-issues-21-24-25/program.md)。

**验证入口**　[task-lists.test.ts](../../../../../../../../plugins/tasks/test/task-lists.test.ts) · [task-graph-scene.test.ts](../../../../../../../../plugins/tasks/test/task-graph-scene.test.ts)。实施者每次只运行一份受影响单测，补写对应验收用例。E2E 与截图由 Lead 统一执行。 [原型路线与确认范围](../prototype-review.md)
