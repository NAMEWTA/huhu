# Task 04: 第二轮视觉 P0/P1 · Tasks 表单、分类树、月历、提醒与账本导入
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/report04.md`，完成输出 `DONE t27v`。
- 工作树 `/home/wta/projects/huhu-program-work`（feat/tasks-motion-efficiency），改动留在共享工作树由 Lead 提交；不跑 E2E/构建/lint/knip/截图，单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。严格按已确认原型 v2 落位，不自创设计，不删减功能入口。
- 依据：第二轮视觉审查 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b1.md`…`b4.md` 中对应行；并排图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/<状态>.pair.jpg`（左原型、右实机）；状态采集步骤见 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/states.md` 与 `tests/e2e/visual-stage1.spec.ts`。
- `tests/e2e/visual-stage1.spec.ts` 可能有多名 worker 同时改不同状态块：每次编辑前重读文件，只改自己状态的块，用精确字符串替换。
- **可写范围**：plugins/tasks 的新建表单、提醒、月历、分类树（TasksNav/FolderGlyph 及样式）、plugins/ledger 导入弹窗的文件选择控件、visual-stage1.spec.ts 中 tasks-* 夹具/采集与 tasks-new-*、tasks-calendar、tasks-reminder、tasks-empty、motion-ledger-import 状态块，以及对应单测。
1. **tasks-new-agent（P0）**：原型首屏可见「Agent 执行目标」及已选值。收紧表单节奏使其与原型一致（字段间距、标签输入高度、正文初始高度），并在采集中把执行目标滚入可见区（表单本身可滚动是规格允许的）；终态须能看见已选 Space／CLI。
2. **分类树彩色图标（b1/b2 多条 P1）**：产品已支持文件夹外观（FolderGlyph icon/color）。在视觉夹具里按原型 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/model.js` 的文件夹外观设置同等图标与颜色（用产品现有外观集合中最接近的值，报告列出映射）；若 FolderGlyph 渲染与原型样式（彩色填充图标）不同，按原型修。
3. **tasks-empty / tasks-rails**：选中分类行不常显行操作组，仅悬停或键盘聚焦时出现（保证键盘可达）。
4. **tasks-calendar**：快速添加与月历间多出的日期提示行，按原型移除或并入（保留「快速添加带入所选日」语义，可用 placeholder 或现有胶囊表达）。
5. **tasks-reminder**：日期输入焦点描边与原型一致；提交按钮为实色主按钮（若因未改动禁用，采集时填好值使其为可用态，或说明）。
6. **tasks-new-personal**：时区行与表单内滚动条——查 spec 是否要求在表单显示时区；不要求则按原型去掉（时区仍由工作台全局设置解释），要求则在报告给出条文。正文框下边界完整露出。
7. **motion-ledger-import**：文件选择不显示原生英文按钮和“未选择文件”，改为项目现有按钮样式的文件选择（保留原生 input 的可达性，如 visually-hidden + label 按钮），显示所选文件名。
- 报告逐条写改动、依据文件行号、单测结果和需 Lead 重跑的 E2E/重采状态。