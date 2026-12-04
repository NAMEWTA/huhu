# Task: 阶段一证据收口准备（视觉差异判定表 + 待复验项映射）· t29b

- **终端**：`t29b`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t29b/report01.md`（完整临时稿后以不覆盖方式发布终稿）。共享根见 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/topic.md`。
- **工作目录**：`/home/wta/projects/huhu-program-work`（HEAD `dd60c31b29e9d275a887703e76d57061d099ea6b` = 阶段一候选 4，正在 `/home/wta/projects/huhu/.agents/dev/worktree/huhu-s1` 跑全量验收）。另有五个 worker 在同一目录做效率 Change（只改代码与 `2026-12-01-whole-project-efficiency/`）。你只写本任务指定的文件；**不要** git commit/stash/reset/checkout/clean，不改代码与测试。**不运行**任何测试、构建或 E2E（本任务是纯文档与分析）。

## 输入
- 两个阶段一 Change：`/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/`（spec.md、design.md、decisions.md、prototype-review.md、tasks/、evidences/）与 `/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/`（同上）；批次 `/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md`、`decisions.md`。
- 第 4 轮视觉对照：并排图 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/*.pair.jpg`（左为已确认原型 v2，右为 Linux 实机），评审结论 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/b1.md`…`b5.md`，状态清单 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/states.md`，截图脚本 `tests/e2e/visual-stage1.spec.ts`。
- 候选 3（8a8df618）的全量 E2E 日志 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/attempt4/e2e.log`（list reporter，669 通过/2 失败/397 跳过，便于查哪些用例实际执行、哪些被门控跳过）。

## 要求
### A. 视觉差异判定表
对 reviews-r4 b1–b5 中每一条 P1/P0：打开对应 pair.jpg 亲自看图，结合规格、决定记录、原型走查与实施票，判为以下之一并给出可点击依据（文件#锚点或文件:行）：
- **规格认可**：差异来自规格明文要求或已确认决定（例如 mo 规格 14「对多列尺寸编辑沿用现有网格」、mo05 票「保留网格尺寸、碰撞规则和草稿所有者」；Huhu 既有功能保留；外壳宽度导致容器断点落档等）。
- **夹具/截图状态差异**：数据样本、滚动位置或截图时刻不同，可见行为一致；说明需要怎样重拍才能等价（如需要）。
- **真实缺陷**：实机与确认原型/规格不符且无依据 → 写出具体差异、应改的文件:行和期望效果（不要自己改代码）。
不要轻信评审文字，以画面和规格为准；评审误判要写明理由。

### B. 待最终候选复验项映射
逐个读 `/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/01…09` 与 `/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/01…10` 的「未验证/待最终候选复验」段，以及 nx10、mo11 的 tasks 文件验收判据。对每一条待复验项，找出当前仓库中覆盖它的自动化用例（spec 路径:行 + 完整用例名），并说明：该用例在候选 3 日志中是执行通过、失败还是被门控跳过（写出门控变量）；无用例覆盖的项单列（这些需要 Lead 手工或补测）。注意证据文件中已标出的过期定位（如 external-task-web.spec.ts 的计数定位、ssh/lifecycle.spec.ts 的「收起面板」定位）是否已在当前代码中修正。

## 交付
- 判定表写到 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/justification.md`（表格：对照图｜评审结论｜判定｜依据链接｜说明）。
- 映射表写到 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md`（按 Change、票分节：待复验项｜覆盖用例｜候选 3 状态｜备注）。
- `report01.md`：两份文件路径、真实缺陷清单（若有）、无用例覆盖清单、发现的过期断言或文档错误。
完成后在终端输出一行 `DONE t29b`。
