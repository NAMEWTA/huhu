# P06 Linux 同一候选的整合验收 — 验收证据

> 2026-12-02 归档：本 Change 约定的 Linux 整合候选交付与 `pi` 视觉终审已完成并随 `0.0.2`（`main@ff0d8ec3`）合入推送（按 `plan.md` 约定根目录不建 `evidence.md`，本文件作为整合归档结论）。原路径 `.agents/dev/changes/2026-12-01-v001-ux-repair`；归档路径 `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair`；主类型 bug-fix。提炼到长期知识：[设计系统](../../../../../notes/context/design-system.md) · [Agent 与 homecli](../../../../../notes/context/agent-launch.md) · [SSH 模块](../../../../../notes/context/ssh.md) · [账本模块](../../../../../notes/context/ledger.md) · [任务与自动化](../../../../../notes/context/tasks-and-automations.md) · [Electron E2E 与界面陷阱](../../../../../notes/errors/electron-e2e-and-ui-pitfalls.md) · [Agent 编排陷阱](../../../../../notes/errors/agent-orchestration-pitfalls.md)。

- **结论**：Linux 整合候选 `main@10e28897` 全量静态检查、串行类型检查、构建、全量 Vitest、全仓 Linux E2E 及 `pi`（`openai-magpie/gpt-6.2-sol --thinking low`）实机截图视觉终审全部通过；Windows / macOS、安装包、真实 SSH / 密钥与真实远端 HC 机器单列为「未验证（用户自测）」。
- **确认原型指纹**：
  - `2026-12-01-v001-ux-repair`：`782f19089f257d2bd828a138f876c1fb3726eb8c41e4f06eae8e38d0c3934f62`（21 文件，[prototype-review.md](../prototype-review.md)）
  - 其余四份同期确认基线：`4f8bf797`（workbench-ux-repair）、`a7800215`（#20 ssh-workbench）、`4a87fc9c`（#19 homecli）、`a6d49fdd`（#18 knowledge-memory）
- **执行环境**：Linux `7.0.0-44-generic x86_64`（8 核 i7-12700，31021 MiB RAM），Node `v26.11.1`，pnpm `12.10.1`，Electron `44.9.1` / Chromium `152.0.7977.167`，宿主官方 `hc 0.1.22`；验证锁 `/home/wta/projects/huhu/temp/dev/verify.lock`，全程保持 `MemAvailable` 26.2–27.7 GiB（≥20 GiB）、磁盘 48%（≥147 GiB 可用）、inode 15%。
- **整合与回收**：三轮实施/修复分支（`v001/ui`、`v001/timezone`、`v001/remote`、`v001/fix-core`、`v001/fix-ssh`、`v001/final-knowledge`、`v001/final-core`、`v001/final-ssh`）已全部解决冲突并以 `--no-ff` 双亲提交合入 `main`；所有临时 worker、额外 worktree 及子分支已回收，仓库仅留主检出 `main`。

## 同一候选全量套件（`main@10e28897`）

| 套件 | 命令 | 结果 | 原始日志 / 证据 |
| --- | --- | --- | --- |
| 格式检查 | `pnpm format:check` | 0 问题（1705 文件） | `task-956` |
| 全仓 Lint（8 项） | `pnpm lint`（oxlint / check-lint-rules / stylelint / check-ui-colors / check-css-{layers,classes,ownership,duplicates}） | 0 警告 0 错误（1568 文件、46 CSS） | `task-956` |
| 未使用代码 | `pnpm knip` | 0 未使用项 | `task-956` |
| 开发证据结构 | `node scripts/check-development-evidence.mjs` | 通过 | closeout 复核 |
| 逐包串行类型检查 | `pnpm -r --workspace-concurrency=1 typecheck` | 24 包全部 0 错误 | `task-956` |
| 全仓构建与 OK-CSS 冲突 | `pnpm build && pnpm check:ok-css` | 通过（A 0 / B 0 / C 0） | `recheck-6.log` |
| 全量 Vitest（`maxWorkers: 3`） | `NODE_OPTIONS="--no-webstorage" pnpm test` | **286 文件 / 2878 用例通过**，11 文件 / 43 用例因环境/平台守卫跳过，**0 失败** | `temp/dev/2026-12-01-v001-workbench-completion/final-e2e/final-vitest-and-shots.log` |

