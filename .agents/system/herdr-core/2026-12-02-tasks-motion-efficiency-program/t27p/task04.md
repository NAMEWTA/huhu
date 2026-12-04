# Task 04: 工作台其余交互（首页翻卡、邮箱向导、导览、弹窗、抽屉、搜索、保险箱/账本）按原型 v2 落位

- **工作树**：`/home/wta/projects/huhu-program-work`（`feat/tasks-motion-efficiency`）。同一工作树另有 3 名 worker 并行改 UI，**不得 commit、stash、reset、checkout，不改可写范围外的文件**；共享 CSS 文件只改属于你区域的选择器。Lead 统一提交。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md`；写完后终端输出 `DONE t27p`。
- **Lead 正在跑 E2E**：`tests/e2e/{motion-perf,shell}.spec.ts`、`tests/e2e/workflows/{tasks-layout,safe-tags}.spec.ts`、`tests/e2e/knowledge/{compact-inbox,system-deletion}.spec.ts` 在约 20 分钟内只读；此后若需改这些 spec 以适配新 UI，可改，并在报告列出。
- **硬约束**：用户反复强调「该复制复刻的就复制复刻，不要自作主张；严格按已确认原型 v2 和产品设计规范落位，不能出现 UI 未实现的情况」。前端改动前先执行 `.agents/skills/zh-modern-web-guidance/SKILL.md` 的 search/retrieve。未发布阶段不做兼容，被替换的组件/样式同批删除。使用 `packages/ui` 现有原语和设计 token，不新造平行组件。单测加锁单文件 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`；不跑 E2E/构建/lint/knip/截图（截图由 Lead 重采并再审）。
- **视觉依据**：并排图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/<id>.pair.jpg`（左原型、右实机，可直接查看图片），原型截图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/proto/<id>.proto.png`，实机 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app/<id>.app.png`；视觉审查结论 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews/b{1,2,3}.md`；原型源码在对应 Change 的 `prototype/`（可直接读 HTML/CSS/JS 复制结构与样式数值），确认范围见 `prototype-review.md`、`spec.md`、`decisions.md`。
- **判定**：P0 必须修到与原型一致；P1 默认按原型修；只有当 spec/decisions/prototype-review 明确记录了与原型不同的产品决定时才保留，并在报告引用该条文。外壳差异（工作台标签栏、图标栏、状态栏）不计。
- **报告**：逐状态列出修前问题、修改（文件:行号）、对应原型依据、单测结果，以及需要 Lead 重采的状态 ID。

- **可写范围**：`packages/workbench/src/{home,launch,command-palette,shell}/**`（`shell/AppShell.tsx` 仅限抽屉呈现）、`packages/ui/src/components/{Dialog,FormDialog,Stepper,ConfirmDialog,Drawer,Select}*`（以实际存在为准，改共享原语要确认不破坏其他模块）、`packages/workbench/src/resources/SystemDeleteDialog.tsx`、`plugins/mail/src/ui/**`、`plugins/safe/src/ui/**`、`plugins/ledger/src/ui/**` 中导入向导、`plugins/ssh/src/ui/**` 中文件抽屉、`plugins/homecli/src/ui/**` 中新建 Space，及对应 css 与单测。
- **原型**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/`（dashboard.js、workbench.js、setup.js、review.js、workbench.css、views.css）。

## 状态与审查结论
- **motion-12-flip（P0）**：首页翻卡后的卡片目录底缘截掉最后一排卡片的操作按钮——目录需完整可见或可滚动到底；同时对照原型翻卡背面样式。
- **motion-11-mail-account / verify / folders（P1）**：原型是近方形紧凑居中弹层，步骤条左上紧凑；实机宽扁、步骤横铺三栏、底部按钮未露出/多一个独立按钮。按原型尺寸与布局改（mo07 分步条原语）。
- **motion-10-tour（P1）**：页码圆点应在底部左侧（与翻页按钮同一行），正文与按钮留白按原型。
- **motion-05-new（P1）**：新建捕获弹窗正文区高度与原型一致，去掉原型没有的说明行（若规格要求保留，引用条文）。
- **motion-05-filter（P1）**：筛选弹窗内下拉要有清晰描边与右端箭头（用 packages/ui Select 原语），底部按钮间距按原型。
- **motion-07-delete（P1）**：删除确认框按原型高度；取消为轻量文字操作。
- **motion-08-search（P1）**：搜索结果浮层为带浅色高亮行的纵向列表，层级与高亮按原型。
- **motion-06-drawer-dark（P1）**：抽屉入口数量/留白/高亮按原型（若实机入口来自真实模块清单，保留条目但按原型留白与高亮样式）。
- **motion-04-rail（P1）**：邮件无账户时为原型的单一空态区域。
- **motion-ssh-drawer / motion-ledger-import / motion-safe-entry（P1，参照通用样式）**：SSH 文件抽屉是否应为带遮罩的左侧浮层抽屉，以 mo 规格对 SSH 的条文为准；账本导入向导紧凑化；保险箱新建条目表单不应通高、次/主操作组在右下。
