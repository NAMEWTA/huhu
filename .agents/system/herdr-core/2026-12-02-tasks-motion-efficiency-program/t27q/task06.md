# Task 06: 第二轮视觉 P0/P1 · Tasks 关系图、详情、批量、复制与派发
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report06.md`，完成输出 `DONE t27q`。
- 工作树 `/home/wta/projects/huhu-program-work`（feat/tasks-motion-efficiency），改动留在共享工作树由 Lead 提交；不跑 E2E/构建/lint/knip/截图，单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。严格按已确认原型 v2 落位，不自创设计，不删减功能入口。
- 依据：第二轮视觉审查 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b1.md`…`b4.md` 中对应行；并排图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/<状态>.pair.jpg`（左原型、右实机）；状态采集步骤见 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/states.md` 与 `tests/e2e/visual-stage1.spec.ts`。
- `tests/e2e/visual-stage1.spec.ts` 可能有多名 worker 同时改不同状态块：每次编辑前重读文件，只改自己状态的块，用精确字符串替换。
- **可写范围**：plugins/tasks 的 TaskGraphView/graph 样式、TaskDetail/TaskDependencyPanel/派发区、TaskRows、TaskOrganization、复制分类逻辑的排序位置、对应单测；visual-stage1.spec.ts 中 tasks-graph*、tasks-completed、tasks-detail*、tasks-batch、tasks-copy、tasks-dispatch、tasks-chain 状态块。分类树与表单归 t27v，不改。
1. **tasks-dispatch（P0）**：原型详情的「Agent 执行」区含派发标记、最早派发、执行资格「等待前置」和灰色「派发给 Agent」按钮。实机现在在顶部另起「暂不可派发」块，重复列出两遍前置并暴露原始任务 ID。按原型把不可派发原因收进 Agent 执行区（执行资格行 + 禁用按钮 + 可读的原因提示，不显示原始 ID、不重复），并在采集中把该区滚入可见区。
2. **tasks-graph / -narrow**：连线按原型为细直线，去掉明显箭头（方向由布局与「查看连线」列表表达）；保留键盘与可达名称。
3. **tasks-completed**：标题右侧「批量选择」文字改为原型的方框勾选图标按钮（带可达名称）。
4. **tasks-detail**：选中任务行尾按原型显示展开箭头，不常显省略号（行操作悬停/聚焦出现）。**tasks-detail-narrow-dark**：去掉额外的返回行，按原型把返回放进详情头部；首屏露出后续条目。
5. **tasks-batch**：行首勾选框按原型为描边样式（选中态仍清楚）。
6. **tasks-copy**：副本在树中紧跟源分类；第三行不显示额外浅底与常显省略号。
- 报告逐条写改动、依据、单测结果和需 Lead 重跑的 E2E/重采状态。