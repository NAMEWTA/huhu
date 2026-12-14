# Task 01: Tasks 表单、提醒、月历与分类树按原型 v2 落位

- **工作树**：`/home/wta/projects/huhu-program-work`（`feat/tasks-motion-efficiency`）。同一工作树另有 3 名 worker 并行改 UI，**不得 commit、stash、reset、checkout，不改可写范围外的文件**；共享 CSS 文件只改属于你区域的选择器。Lead 统一提交。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/report01.md`；写完后终端输出 `DONE t27v`。
- **Lead 正在跑 E2E**：`tests/e2e/{motion-perf,shell}.spec.ts`、`tests/e2e/workflows/{tasks-layout,safe-tags}.spec.ts`、`tests/e2e/knowledge/{compact-inbox,system-deletion}.spec.ts` 在约 20 分钟内只读；此后若需改这些 spec 以适配新 UI，可改，并在报告列出。
- **硬约束**：用户反复强调「该复制复刻的就复制复刻，不要自作主张；严格按已确认原型 v2 和产品设计规范落位，不能出现 UI 未实现的情况」。前端改动前先执行 `.agents/skills/zh-modern-web-guidance/SKILL.md` 的 search/retrieve。未发布阶段不做兼容，被替换的组件/样式同批删除。使用 `packages/ui` 现有原语和设计 token，不新造平行组件。单测加锁单文件 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`；不跑 E2E/构建/lint/knip/截图（截图由 Lead 重采并再审）。
- **视觉依据**：并排图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/<id>.pair.jpg`（左原型、右实机，可直接查看图片），原型截图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/proto/<id>.proto.png`，实机 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app/<id>.app.png`；视觉审查结论 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews/b{1,2,3}.md`；原型源码在对应 Change 的 `prototype/`（可直接读 HTML/CSS/JS 复制结构与样式数值），确认范围见 `prototype-review.md`、`spec.md`、`decisions.md`。
- **判定**：P0 必须修到与原型一致；P1 默认按原型修；只有当 spec/decisions/prototype-review 明确记录了与原型不同的产品决定时才保留，并在报告引用该条文。外壳差异（工作台标签栏、图标栏、状态栏）不计。
- **报告**：逐状态列出修前问题、修改（文件:行号）、对应原型依据、单测结果，以及需要 Lead 重采的状态 ID。

- **可写范围**：`plugins/tasks/src/ui/` 中 TaskEditor*、TaskReminder*、TaskCalendar*、分类文件夹树（侧栏 TaskFolder*/folder tree）、TaskFilter* 及其 css 区块和单测。不改 TaskGraphView/TaskDetail/TasksModule 页头与批量（t27q 负责）。
- **原型**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/`（app.js、actions.js、style.css、icons.js）。

## 状态与审查结论
- **tasks-new-personal / tasks-new-agent（P1，结构差异大）**：原型是窄单列表单，字段顺序：标题、分类、类型（个人/Agent）、标签、日期、描述；Agent 执行目标放在通用字段末尾。实机为宽双列、日期挪到右列、底部「高级」折叠。按原型改为单列窄弹窗与原型字段顺序（功能字段全部保留；原型没有的字段放在原型对应分组的末尾，并在报告说明）。
- **tasks-reminder（P1）**：原型紧凑单列，时区紧跟时间标签；实机为宽双列。按原型改。
- **tasks-calendar（P1）**：原型月份居中、翻月箭头分列两侧、日期格无逐格边框；实机月份左对齐、日期带独立圆角格。按原型改。
- **tasks-next / tasks-copy / tasks-empty（P1）**：分类树原型用彩色图标区分文件夹（见原型 icons/style），行内只显示图标、名称、计数；实机每行常驻拖动柄与上下移动按钮——改为悬停/聚焦时出现或收进行菜单（保持键盘可达与 mo05 排序原语）。分组标题计数位置对齐原型。
