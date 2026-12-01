# task01.md v001 P01 桌面窗控与全仓选择框 → P03 任务行首唯一状态入口

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t24w
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t24w`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24w/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24w/report01.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P01-window-chrome-and-select.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P03-tasks-single-status-entry.md（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/v001-ui（分支 v001/ui）
- 接续依据 — 无


## 目标与输入

依次完成两张票，每张独立提交到分支 `v001/ui`：

1. **P01**：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P01-window-chrome-and-select.md`（R1 窗控透明合成 + WCO 几何；R2 全仓 82 文件选择框垂直居中，含 `DateFields.tsx` 月/年选择器）。
2. **P03**：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P03-tasks-single-status-entry.md`（任务列表行首删除 `CompletionCircle` 与只读仿圆，仅保留三态 `TaskStatusMenu`，含键盘与禁用规则）。

必读输入：
- 规格 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md` §1、§2（R1）、§3（R2）、§5（R4）；决定 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/decisions.md`；审计 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/audit.md` §1、§2、§4 与附录；原始反馈 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/source/feedback-2026-12-01.md`，用户截图原件 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-ux-repair/source-screenshots/01,02,04,08,09-*.png`。
- 已确认原型（实施基线，指纹 782f1908）：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype/index.html` 的 `#chrome` 与 `#tasks`，源码 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype/app/mod-chrome-select.js`、`mod-timezone-tasks.js`（任务部分）、`kit/proto-ui.css`（`@supports (appearance: base-select)` 选择框规则）、`kit/proto-ui.js`。原型实测截图 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-ux-repair/prototype-check/01,02,06,14-*.png`。
- 82 文件逐行清单：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md` 附录。
- 共享文件写权分工见 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/plan.md` 「并行归属与共享文件互斥」：本检出负责 `core.css`、`view-etc.css`、`ui.tsx`、九处 Select 局部 CSS、窗控/Dialog、`tasks.css` 的任务行与 TaskRow。**不改** `ScheduleSummary`/时区（P02 负责，在另一分支），不改 `plugins/homecli/**`、`plugins/ssh/**` 的 TSX（P04/P05 负责；但这两个插件 CSS 中纯 Select 选择器的局部覆盖可由你修改，并在回执列出）。

## 读写范围与产物

- 可写业务范围 — `apps/desktop/src/**`（窗控、preload、IPC）、`packages/ui/src/**`（`ScheduleSummary` 除外）、`packages/workbench/src/shell/**`、九处 Select 局部 CSS、`plugins/tasks/src/ui/**`（列表行与状态菜单；日程/时区表单除外）及对应单测、`tests/e2e/**` 中 P01/P03 的 spec（新增 `window-chrome-select.spec.ts` 等，见票内验证入口）。
- 预期产物 — 分支 `v001/ui` 上两张票的提交；回执。

## 验收与验证

- 票内验收清单逐条满足；选择框关闭态文字与箭头中线偏差 ≤1px 的量化判据由 Lead 截图量取，你需在 E2E spec 中写出几何断言（读 `getBoundingClientRect` 与 computed style）。
- 运行附件 — 无。

## 通用约束（全部必须遵守）

- 先读根 `/home/wta/projects/huhu/AGENTS.md`。项目未发布：直接替换旧实现，同一提交删除被替换的代码、样式、测试与文档，不写兼容、迁移、别名、开关。
- **复用优先、复制复刻优先。** 先看 Huhu 现有实现，再看 `/home/wta/projects/huhu/temp/sources` 中的参考项目（herdr-app、herdr-core、termix、netcatty、electerm、open-knowledge、orca 等），可直接复制、移植、改写源码与交互，不要按自己的想法自创交互或视觉。确认原型是可见效果与交互的唯一依据：逐个打开原型源码（HTML/CSS/JS），按原型的结构、层次、尺寸、文案与状态实现，不做表面微调。复刻时在提交信息或代码注释里写明来源固定提交 URL。
- 涉及 HTML、CSS 或客户端 TS 前，按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve 并遵循结果。桌面按 Electron 44.9.1 / Chromium 152，Web 按 Baseline Widely available；桌面能力走 `window.huhuHost`。
- 落地符合 Huhu 的命名、目录、设计系统（`packages/ui` 组件与 token、样式层规则）、能力描述符和测试规范。
- **验证。** 只运行受影响的单个定向单测文件，每次一个：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <测试文件>`。**禁止**运行 build、全量 test、全仓 typecheck/lint、knip、Playwright E2E、打包、截图；可以对单个包运行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <包名> exec tsc --noEmit -p .` 之类的单包类型检查，但每次一个。E2E 只写 spec，在回执中列出需 Lead 执行的 spec 路径与 `-g` 用例名。
- **提交。** 在本工作目录的分支上按票独立提交（形如 `fix(ssh): ... (P05)`），提交前 `git status` 核对只包含本任务路径；与他人共用检出时只用 `git commit -m ... -- <自己的路径>` 提交自己的文件，不 `git add -A`、不 stash、不 reset、不改他人文件。不得修改 `.agents/dev/changes/**`、根 `AGENTS.md`、依赖锁文件（确需新依赖先在回执说明）。不得启动其他 agent。
- 遇到跨票的共享文件冲突、规格矛盾或无法判断的产品取舍，写入回执「阻碍与接续」并 `hc send t24v` 说明，不自行扩大范围。

## worker 执行约定

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t24w`，manifest 中 `t24w` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24w/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t24w
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24w/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24w/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```
