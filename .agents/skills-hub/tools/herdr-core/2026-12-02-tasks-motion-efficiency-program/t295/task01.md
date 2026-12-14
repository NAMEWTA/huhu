# Task: 阶段二效率票（ef03、ef06、ef07、ef10）· t295

- **终端**：`t295`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t295/report01.md`（先写完整临时稿，再以不覆盖已有文件的方式发布终稿）。共享根与连接见 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/topic.md`。
- **工作目录**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`，HEAD `dd60c31b29e9d275a887703e76d57061d099ea6b` = 阶段一候选 4，正在 `/home/wta/projects/huhu/.agents/dev/worktree/huhu-s1` 跑全量验收）。另有三个 worker 在同一工作目录做其他效率票，Lead 也会在 `.agents/dev/changes/` 下写阶段一证据。只改你负责领域的文件；**不要** git commit、stash、reset、checkout、clean，不要改别人领域的文件。必须改公共文件（如 `packages/kernel`、共享 helper）时先在报告中写明理由与影响面。
- **你的票**（权威定义在 `/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/tasks/<票>.md`，验收报告在同名 `evidences/<票>.md`）：`03-knowledge-snapshot`、`06-vault-index`、`07-knowledge-search`、`10-workbench-editor`。

## 必读
1. `/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/spec.md`（R1–R8、行为等价、**D12 界面与体验不可削弱**）、`decisions.md`（D10 基线、D12）、`plan.md`「怎样决定下一轮做什么」、`measurement.md`、`invariants.md`、`boundaries.md`、`audit.md`，以及你每张票的 tasks/ 与 evidences/ 文件。
2. 批次约束：`/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 与 `decisions.md` 的 B5（懒加载不得拖慢图标展开等转场，不等待 import()，首次反馈 P95 ≤100ms）、B7。
3. 根 `AGENTS.md`（未发布不做兼容、资源与测试规则、复用优先）。

## 目标
阶段一候选 `dd60c31b29e9d275a887703e76d57061d099ea6b` 就是本 Change 的正式基线（A 版）。对每张票，按票据「实施与取证」走真实入口，找出「同一结果少做一次工作」的机会，最后只有两种结论之一：
- **已验证的优化**：改动使同一输入得到逐项相同的结果（顺序、字节、修订、回执、错误、授权、时序约束），用定向单测证明等价（含反例/边界），并给出可复测的 A/B 数据（同一脚本、同一夹具、多次取中位数与离散度；记录命令、夹具散列、样本数）。直接删除被替代的实现、专属配置与测试，不留兼容分支。
- **有证据的保留**：现有路径保留，写明它在相应旅程中的实测占比或工作量、候选方案为何否决（等价风险、收益低于噪声、违反 D12/B5 等），以及何时值得再查的触发条件。

严禁任何会改变 UI、UX、布局、交互、动效时长/缓动、关系图渲染、图片/字体/主题保真度的改动（D12）。渲染进程侧的改动（如分包、懒加载）必须列入「需 Lead 做连续帧/终态对照」清单，写明页面、视口与操作。

## 运行规则
- **不运行** E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。
- 定向单测每次一个文件，且必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`（仓库根运行）。单包类型检查：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <包> run typecheck`。微基准/测量脚本同样加锁，单进程运行。**注意**：Lead 的全量候选验收正持有该锁约 2 小时，加锁命令会排队等待，这是预期行为；等待期间先做阅读、分析、实现和写测试。
- 改动文件跑 `pnpm exec oxfmt <文件>`；前端（渲染进程、CSS、客户端 TS）改动前先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 做 search/retrieve。
- 测量输出与临时文件写到 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t295/`（被 Git 忽略），不要提交大文件。

## 交付
1. 代码与单测改动（不提交）。
2. 更新你负责的每张票的 `evidences/<票>.md`：保持现有标题与链接格式，第一段写清结论（已验证优化 / 有证据保留 / 部分完成 + 剩余项），列出改动文件、单测结果（文件 + 通过数）、A/B 数据位置与关键数值、未验证项。标为「草稿，待 Lead 在同一候选复测」。不要改 `measurement.md`、`invariants.md`、`plan.md`、`spec.md`、`decisions.md`——需要它们增改的内容写进报告，由 Lead 合入。
3. `report01.md`：每票一节——结论、根据（文件:行）、改动文件、单测命令与结果、A/B 命令与数值、需 Lead 运行的 E2E（spec 路径 + `-g` 用例名）与需 Lead 做的视觉/动效对照、对 measurement/invariants 的增改建议、未完成项。
完成后在终端输出一行 `DONE t295`。
