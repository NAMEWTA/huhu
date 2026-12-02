# 主题：Tasks 待办复刻、工作台动效与全项目效率同批交付

- **主题标识**：`2026-12-02-tasks-motion-efficiency-program`
- **共享根（Lead 侧绝对路径）**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **主仓库**：`/home/wta/projects/huhu`（基准提交 `af60d6a82b6bfc1436d5b744474dbd3f56193dcc`）
- **Lead 身份**：当前外部 Antigravity 主会话（`HC_TERMINAL_ID=<unset>`），外部 Lead 通过轮询 `hc get`/`hc read` 及验收回执 `reportNN.md` 收取结果。
- **Core 连接上下文**：本机 `wta-ubuntu` 本地 `herdr-core`（`hc 0.1.22`）。
- **关联 Change**：
  - 批次总纲：`.agents/dev/changes/2026-12-02-tasks-motion-efficiency-program/program.md`
  - 成员一（阶段一）：`.agents/dev/changes/2026-12-02-tasks-nexttodo/plan.md`（nx01–nx10）
  - 成员二（阶段一）：`.agents/dev/changes/2026-12-02-workbench-interaction-motion/plan.md`（mo01–mo11）
  - 成员三（阶段二）：`.agents/dev/changes/2026-12-01-whole-project-efficiency/plan.md`（ef01–ef21）
- **团队配置**：`.agents/dev/context/team/huhu-development.md`（Codex 额度耗尽时自动按规则切换 `.agents/dev/context/team/huhu-development-claude.md` 并记录）。
- **共享重负载串行锁**：所有 worker 在运行单个受影响单测前，必须通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单测文件>` 串行执行，遵守本机一次仅 1 项验证/重负载任务上限。

## 阶段一 Worktree 规划

| Worktree | 分支 | 归属 |
| --- | --- | --- |
| `.agents/dev/worktree/wave-tasks` | `feat/wave-tasks` | nx01 → nx02 → nx03（Tasks v3 契约与后端） |
| `.agents/dev/worktree/wave-motion` | `feat/wave-motion` | mo01 → mo02 → mo03（工作台外壳、收件箱导航与操作及 `packages/ui` 核心原语），随后 mo06 |
| `.agents/dev/worktree/wave-motion-b` | `feat/wave-motion-b` | mo05 → mo07 → mo04（首页翻卡/排序原语、邮箱三步原语、图片共享元素与折叠头图） |
