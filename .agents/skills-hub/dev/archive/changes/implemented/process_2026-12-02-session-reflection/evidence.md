# Huhu 会话历史复盘（2026-11-30 至 12-02）

> 2026-12-02 完成并直接归档：主类型 process（承接 [2026-11-29 会话复盘](../process_2026-11-29-session-reflection/evidence.md)，复盘工作台第二波、v0.0.1 实机反馈修复与 0.0.2 收口期间的全部会话与交付证据，沉淀长期知识、工程陷阱与工作方式更新，不改动产品运行时代码）。

## 范围与方法

- **来源**：2026-11-29 23:30 至 2026-12-02 06:50 期间属于 Huhu 的本机原生会话记录与协调文档：
  - Claude Code（`~/.claude/projects/*huhu*`）：16 个会话（含主会话 `bccba7fd` 11-30 续段、`eb4daa98` 及 12 个 worktree/调研 worker）。
  - Codex（`~/.codex/sessions/2026/{11/30,12/01,12/02}` 中 cwd 含 `/huhu`）：27 个 worker 会话。
  - Pi（`~/.pi/agent/sessions/--home-wta-projects-huhu--/`）：13 个 Huhu 会话（含 `01a23150` 团队配置更新及视觉验收会话）。
  - Antigravity（`~/.gemini/antigravity-cli/brain/{eb1258bb,cf2005e3}/.system_generated/logs/transcript.jsonl`）：2 个长程 Lead 主会话。
  - Herdr Core 协作记录：`.agents/system/herdr-core/2026-11-30-workbench-wave/`、`2026-12-01-workbench-prototype-fidelity/`、`2026-12-01-v001-ux-fixes-change/`、`2026-12-01-v001-workbench-completion/`。
- **方法**：按 `dev-session-history` 只读核验原生 transcript 的用户消息与关键事件，按 `dev-reflect` 归类重复故障与用户纠正，按 `dev-archive` 对照 `main@ff0d8ec3` 真实源码更新过时的现役笔记并结案归档 6 项已完成 Change（保留进行中的 `2026-12-01-whole-project-efficiency` 在活跃目录）。
- **未覆盖**：worker 内部逐条工具调用日志只在核查具体故障（如 `t25f`/`t25h` 配额上限、`pi` 代理 503、H4.3/H6.4 根因）时回读；非 Huhu 目录会话未纳入。

## 上轮（2026-11-29）待办核销情况

1. **Codex 启动参数冲突**：已解决。2026-11-30 02:21（Claude `bccba7fd`）用户明确按 `system-herdr-core` 默认跳过审批和沙箱，并删除根 `AGENTS.md` 中的冲突旧句。
2. **审查模型（astra-low vs high）**：已解决。2026-12-01 11:14（Pi `01a23150`）用户明确更新 `.agents/dev/context/team/huhu-development.md`：架构方案由 Claude Opus 5.5 High 负责，diff 审查由 Codex `gpt-6.2-sol` high 负责；已同步更新 [偏好证据](../../../../../../skills/dev-huhu-mode/references/preference-evidence.md)。
3. **`scripts/smoke-cli.sh` 调用未开放的 `vault.info`**：已在代码中修复（脚本现先往临时 Vault 的 `.huhu/gateway/tool-access.json` 写入 `vault.info: true` 再执行 `huhu call`）；已同步更新 `mcp-gateway.md` 与 `release-and-acceptance-pitfalls.md` 的过时「待修」描述。
4. **归档修链脚本**：本轮归档 6 项 Change 再次需要脚本批量重算 206 个 Markdown 文件的相对路径，仍保留在待办清单。

## 接受（已落实）

