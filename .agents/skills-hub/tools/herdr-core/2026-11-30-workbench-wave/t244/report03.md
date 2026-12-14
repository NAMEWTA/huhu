# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/03-host-runtime.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/04-target-workspaces.md
- 执行结果 — done

## 成果与运行指针

### #19 03 宿主首次准备及退出随包分发

- `70387544d02409dd0288b5b51844c1a3d8c5fc65` 切换到宿主官方 HC，覆盖发现、握手、同用户安装锁、取消/重试与更新，删除随包下载器、锁、资源及运行时注入。
- `fd7471b5adf9e5a93a11819eeee827545fc2d5c6` 清理桌面打包前钩子的随包 Core 检查，保留原生 Agent PTY 步骤并记录实施证据。
- `ac9a736605024c590191a0fb3a7c41065b401e30` 同步首次启动等待时限与准备阶段，加入包管理器所有权和更新所用 Core 环境的回归测试。
- `HUHU_TEST_OFFICIAL_HC_INSTALL=1 pnpm exec vitest run plugins/agent-cli/test/hc-host-runtime.test.ts` 6 项通过。隔离 HOME 首次双请求安装官方 HC 0.1.22 成功，9.063 秒。一次复跑上游 TLS 中断，重试成功，9.820 秒。最后夹具复核 5 项通过，真实安装用例按开关跳过。
- `pnpm exec vitest run apps/engine/test/web-share.test.ts -t '停用 Agent 且缺少 HC 和原生 PTY'` 1 项通过，另一项按筛选跳过。缺 HC、停用 Agent 时 SSH 仍能访问夹具，并释放远程 Shell 和文件会话。
- `pnpm exec vitest run packages/herdr-client/test/herdr-core.test.ts` 与 `pnpm exec vitest run plugins/agent-cli/test/spaces-package.test.ts` 逐文件各 3 项通过。`pnpm --filter <包> run typecheck` 对 `@huhu/vault`、`@huhu/herdr-client`、`@huhu/plugin-agent-cli`、`@huhu/engine`、`@huhu/desktop`、`@huhu/cli` 依次均为 0 错误。

### #19 04 目标机工作区、Git 与布局

- `9e3f89bfce3df6673f7b5af3248835e57c65f510` 按稳定 HC machine ID 选择工作目录，完成 OS/CPU 核对、CLI、文件、终端、Git 及 worktree。布局按 Vault、目标机、Core、工作区与目录使用 CAS，并用已采纳的修订冷导出纯布局。
- `94828bc3aba9dc182250b1ef1b9baea046e2ce47` 记录固定源码来源、实测及 Lead 入口。
- `pnpm exec vitest run plugins/agent-cli/test/target-workspaces.test.ts` 3 项通过。双机器同名目录用不同文件、CLI、终端和真实 Git 仓库；只提交选中的文件，保留其他暂存内容及另一台机器的 HEAD。worktree 脏文件变化后，原确认失效。CAS 校验冲突，冷 ZIP 复原到可重新绑定的工作区。
- `HUHU_TEST_HOMECLI_HC=$(command -v hc) pnpm exec vitest run plugins/agent-cli/test/hc-machines.test.ts` 6 项通过，包括两个隔离本机官方 HC 0.1.22 经 `--via` 转发并回到原终端。
- `HUHU_AGENT_LAUNCH_TEST_BIN=$(command -v hc) pnpm exec vitest run apps/engine/test/agent-workspace.test.ts` 6 项通过。`pnpm exec vitest run plugins/agent-cli/test/spaces-package.test.ts` 3 项通过。`pnpm --filter <包> run typecheck` 对 `@huhu/plugin-agent-cli`、`@huhu/engine` 依次均为 0 错误。

Linux 所有命令均持 `/home/wta/projects/huhu/temp/dev/verify.lock` 并用 `volta run --node 24.22.1` 逐文件或逐包执行。原始日志保存在 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/03-host-runtime/`。无 npm 依赖及 lockfile 变化。最终候选包级复检读取 SSH 与共享 UI 基线 `869650d58cc3837c79113d36e3f51919dfefcf21`，以隔离同检出后续票的未提交代码。对应 0 错误日志为 `candidate-types-*.log`，文件读取记录为 `peer-typecheck-baseline/reads-complete.log`。

### 未运行及 Lead 验收入口

- `tests/e2e/packaged/packaged.spec.ts` 的「打包后：无随包 HC 的 Space 首次准备宿主并启动同一 shell 会话」。使用 Linux x64 候选打包产物，并核对包内资源。
- `tests/e2e/agents/homecli-machines.spec.ts` 的「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」。使用框架现有 Electron 启动入口。
- Windows/macOS、真实 SSH/密钥、物理远程 HC machine、release 打包 **未验证（用户自测）**。

## 阻碍与接续

无。E2E 已写，交 Lead 运行。

## Lead 验收

清单：t244 task03.md → done（派发层面）。packaged.spec 属发布打包测试，按用户授权不运行，记“未验证（用户自测）”；homecli-machines 新例由 Lead 运行。后续：task04.md（#19 05、06）。
