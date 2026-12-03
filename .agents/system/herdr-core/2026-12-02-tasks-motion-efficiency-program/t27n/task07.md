# Task 07: 第二轮视觉 P0/P1 · 收件箱与图片
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report07.md`，完成输出 `DONE t27n`。
- 工作树 `/home/wta/projects/huhu-program-work`（feat/tasks-motion-efficiency），改动留在共享工作树由 Lead 提交；不跑 E2E/构建/lint/knip/截图，单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。严格按已确认原型 v2 落位，不自创设计，不删减功能入口。
- 依据：第二轮视觉审查 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b1.md`…`b4.md` 中对应行；并排图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/<状态>.pair.jpg`（左原型、右实机）；状态采集步骤见 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/states.md` 与 `tests/e2e/visual-stage1.spec.ts`。
- `tests/e2e/visual-stage1.spec.ts` 可能有多名 worker 同时改不同状态块：每次编辑前重读文件，只改自己状态的块，用精确字符串替换。
- **可写范围**：plugins/inbox/src/ui/**、plugins/knowledge 的图片详情页（motion-02/16）、plugins/mail 的空状态（motion-04）及对应单测；visual-stage1.spec.ts 中 motion-01/02/03/04/09/13/15/16 状态块。外壳与共享 overlay 归 t27p。
1. **motion-03-tabs（P0）**：采集须先选中「海岸踏查的取景笔记」，再打开首页/知识库标签后切回收件箱，终态右栏显示该记录与图片卡（收件箱保活已由 t27p 实现，应保留选择）。
2. **motion-13-reveal**：滑出的红色删除键贴行右边界，展开行与选中底色连成一体，按原型。
3. **motion-16-image-collapsed / motion-02-image**：收起头图后标题下间距与原型一致；文件信息区宽度与原型一致。原型「取景记录/现场备注/关联收集」来自示例数据，实机无对应元数据时不虚构，报告注明。
4. **motion-04-rail**：邮箱账户空状态图标按原型用暖色徽标，空状态卡高度按原型。
5. motion-01 的转换操作行、motion-09/15 的收集输入与搜索条是已有功能入口，保留，不需修改；如有间距可按原型收紧但不移除。
- 报告逐条写改动、依据、单测结果和需 Lead 重跑的 E2E/重采状态。