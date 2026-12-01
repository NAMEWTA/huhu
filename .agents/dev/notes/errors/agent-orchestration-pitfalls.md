# Agent 编排的重复陷阱

核对：2026-11-29（[2026-11-29 会话复盘](../../archive/changes/implemented/process_2026-11-29-session-reflection/evidence.md)），2026-12-02 补入工作台第二波与 v0.0.1 视觉验收/配额交接经验（[2026-12-02 会话复盘](../../archive/changes/implemented/process_2026-12-02-session-reflection/evidence.md)）。资源上限、测试分工见根 `AGENTS.md`，派发命令见 `.agents/skills/system-herdr-core/SKILL.md`。

| 现象 | 原因 | 做法 |
| --- | --- | --- |
| Codex worker 不能建 worktree、`pnpm install` 失败、写不了 `.agents` 下的报告 | 以 `-s workspace-write` 沙箱启动时，`.git` 与 `.agents` 是只读挂载，pnpm 打不开 store 锁（2026-11-29 发布、11-23 前后 21 次 `blocked (permission)`） | 按 `system-herdr-core` 启动：Codex 带 `--no-daemon --dangerously-bypass-approvals-and-sandbox`（用户 2026-11-30 确认默认跳过审批和沙箱）。若因故仍以沙箱启动，由 Lead 建 worktree、跑安装与候选、写 `.agents` 记录，worker 把草稿写到 `temp/dev/` |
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