| 问题 / 规律 | 证据 | 改动 |
| --- | --- | --- |
| 仅凭功能 E2E 与 144 格溢出矩阵绿灯结项，两次在实机暴露严重原型偏离与自创控件 | 12-01 10:06 / `eb1258bb` step 415；12-01 17:43 / `eb1258bb` step 1653；12-01 20:05 / `cf2005e3` step 0 | 强化 [dev-huhu-mode](../../../../../../skills/dev-huhu-mode/SKILL.md) 与 [偏好证据](../../../../../../skills/dev-huhu-mode/references/preference-evidence.md)：「严守确认原型不自创」+「必须用 `pi` `openai-magpie/gpt-6.2-sol --thinking low` 对 Linux 实机截图与确认原型做并排视觉终审」；写入 [Agent 编排陷阱](../../../../notes/errors/agent-orchestration-pitfalls.md) |
| 新一轮实机反馈与远程模块边界需要在工作方式中固定 | 11-30 01:39、02:21 / `bccba7fd`（`homecli` 与 `ssh` 严格分开、复刻无许可证限制）；12-01 17:43 / `eb1258bb` step 1653（新反馈单开新 Change） | 写入 [dev-huhu-mode](../../../../../../skills/dev-huhu-mode/SKILL.md) 与 [偏好证据](../../../../../../skills/dev-huhu-mode/references/preference-evidence.md) |
| 多图 `pi` 视觉评审触发 `openai-magpie` 64 MiB 代理上限与 Claude 5h 配额中途耗尽 | 12-01–02 / `cf2005e3`（原始 PNG 503 → 改用 JPEG 拼接 + `--no-session` 144+43 对全过；`t25f`/`t25h` 触顶后由 `t25j`/`t25k` Codex 原地接管同一 worktree） | 写入 [Agent 编排陷阱](../../../../notes/errors/agent-orchestration-pitfalls.md) |
| 6 项已完成 Change 落地后，多份现役上下文笔记仍指向已删的 `plugins/agent-cli/`、旧随包 HC、账本/规则级时区与任务双入口 | 对照 `main@ff0d8ec3` 核对现役 `notes/context/` 存在 40+ 处过时声明与断链 | 新增 [知识库与长期记忆](../../../../notes/context/knowledge-memory.md) 并登记 [index.md](../../../../notes/index.md)；重写/更新 [agent-launch.md](../../../../notes/context/agent-launch.md)、[ssh.md](../../../../notes/context/ssh.md)、[ledger.md](../../../../notes/context/ledger.md)、[tasks-and-automations.md](../../../../notes/context/tasks-and-automations.md)、[workbench.md](../../../../notes/context/workbench.md)、[design-system.md](../../../../notes/context/design-system.md)、[mcp-gateway.md](../../../../notes/context/mcp-gateway.md) |
| 全量 Linux E2E 与最终复验暴露 8 类可复用平台/框架陷阱（Xvfb `rAF` 暂停、Radix `Popover` `onCloseAutoFocus` 抢焦点、Wayland 环境变量泄漏、`zsh -li` 未 `detached` 挂 `/dev/tty`、Node 26 WebStorage、`base-select`、Playwright/oxlint 解构冲突、CSS `::before` 污染 a11y 名称） | `main@10e28897` 与 `b1`–`b6` 实测修复日志 | 写入 [Electron E2E 与界面陷阱](../../../../notes/errors/electron-e2e-and-ui-pitfalls.md) |

## 拒绝

- **单次产品缺陷细节（如 `temp/md.md` 的 12 张截图批注、v0.0.1 的 9 张反馈图条目、单次邮件中栏宽度断言错位）**：属于具体 Change 的历史缺陷，已随 `bug-fix_2026-11-30-workbench-ux-repair` 与 `bug-fix_2026-12-01-v001-ux-repair` 归档，不污染通用长期笔记。
- **已在根 `AGENTS.md` 或 `huhu-development.md` 完整规定的规则**（本机 4 worktree / 7 Agent CLI 硬限、1 项重负载锁、团队角色与额度兜底表）：保持单一事实源，不在多处重复抄写。
- **一次性宿主工具偏好**（如 shell 别名 `agycli`、全局 `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE`、单次清理 GitHub 历史 Release 并重置 `0.0.1`）：属于用户宿主操作或一次性任务，不属于 Huhu 仓库长期约束。

## 待办（供后续跟进或用户决策）

1. **沉淀 `dev-archive` 归档修链与校验脚本**：2026-11-29（452 文件）与 2026-12-02（206 文件）两次归档均临时手写脚本重算相对路径并校验断链；建议交 `dev-skill-authoring` 在 `.agents/skills/dev-archive/scripts/` 增加标准化的迁移与断链校验脚本。
2. **下次正式打标签发布时的用户实机与 CI 复核**：本次仅递增代码版本至 `0.0.2` 并推送 `origin/main`，未打 `v0.0.2` 标签；下次正式打标签时，借 CI 复核 `scripts/smoke-cli.sh` 的 `vault.info` 修复及三平台安装包，并完成归档证据中单列的用户实机自测项（Windows DWM/DPI 与透明 `titleBarOverlay` 浅色失焦对比度、macOS 交通灯/全屏、真实 SSH/密钥、真实远端 HC 与真实外部模型对照）。
3. **继续推进活跃的效率治理 Change**：`.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/` 仍有未完成票据（07、08、11–19、21），本次按 `dev-archive` 规则保留在活跃目录，待全部交付后再归档。
