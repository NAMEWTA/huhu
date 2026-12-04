# Task 04: Tasks 关系图、详情与批量模式按原型 v2 落位

- **工作树**：`/home/wta/projects/huhu-program-work`（`feat/tasks-motion-efficiency`）。同一工作树另有 3 名 worker 并行改 UI，**不得 commit、stash、reset、checkout，不改可写范围外的文件**；共享 CSS 文件只改属于你区域的选择器。Lead 统一提交。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report04.md`；写完后终端输出 `DONE t27q`。
- **Lead 正在跑 E2E**：`tests/e2e/{motion-perf,shell}.spec.ts`、`tests/e2e/workflows/{tasks-layout,safe-tags}.spec.ts`、`tests/e2e/knowledge/{compact-inbox,system-deletion}.spec.ts` 在约 20 分钟内只读；此后若需改这些 spec 以适配新 UI，可改，并在报告列出。
- **硬约束**：用户反复强调「该复制复刻的就复制复刻，不要自作主张；严格按已确认原型 v2 和产品设计规范落位，不能出现 UI 未实现的情况」。前端改动前先执行 `.agents/skills/zh-modern-web-guidance/SKILL.md` 的 search/retrieve。未发布阶段不做兼容，被替换的组件/样式同批删除。使用 `packages/ui` 现有原语和设计 token，不新造平行组件。单测加锁单文件 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`；不跑 E2E/构建/lint/knip/截图（截图由 Lead 重采并再审）。
- **视觉依据**：并排图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/<id>.pair.jpg`（左原型、右实机，可直接查看图片），原型截图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/proto/<id>.proto.png`，实机 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app/<id>.app.png`；视觉审查结论 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews/b{1,2,3}.md`；原型源码在对应 Change 的 `prototype/`（可直接读 HTML/CSS/JS 复制结构与样式数值），确认范围见 `prototype-review.md`、`spec.md`、`decisions.md`。
- **判定**：P0 必须修到与原型一致；P1 默认按原型修；只有当 spec/decisions/prototype-review 明确记录了与原型不同的产品决定时才保留，并在报告引用该条文。外壳差异（工作台标签栏、图标栏、状态栏）不计。
- **报告**：逐状态列出修前问题、修改（文件:行号）、对应原型依据、单测结果，以及需要 Lead 重采的状态 ID。

- **前置**：先完成 task03（采集脚本），再做本任务。
- **可写范围**：`plugins/tasks/src/ui/` 中 TaskGraphView*、task-graph*、TaskDetail*、TasksModule.tsx（页头、批量模式、列表/关系图切换区）、链式行与轨道行组件，及其 css 区块和单测；`tests/e2e/workflows/tasks-layout.spec.ts`（20 分钟后）。不改 TaskEditor/提醒/月历/分类树（t27v 负责）。
- **原型**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/`（app.js、actions.js、style.css）。

## 状态与审查结论
- **tasks-graph / tasks-graph-narrow（P0）**：原型节点紧贴工具条下方从左起排（窄屏竖排同样从左上起），图框高度随内容，不是大块空画布居中；图下有「查看连线 (N)」折叠入口（可读的连线列表）；节点样式：可做=绿底描边、等待=灰描边，标签「可做/等待」。工具条为「连线」「显示已完成」图标文字按钮。保持 React Flow + ELK（B8、D12：关系图不能砍），只改取景/尺寸/样式/补齐折叠列表。
- **tasks-detail / tasks-detail-narrow-dark（P1，结构差异大，按原型重排）**：原型详情：头部圆形完成钮+标题+状态 chip（可做）+「人工任务」；属性列表（分类/可做时间/截止/提醒）；「后续…今天截止」提示；「描述」块带「编辑」；「相关资源」文档链接条（橙色强调）；标签 chip；「前置」区「+ 添加前置」；「后续」区列表项带 ×，「+ 添加后续」。实机是「任务内容/Markdown」标签、纯文本引用、原生 select 的依赖区——按原型重做呈现，功能保留。
- **tasks-batch（P1）**：批量模式页标题替换为「已选 N 项」，操作条为原型的轻量样式，删除不要过度醒目。
- **tasks-rails（P1）**：页头列表/关系图切换与溢出菜单之间不要额外常驻「批量选择」「手工排序」按钮——按原型收进溢出菜单或原型对应位置。
- **tasks-chain（P1）**：父行末仅折叠箭头，后续行右侧用短状态标签。
