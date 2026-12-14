# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/01-baseline.md
- 执行结果 — done

## 成果与运行指针

- `f0aefeff44c1e9f695d71e53e870e90f154cb1e4` 增加同名目录、终端、历史与 Task 夹具，以及身份单测。
- `49ce437fc99d37b4f05fb2072d9d833d8428b397` 记录 workspace/terminal/Task 等身份、owned/borrowed 与重连语义、§7 的 12 行命令及协议映射、消费方、分发退出顺序和测量窗口。
- `0d74f9b0c891b4e44004f731d488ae6d3df332b7` 登记复用台账，提交仅包含 homecli 条目。
- 共享锁下 `volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/homecli-baseline.test.ts` 4 项通过，`volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/workspace-canvas.test.tsx` 2 项通过，`volta run --node 24.22.1 pnpm --filter @huhu/plugin-agent-cli run typecheck` 退出 0。锁路径为 `/home/wta/projects/huhu/temp/dev/verify.lock`。
- 本机 Linux HC 0.1.22 generation 1 探针通过。两套隔离的本机 Core 同地址进程保持独立，附着不改变进程身份，输入标记只出现一次，keep 关闭保留活进程，文档 CAS 拒绝陈旧写入。冻结 schema 与实际 Core 的 36 个 RPC 一致。原始探针和日志位于 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/01-baseline/`。
- 本票无新增或需 Lead 单独运行的 E2E。Linux 实机界面对照、真实 IME、性能数值与跨入口联验由对应后续票取得。真实远程 HC machine、真实 SSH 和密钥、Windows/macOS、发布打包未验证（用户自测）。

## 阻碍与接续

无阻碍。02 可使用已提交的协议矩阵、租约与重连夹具。

## Lead 验收

清单：t244 task01.md → done。业务验收见 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/01-baseline.md「Lead 验收」。后续：派发 #19 02
