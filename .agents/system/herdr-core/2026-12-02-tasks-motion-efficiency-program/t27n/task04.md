# Task 04: 收件箱与图片详情按原型 v2 落位（工作台动效）

- **工作树**：`/home/wta/projects/huhu-program-work`（`feat/tasks-motion-efficiency`）。同一工作树另有 3 名 worker 并行改 UI，**不得 commit、stash、reset、checkout，不改可写范围外的文件**；共享 CSS 文件只改属于你区域的选择器。Lead 统一提交。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report04.md`；写完后终端输出 `DONE t27n`。
- **Lead 正在跑 E2E**：`tests/e2e/{motion-perf,shell}.spec.ts`、`tests/e2e/workflows/{tasks-layout,safe-tags}.spec.ts`、`tests/e2e/knowledge/{compact-inbox,system-deletion}.spec.ts` 在约 20 分钟内只读；此后若需改这些 spec 以适配新 UI，可改，并在报告列出。
- **硬约束**：用户反复强调「该复制复刻的就复制复刻，不要自作主张；严格按已确认原型 v2 和产品设计规范落位，不能出现 UI 未实现的情况」。前端改动前先执行 `.agents/skills/zh-modern-web-guidance/SKILL.md` 的 search/retrieve。未发布阶段不做兼容，被替换的组件/样式同批删除。使用 `packages/ui` 现有原语和设计 token，不新造平行组件。单测加锁单文件 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`；不跑 E2E/构建/lint/knip/截图（截图由 Lead 重采并再审）。
- **视觉依据**：并排图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/<id>.pair.jpg`（左原型、右实机，可直接查看图片），原型截图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/proto/<id>.proto.png`，实机 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app/<id>.app.png`；视觉审查结论 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews/b{1,2,3}.md`；原型源码在对应 Change 的 `prototype/`（可直接读 HTML/CSS/JS 复制结构与样式数值），确认范围见 `prototype-review.md`、`spec.md`、`decisions.md`。
- **判定**：P0 必须修到与原型一致；P1 默认按原型修；只有当 spec/decisions/prototype-review 明确记录了与原型不同的产品决定时才保留，并在报告引用该条文。外壳差异（工作台标签栏、图标栏、状态栏）不计。
- **报告**：逐状态列出修前问题、修改（文件:行号）、对应原型依据、单测结果，以及需要 Lead 重采的状态 ID。

- **可写范围**：`plugins/inbox/src/ui/**`、`plugins/notes/src/ui/**` 中图片/附件详情相关文件、`packages/ui/src/components/{MasterDetailPane,CrossfadeSwitch,SwipeActionRow,SwipeCategoryBar,CollapsibleHeader,SharedElement}*`（以实际存在为准）及对应 css 与单测、`tests/e2e/knowledge/compact-inbox.spec.ts`（20 分钟后）。
- **原型**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/`（inbox.js、library.js、workbench.css、views.css）。

## 状态与审查结论
- **motion-01-inbox-push（P0）**：原型窄栏推入后是独立详情（返回、状态/来源/时间、大标题、正文、附件大图与文件条、归档/删除）。实机在推入态仍把「收件箱」页头、快速捕获输入、待处理事项挤在详情上方，图片缺失为空条。
- **motion-15-inbox-split**（实机采集失败但诊断图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app/motion-15-inbox-split.app.FAILED.png` 可见）：分栏时右侧详情上方同样叠着收件箱页头和捕获输入。核对原型分栏：页头/捕获归属哪一栏。
- **motion-02-image（P0）**：原型整幅横向主图在顶部；实机详情被压在右侧窄栏、左侧仍占目录和列表，底部信息被裁。
- **motion-16-image-collapsed（P0）**：原型折叠头图后显示紧凑标题与成组文件信息、说明、关联；实机主体近乎空白。
- **motion-03-tabs（P1）**、**motion-09-category（P1）**：右栏应是大标题+正文+横向预览的阅读排版，不要带边框大块容器及重复页头。
- **motion-13-reveal（P1）**：行左滑露出的红色删除块应与行同高、贴行右沿。
