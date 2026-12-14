# 主题：Home CLI 持久 Space（批次阶段三）

## 目标与验收

- 目标 — 在阶段二签收提交 X4（`main` `9b054b10`，代码同 `28ea5c80`）上实施 [homecli-persistent-spaces](../../../dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/plan.md) 的 hc01–hc10，合并为同一候选。
- 验收 — Lead 在同一候选串行运行完整套件、hc08 的 A1–A18 与 Linux 真实截图对照已确认原型 v5（`fd8aa7a8…`）；worker 回执不替代业务验收。
- 约束 — 根 `AGENTS.md` 的资源上限与测试分工；未发布阶段不做兼容；阶段一的 `packages/ui` 交互原语与阶段二的 homecli/versioning 热路径优化保持（[批次承接边界](../../../dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md#阶段三)）。

## 共享位置与负责人

- Lead — 本机 Claude Code 主会话（Core 外，`HC_TERMINAL_ID` 未设置）；轮询 `hc get`/`hc read` 并读取 `reportNN.md` 收取结果。
- Core 连接 — 本机 `wta-ubuntu` 默认 `herdr-core`（`hc 0.1.22`）。
- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `/home/wta/projects/huhu`（Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces`）
- 共享验证锁 — `/home/wta/projects/huhu/temp/dev/verify.lock`；任何单测、单包类型检查都用 `flock` 串行。

## 检出与写者

| 检出 | 分支 | worker | 票 |
| --- | --- | --- | --- |
| `/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core` | `hc/core` | `t2bk` codex-hc-core | hc01 → hc02 → hc03 → hc04 → hc07 |
| `/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views` | `hc/views` | `t2bm` codex-hc-views | hc09 → hc10 → hc05 |
| `/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls` | `hc/controls` | `t2bn` codex-hc-controls | E2E 私有 Core 回收 → hc06 |

共用 E2E 文件的唯一写者：`homecli-machines.spec.ts` 归 core，`homecli-terminal-canvas.spec.ts` 归 controls，`homecli-workbench-tools.spec.ts` 归 views。其余共享文件出现冲突由 Lead 合并。

## 决定与交接

- 2026-12-04 阶段一、二的检出与 worker 已全部回收（见上一主题 `2026-12-02-tasks-motion-efficiency-program/topic.md`）。
- 2026-12-04 三名 worker 交付后由 Lead 关闭（`t2bk`、`t2bm`、`t2bn`，任务与报告见各目录）。Lead 在 `wave-hc-controls` 的 `hc/frame` 上整合，并修复全量与打包验收暴露的问题；最终候选 `d16f1475` 签收后以 `6178646a` 合入 `main`。
- 2026-12-04 回收：三个阶段三检出均已移除，`hc/*` 分支已删除。全量 E2E 关闭超时后遗留的 3 个私有 Core 已按单元名和 PID 停止，用户默认 Core 未动。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-04-homecli-persistent-spaces/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
