# Agent 编排的重复陷阱

核对：2026-11-29（[2026-11-29 会话复盘](../../archive/changes/implemented/process_2026-11-29-session-reflection/evidence.md)），2026-12-02 补入工作台第二波与 v0.0.1 视觉验收/配额交接经验（[2026-12-02 会话复盘](../../archive/changes/implemented/process_2026-12-02-session-reflection/evidence.md)），2026-12-17 补入 Windows `hc send` 投递 Codex TUI 未提交与 `v0.0.8` 编排核对经验。资源上限、测试分工见根 `AGENTS.md`，派发命令见 `.agents/skills/tools-herdr-core/SKILL.md`。

| 现象 | 原因 | 做法 |
| --- | --- | --- |
| Codex worker 不能建 worktree、`pnpm install` 失败、写不了 `.agents` 下的报告 | 以 `-s workspace-write` 沙箱启动时，`.git` 与 `.agents` 是只读挂载，pnpm 打不开 store 锁（2026-11-29 发布、11-23 前后 21 次 `blocked (permission)`） | 按 `tools-herdr-core` 启动：Codex 带 `--no-daemon --dangerously-bypass-approvals-and-sandbox`（用户 2026-11-30 确认默认跳过审批和沙箱）。若因故仍以沙箱启动，由 Lead 建 worktree、跑安装与候选、写 `.agents` 记录，worker 把草稿写到 `temp/skills-hub/dev/` |
| Codex 中途停下，显示「This content can’t be shown…」 | Codex 内容策略拦截了 SSH、凭据类内容（2026-11-22，两个会话） | 不是任务失败，也不要改写措辞绕过。报告阻塞，改派给 Claude Code 的对应角色或请用户处理 |
| Herdr Core 重启或 `systemd-oomd` 杀掉终端后，worker 从头重做 | 恢复指令没要求先看现场 | 恢复后先 `git status`、核对已有改动与产物，从中断处继续；恢复动作只做一次 |
| 给 worker 连发 `continue` 仍无进展 | 没看终端真实状态就催 | 先 `hc read <t>` 判断是在跑、卡在提示、还是已结束，再决定发什么 |
| `hc wait --children any` 一醒就以为任务完成 | 它对任一子终端的任何消息都会返回，包括已关闭 worker 的旧消息 | 看返回的 `from`；要等某个 worker 时用 `hc wait <t>` |
| 提交或清理时带上了别的会话正在写的文件 | 同一仓库同时有其他 Agent 会话（2026-11-29：一个 Codex 会话在写新 Change，另一处删掉了未提交的 Change） | 提交、归档、删除前查本项目的 Agent 进程（`pgrep -af 'claude|codex|pi'`，核对 `/proc/<pid>/cwd`）和目标文件的最近修改时间；正在被写的内容留给它的会话 |
| 接手后两个会话同时推进同一工作 | 原会话可能自动续跑 | 正式接管前确认原会话已停止，或已明确由谁负责 |
| 审查结论按旧基线给出 | 审查期间 Lead 合入了新提交 | 基线变化后按新 diff 复核受影响结论，报告写明基线 SHA |
| 平台专有失败靠猜测反复改 | 本机无该平台，日志只有笼统错误 | 建临时分支加只在该分支 `push` 触发的诊断工作流，打印 `error.details` 和底层异常；取消同时触发的 `ci.yml`；结论确认后删分支（2026-11-29 macOS 钥匙串问题三轮定位） |
| 全量单测、E2E 与 144 格溢出矩阵全绿，实机仍暴露严重原型偏离 | 自动化断言只测 DOM 存在与不溢出，不校验与已确认 HTML 原型的视觉与交互保真度（2026-12-01 `eb1258bb` step 415/1653 两次返工） | 有确认原型的界面改动在宣布完成前必须拍 Linux 实机截图并逐页与确认原型做并排视觉终审（`pi` `openai-magpie/gpt-6.2-sol --thinking low`），不能仅凭 E2E 绿灯结项 |
| 用 `pi` 批量看原始 PNG 截图触发代理 503 或 64 MiB 上限 | 多轮会话累积原始 PNG 让单次请求体积飙升（约 17 MiB/轮），>2 并发会话时触顶 `openai-magpie` 64 MiB 代理限制（2026-12-01 `cf2005e3`） | 用 `convert +append -resize 1600x -quality 85` 将原型与实机拼成约 69 KiB 的并排 JPEG；启动 `pi --no-session`，每批 ≤12 张、每轮并行读 4–5 张，最多 4 个并发 `pi` 评审 |
| Claude worker 在修改到 80–95% 时触及 5 小时额度上限 | 长波次并发前端修复耗尽 5h 配额，但改动已留在 worktree（2026-12-02 `cf2005e3` `t25f`/`t25h`） | 先检查该 worktree 的 `git status` / `git diff`，按 `huhu-development-gpt.md` 在**同一 worktree** 派发 Codex `gpt-6.2-sol` 接手收尾与复测，严禁丢弃现场从头重做 |
| Windows 上 `hc send` 给 Codex worker 返回 `{"started":false,"status":"idle","turn":0}`，长时间无产出 | Codex TUI 括号粘贴吞掉了随附回车，指令停在输入栏未提交（2026-12-16 `2026-12-16-v008-ci-fixes` `t1g7`/`t1g8`/`t1g9`/`t1gb`） | 投递后立即用 `hc get <id>` 复核；若仍为 `idle` 且 `hc read <id>` 见输入栏已有待发指令，补发 `hc keys <id> enter` 并确认切入 `status.state === "working"` 后再调用 `hc wait` |