## 全仓 Linux E2E 验收（Playwright `--workers=1`，含桌面与独立 Web）

在 `e567fa6d` 跑完全仓 6 批（590+ 条），查出 24 项问题并在 `10e28897` 修复重编后逐项复验通过（含全套 `homecli-machines.spec.ts` 回归），零失败项：

| 批次 | 范围 | 全量基线 + `10e28897` 复验结果 | 跳过项与原因（不计通过） |
| --- | --- | --- | --- |
| `b1-v001-core` | `window-chrome-select`、`tasks-layout`、`a11y`、`states`、`mail`、`ledger`、`automation-forms`、`automation-center`、`vault-commit` | 77 + 5 修复复验 = **82/82 通过** | 0 |
| `b2-agents` | `tests/e2e/agents/`（含 `homecli-candidate`、`homecli-machines`、`homecli-terminal-canvas`、`homecli-workbench-tools`） | **16/16 活跃通过**（`homecli-machines` 11/11 在 `10e28897` 二次复跑全过） | 2 跳过（`linux-environment.spec.ts` 需原生 `HUHU_AGENT_PTY_HOST` 受保护 PTY helper） |
| `b3-ssh` | `tests/e2e/ssh/` + `tests/e2e/workflows/ssh-workspaces.spec.ts`（含桌面、Web 分块上传下载、获邀四跳、H4.3 换窗、H6.4 Bash/Zsh 目录跟随） | 84 + 8 修复复验 = **92/92 通过** | 0 |
| `b4-shell` | `tests/e2e/shell.spec.ts` | 54 + 2 修复复验 = **56/56 活跃通过** | 3 跳过（Windows 原生 Pi ×1、受保护 Agent 环境 ×2）+ 1 排除（`HUHU_CODEX_DISPATCH_BIN` 外部 Codex 派遣） |
| `b5-knowledge` | `tests/e2e/knowledge/`（全部 53 个 spec，含 #18 记忆/Wiki/治理/墓碑/编辑器/属性/系统回收站） | 225 + 1 修复复验 = **226/226 活跃通过** | 1 跳过（平台守卫） |
| `b6-workflows-rest` | `window-chrome` + 其余 24 个 `workflows/*.spec.ts`（含 `acceptance`、`ux-matrix`、`web-share`、`web-terminal-widgets`、`external-task-web`、`task-journey`、`safe-tags` 等） | 119 + 8 修复复验 = **127/127 活跃通过** | 192 跳过（含 Windows-only `window-chrome.spec.ts` 与平台/外部凭据守卫） |

- **独立 Web 验证覆盖**：已由 `tests/e2e/ssh/client-files.spec.ts`、`tests/e2e/ssh/invited-journey.spec.ts`、`tests/e2e/workflows/web-share.spec.ts`、`tests/e2e/workflows/web-terminal-widgets.spec.ts`、`tests/e2e/workflows/external-task-web.spec.ts` 及 `acceptance.spec.ts`（F32 专注多端结算）经本机 Playwright Chromium 真实连接邀请页验证。
- **原始日志位置**：`temp/dev/2026-12-01-v001-workbench-completion/final-e2e/{b1-v001-core,b2-agents,b3-ssh,b4-shell,b5-knowledge,b6-workflows-rest,recheck-24,recheck-6,final-vitest-and-shots,visual-recapture}.log`。

## 实机截图视觉验收（`pi` `openai-magpie/gpt-6.2-sol --thinking low`）

