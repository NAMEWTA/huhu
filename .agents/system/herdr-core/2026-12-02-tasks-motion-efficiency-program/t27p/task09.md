# Task 09: 第二轮视觉 P1 · 共享遮罩、导览、抽屉、删除确认与搜索
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report09.md`，完成输出 `DONE t27p`。
- 工作树 `/home/wta/projects/huhu-program-work`（feat/tasks-motion-efficiency），改动留在共享工作树由 Lead 提交；不跑 E2E/构建/lint/knip/截图，单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。严格按已确认原型 v2 落位，不自创设计，不删减功能入口。
- 依据：第二轮视觉审查 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b1.md`…`b4.md` 中对应行；并排图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/<状态>.pair.jpg`（左原型、右实机）；状态采集步骤见 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/states.md` 与 `tests/e2e/visual-stage1.spec.ts`。
- `tests/e2e/visual-stage1.spec.ts` 可能有多名 worker 同时改不同状态块：每次编辑前重读文件，只改自己状态的块，用精确字符串替换。
- **可写范围**：packages/ui 的 overlay/Dialog 样式、packages/workbench 的导览、导航抽屉、全局搜索、SystemDeleteDialog 及对应单测；visual-stage1.spec.ts 中 motion-06/07/08/10 状态块。Tasks/Inbox 业务组件归其他 worker。
1. **遮罩**（motion-05/07/10/11 等多条）：原型弹窗背景只压暗不模糊，去掉共享 backdrop 的 blur（压暗程度按原型 workbench.css），所有 Dialog/FormDialog 一致。
2. **motion-10-tour**：去掉正文与底部导航之间原型没有的横线。
3. **motion-06-drawer-dark**：抽屉内当前模块（收件箱）按原型以暖色整行高亮。
4. **motion-07-delete**：确认对话框按原型用加粗的记录标题指明对象，不用项目符号列出文件路径（路径若规格要求展示，可作次级文字，给出条文）。
5. **motion-08-search**：结果面板首条按原型浅橙整行高亮（与键盘当前项一致）。
- 报告逐条写改动、依据、单测结果和需 Lead 重跑的 E2E/重采状态。