## Pi 报出视觉差异后如何复核

先沿同一状态 ID 对齐原型版本、视口、所选记录、数据和滚动位置。阶段一第二轮中，派发截图没拍到执行区，切回收件箱也没拍到指定记录。这时要按原路径补拍。如果原型这一页只演示通用样式，就按那一项验收。能在同一输入下影响操作的差异交给产品修复，例如 390px 宽度下快速添加按钮截断分类名，用户无法分辨要把任务放到哪个分类。该问题在 `d9b3eb9a` 修复，候选 7 重新取图确认。[Pi 第二轮回执](../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27r/report02.md) · [Tasks 视觉验收](../../archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/10-integrated-acceptance.md)

涉及两个原型时，用相同业务 ID 核对直达、往返和刷新。#27 与 #24 都能打开提醒页，但一次深链走查实际落到了另一项提醒。修订后，从 Tasks 的 `#tasks/T2/reminders` 到 Automations 的 `#plans/plan-task-t2`，能核对同一条 T2 提醒、分类 A/a1 和 16:30 的时间。负责人的浏览器复验和用户对版本的确认各有记录位置。[批次走查与确认状态](../../archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/review.md)

## 用四种 CLI 的原生记录找回决定

关键词只用于定位。引用用户决定前，回读消息正文和相邻事件，确认动作、对象和授权范围。区分目录名、工具输出和当前指令。引用执行结果时另查提交、作业或制品。例如迁移 `.agents/worktrees` 的请求不能证明用户要求删除 Git 分支。发现误引时在原记录标明更正依据。[原始会话核对与纠错](../../archive/changes/implemented/process_2026-12-13-program-system-alignment/verification-review.md)

先从批次记录取主检出和已知工作树的绝对路径，再按事件时间筛选。阶段一曾在仓库旁的 `huhu-program-work` 集成，Pi 的视觉回执也在这个工作区。只查主检出会漏掉它，按目录名模糊匹配又会带入其他项目。[工作树归属记录](../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t2bb/task01.md)

| CLI | 本机默认入口 | 可用来核对的身份与事件 |
| --- | --- | --- |
| Claude Code | `~/.claude/projects/<编码目录>/<id>.jsonl` | 用消息的 `cwd` 和 `sessionId` 确认归属，用消息 `uuid` 定位用户决定。 |
| Codex | `$CODEX_HOME/sessions/`、`$CODEX_HOME/archived_sessions/`，默认根为 `~/.codex` | 先读 rollout 的 `session_meta.payload.cwd` 和 `id`，再定位原始用户消息、调用或结果。 |
| Pi | `~/.pi/agent/sessions/<编码目录>/` | 文件头的 `type=session`、`id`、`cwd` 确认归属。引用事件 `id`，有分支时沿目标叶的 `parentId` 回读。 |
| AGY（Antigravity CLI） | `$ANTIGRAVITY_CLI_HOME`，默认 `~/.gemini/antigravity-cli` | 只读核对 `conversation_summaries.db` 的 `conversation_id` 和 `workspace_uris`。在 `brain/<id>/.system_generated/logs/` 优先读 `transcript_full.jsonl`，按 `step_index` 引用。只有紧凑日志时标明范围。 |

有自定义资料目录时以实际配置为准。跨 CLI 续接可沿 Orca 摘要里的原始会话指针回查。AGY 把 Herdr 的 `<hc from=…>` 回执也存成 `USER_INPUT`，Codex 的 worker 会话也会把 Lead 派发记在 `user` 角色下。若 worker 写了“用户已认可”，按时间和正文回查 Lead 的发送事件，再核对原型确认记录里的版本和范围。同一次决定在交接摘要和原始消息中只计一次。[会话定位方法](../../../../skills/dev-session-history/SKILL.md) · [AGY 记录读取](../../../../../plugins/homecli/src/engine/history/agy-history.ts) · [本轮四种 CLI 的事件实例](../../archive/changes/implemented/process_2026-12-05-session-reflection/evidence.md)