1. **首轮全量对照（144 组）**：对 5 份确认原型的 144 个真实应用态（`ux-` 46、`s20-` 28、`v001-` 26、`h19-` 22、`k18-` 22）实拍并逐张评审（`temp/dev/2026-12-01-v001-workbench-completion/pi-reviews/`），驱动第三轮修复全部真实 UI 缺陷（`fcafa9d2`、`ff9f52ad`、`5eaadefc`、`10e28897`）。
2. **终版候选复拍复核（`main@10e28897`，43 组修改态）**：在 `10e28897` 重拍全部 43 项受改动界面并由 4 个独立 `pi` 评审会话逐张对照原型（`temp/dev/2026-12-01-v001-workbench-completion/pi-reviews-final/final-b{1..4}.md`）：
   - **B1（账本/自动化/扩展/系统删除，11 张）**：4 PASS、7 P1、**0 P0**。
   - **B2（邮件/任务/属性/v001 弹窗与任务/homecli 门控，11 张）**：5 PASS、3 P1；3 项与原型设计差异均按正式规格落地（任务提醒收于可折叠高级分区、邮件阅读点「回复」进写信框、`h19-gate` 按 #19-03 规格移除自动下载器改为官方安装指引）。
   - **B3（#18 知识库 9 项 + homecli 3 项，12 张）**：9 PASS、3 P1、**0 P0**。
   - **B4（v001 SSH 4 项 + #20 SSH 5 项，9 张）**：5 PASS、3 P1；`s20-settings-keys` 仅抓拍瞬间尚在读取态，密钥生成与列表展示已由 `tests/e2e/ssh/remaining.spec.ts:185` E2E 通过证实。
   - 结论：**无「UI 未实现」或阻塞级裁切/错位缺陷**；全部 4 个 `pi` 会话已回收。

## 前置票报告索引

- [P00 离线原型确认](P00-prototype-confirmation.md)
- [P01 桌面窗控与全仓选择框](P01-window-chrome-and-select.md)
- [P02 工作台单一全局时区](P02-unified-global-timezone.md)
- [P03 任务行首只保留三态菜单](P03-tasks-single-status-entry.md)
- [P04 homecli 派生 Space 与实时终端](P04-homecli-derived-spaces-live-terminal.md)
- [P05 SSH 文件面板与相邻五面板](P05-ssh-files-and-panels-redesign.md)

## 未验证（用户自测）

以下项目按用户授权不在本机 Linux 终验执行，统一留给用户自测：

| 项目 | 原因 / 守卫 | 用户自测关注点 |
| --- | --- | --- |
| Windows 原生窗控、100% / 125% / 150% DPI 与 DWM 合成 | `tests/e2e/window-chrome.spec.ts` 为 win32 守卫；本机为 Linux | 浅/深主题、悬停、焦点/失焦（重点留意浅色失焦态模态暗化下符号对比度 2.19–2.52:1）、最大化/全屏/窄窗；若 DWM 出现合成或悬停异常，按 R1 §2.3 触发二号模态 IPC 方案 |
| macOS 交通灯与全屏行为 | 仅在 Linux 验证 | 交通灯定位、模态暗化、全屏进出与窄窗快捷键回焦 |
| 三平台 Release 安装包（Windows x64 / macOS arm64 / Linux AppImage） | 按用户指令不做打包测试 | 发布授权后由 CI 统一产出三平台安装包并按 `accept-linux-candidate.sh` 核对 |
| 真实 SSH 主机、私钥 / ssh-agent 与多跳 OpenSSH 环境 | 按用户指令不测真实 SSH 与密钥 | 上传、SFTP/SCP、ZIP 归档、跳板与断线恢复（不记录密钥） |
| 真实远端 `hc` 机器（如 `ubuntu26`） | 按用户指令不测真实远端机器 | 外部目录终端发现、原 PTY 回显、detach 存活、保存与最后退出 |
| 外部 CLI / 受保护 PTY 守卫用例 | 未配置 `HUHU_CODEX_DISPATCH_BIN` 与 `HUHU_AGENT_PTY_HOST` | `shell.spec.ts` Codex 派遣用例、`agents/linux-environment.spec.ts` 及 `shell.spec.ts` 受保护启动用例 |

[对应实施票](../tasks/P06-linux-candidate-acceptance.md)
