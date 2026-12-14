# 主题：Tasks 待办复刻、工作台动效与全项目效率同批交付

- **主题标识**：`2026-12-02-tasks-motion-efficiency-program`
- **共享根（Lead 侧绝对路径）**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **主仓库**：`/home/wta/projects/huhu`（基准提交 `af60d6a82b6bfc1436d5b744474dbd3f56193dcc`）
- **Lead 身份**：当前外部 Antigravity 主会话（`HC_TERMINAL_ID=<unset>`），外部 Lead 通过轮询 `hc get`/`hc read` 及验收回执 `reportNN.md` 收取结果。
- **Core 连接上下文**：本机 `wta-ubuntu` 本地 `herdr-core`（`hc 0.1.22`）。
- **关联 Change**：
  - 批次总纲：`.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md`
  - 成员一（阶段一）：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/plan.md`（nx01–nx10）
  - 成员二（阶段一）：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/plan.md`（mo01–mo11）
  - 成员三（阶段二）：`.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/plan.md`（ef01–ef21）
- **团队配置**：`.agents/dev/context/team/huhu-development.md`（Codex 额度耗尽时自动按规则切换 `.agents/dev/context/team/huhu-development-claude.md` 并记录）。
- **共享重负载串行锁**：所有 worker 在运行单个受影响单测前，必须通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单测文件>` 串行执行，遵守本机一次仅 1 项验证/重负载任务上限。

## 阶段一 Worktree 规划

| Worktree | 分支 | 归属 |
| --- | --- | --- |
| `.agents/dev/worktree/wave-tasks` | `feat/wave-tasks` | nx01 → nx02 → nx03（Tasks v3 契约与后端） |
| `.agents/dev/worktree/wave-motion` | `feat/wave-motion` | mo01 → mo02 → mo03（工作台外壳、收件箱导航与操作及 `packages/ui` 核心原语），随后 mo06 |
| `.agents/dev/worktree/wave-motion-b` | `feat/wave-motion-b` | mo05 → mo07 → mo04（首页翻卡/排序原语、邮箱三步原语、图片共享元素与折叠头图） |


## 2026-12-03 本机重启与接续（Lead）

- 15:41 本机重启（`uptime` 15:50 时为 9 分钟），Core 内 t295–t298、t29k、t29m 全部终止，无存活 worker。工作区文件完好，Lead 接手剩余工作，不再新开 worker。
- 重启前本机负载 160–218：本任务 W 与 huhu-s1 的 E2E 每次启动临时 Vault 都留下一个私有 `herdr-core serve`，累计 265 个，Lead 已按工作目录与已删除的临时 Vault 结束它们。`tests/e2e/helpers/launch.ts` 新增 `stopVaultProcesses` 在用例关闭时结束仍带该临时 Vault 的进程。
- t29m 未交回执；其改动（packaged、git、external-agent、dashboard、smoke-cli、versioning 单测）由 Lead 审查接收，删除 versioning 单测中的调查探针与人为延迟，按调用归属 Git 命令的改法保留，定向单测 5/5 通过。
- t295–t298（阶段二）与 t29k 已交回执，由 Lead 统一验收，结论写入各业务验收报告。

## 2026-12-04 阶段一、二收口

阶段一签收于 `9eb5a629`（X3），阶段二签收于 `28ea5c80`（X4）。本主题全部 worker 已结束并从 Core 移除。`t29m` 没有交回报告，其打包验收用例改动由 Lead 在 `3b6f4811` 重做并在两轮候选中通过，清单保留 `blocked` 作为历史状态。阶段三另开主题。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
