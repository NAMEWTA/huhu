# 工作台第二波实施（#18 知识库、#19 homecli、#20 SSH、工作台界面修复）

## 目标与验收

- 目标 — 按 [批次调度](../../../dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/program.md) 完成四个 Change 的全部实施票，整合到 `main` 并推送。
- 验收 — 各票验收清单在 Linux 整合候选上逐项有真实结果；Lead 串行运行定向 E2E 与最终全量套件。
- 约束 — 用户 2026-11-30 授权：只做 Linux 验证；不做 Windows/macOS 的 E2E 与视觉验证；不做 release 打包测试；真实 SSH、密钥、真实远程机器的实测不做，留“未验证（用户自测）”。交付范围不因此缩小。项目资源规则以根 `AGENTS.md` 为准。

## 共享位置与负责人

- Lead — Claude Code 主会话，Herdr Core 终端 `t23z`（本机 wta-ubuntu 默认 Core）。
- Core 连接 — 本机默认 Core，无远程机器。
- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `/home/wta/projects/huhu`（主检出，Lead 的整合位置，分支 `main`）。
- worker 通用约定 — [rules.md](rules.md)，每份 task 都引用。

## 检出与分支（基线 main@9cfd322c）

| 检出 | 分支 | 用途 |
| --- | --- | --- |
| `/home/wta/projects/huhu` | main | Lead 整合、E2E、合并 |
| `/home/wta/projects/huhu/.agents/dev/worktree/wave-ux` | wave/ux | 工作台界面修复（U01–U08），共享原语 |
| `/home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge` | wave/knowledge | #18 知识库 M0–M10 |
| `/home/wta/projects/huhu/.agents/dev/worktree/wave-remote` | wave/remote | #20 SSH 与 #19 homecli（写入范围互不重叠） |

Lead 把各分支逐个合并到主检出的 `main`（保留双亲提交），并把 `main` 回合到各分支供后续票使用。推送在整批完成时进行。

## 决定与交接

- 2026-11-30 选择全 GPT 团队（[huhu-development-gpt](../../../dev/context/team/huhu-development-gpt.md)）：实现 `gpt-6.2-sol` xhigh，审查 `gpt-6.2-sol` medium，顾问 `gpt-6.2-astra` max。
- 各票同名验收报告：worker 是“实施记录”部分的指定写入者；Lead 在报告末尾的“Lead 验收”部分写验收结论并勾选票据。
- 2026-11-30 用户要求：所有分支与 worktree 最终都要解决冲突并合并回 `main`，之后回收检出，只保留 `main`。
- 重负载与单测统一持锁 `/home/wta/projects/huhu/temp/dev/verify.lock`。

- 2026-12-01 Lead 新启 t246（codex-ssh-2，wave-remote）接手全量 Vitest 的 SSH/Mail/Versioning 失败；t243、t240 已验收回收。
- 2026-12-01 t246 验收回收；新启 t247（codex-ssh-3，wave-remote）处理最终候选 E2E 的 SSH 失败。
- 2026-12-01 06:40 Lead 从 `t23z`（Claude Code 触及周额度）交接至当前主会话，合并 `wave/ux`（`a0a16eb7`，含 `t245/task19.md` 账本矩阵修复）至 `main@8cabfe32`，继续完成 U09 复跑、worker 与 worktree 回收、最终候选全量验证与全批签收。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-11-30-workbench-wave/`，现由 `.agents/skills-hub/tools/herdr-core/2026-11-30-workbench-wave/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
