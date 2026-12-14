# 2026-12-01 工作台第二波收口：v0.0.1 反馈修复与四项 Change 原型保真复核

由 Lead（Antigravity 主会话，Herdr Core 终端 `t24v`）协调，调用 [Huhu 开发团队（Claude Code + Codex）](../../../dev/context/team/huhu-development.md)，以 [program.md](../../../dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/program.md) 统一调度。

## 目标与验收

- 目标 —
  1. 实施 `2026-12-01-v001-ux-repair` 的 P01–P05（R1–R7），以已确认原型 `782f1908`（[prototype-review](../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype-review.md)）为界面与交互基线。
  2. 对 `2026-11-30-workbench-ux-repair`（`4f8bf797`）、`2026-11-30-issue-19-homecli`（`4a87fc9c`）、`2026-11-30-issue-20-ssh-workbench`（`a7800215`）、`2026-11-29-issue-18-knowledge-memory`（`a6d49fdd`）四份确认原型与当前 Linux 实际渲染逐页对照，列出仍未实现或偏离的 UI/功能，并修复。
  3. 全部分支解决冲突，以双亲合并回 `main`。
- 验收 —
  1. Lead 在 Linux 整合候选上串行执行静态检查、逐包 typecheck、build、全量 Vitest、Linux E2E。
  2. Linux 实机截图与原型同状态对照，由 pi `openai-magpie/gpt-6.2-sol-low` 视觉复核，确认无「UI 未实现」的情况。
  3. 按用户授权，不做 Windows/macOS E2E、不做 release 打包、不测真实 SSH/密钥/远端 hc 机器，报告单列为用户自测。
- 约束 —
  - 未发布阶段不做兼容，直接替换并删除旧实现（根 `AGENTS.md`）。
  - 该复制复刻的直接复制复刻（参考项目无许可证限制），不自创交互；落地符合 Huhu 命名、设计系统、宿主接口与测试规范。
  - 本机硬限：≤4 worktree、≤7 Agent CLI（含 Lead）、同机一次 1 项验证/重负载（`flock /home/wta/projects/huhu/temp/dev/verify.lock`）。
  - 实施者每次只跑一个定向单测文件，E2E 只写不跑；不跑 build/typecheck/全仓 lint/knip/截图。

## 共享位置与负责人

- Lead — Antigravity 主会话，Herdr Core 终端 `t24v`；worker 用 `hc send t24v "<回执绝对路径>"` 回告
- Core 连接 — 本机默认 `herdr-core`（机器 `wta-ubuntu`，默认 session）
- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `/home/wta/projects/huhu`（主检出 `main`）
- 代码检出 —
  - `/home/wta/projects/huhu/.agents/dev/worktree/v001-ui`（分支 `v001/ui`）：P01 → P03
  - `/home/wta/projects/huhu/.agents/dev/worktree/v001-tz`（分支 `v001/timezone`）：P02
  - `/home/wta/projects/huhu/.agents/dev/worktree/v001-remote`（分支 `v001/remote`）：P04（只写 `plugins/homecli/**` 及其测试）与 P05（只写 `plugins/ssh/**` 及其测试）共用，各自只提交自己的路径
- 路径及身份核对 — 全部 worktree 与主检出同一文件系统；worker 启动后以 `hc run --json` 返回的 `address` 建目录并核对 `HC_TERMINAL_ID`

## 决定与交接

- 2026-12-01 20:08：用户 `/goal` 指令作为 v001 原型 `782f1908` 的实施确认，已登记于 prototype-review。
- 2026-12-01 20:09：创建三条分支与 worktree（基线 `main@e6d3017e`）。
- 2026-12-01 21:40：第一轮 P01–P05 与 176 态视觉审计采集脚手架全部完成并以 `--no-ff` 双亲合并回 `main`（`01c9be07`、`16d50f5f`、`e4cde926`、`f2e3e6d9`）。
- 2026-12-01 22:25：第二轮独立 diff 审查（`t251/report01.md`）+ 定向 E2E 全部阻塞项修复并双亲合入 `main@e1da6fd4`。
- 2026-12-01 23:45：144 组全量原型 vs Linux 实机对照截图经 `pi openai-magpie/gpt-6.2-sol --thinking low` 逐张审查完毕。
- 2026-12-02 01:05：第三轮终版润色（`v001/final-knowledge`、`v001/final-core`、`v001/final-ssh`；期间 Claude 触达 5h 限额后按团队规范无缝切 GPT 备选接管）全部双亲合入 `main@5eaadefc`，经 `t251/report03.md` 复核收口（`f4a3b0fc`、`e567fa6d`）。
- 2026-12-02 03:15：全仓 Linux E2E 6 批（590+ 用例）收口修复冻结于 `main@10e28897`；同一候选静态检查、串行 typecheck、build + `check:ok-css`、全量 Vitest（286 文件 / 2878 通过）、全仓 Linux E2E 复验与 43 组修改态 `pi` 视觉终审全部通过；全部 worker、额外 worktree 与子分支已回收，7 份验收证据回填完毕（见 [P06-linux-candidate-acceptance.md](../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P06-linux-candidate-acceptance.md)）。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-01-v001-workbench-completion/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-01-v001-workbench-completion/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
