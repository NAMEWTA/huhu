# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t243
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/01-baseline.md
- 执行结果 — done

## 成果与运行指针

- `a077747cb03c30c200b728137ba11e8424ae7fde` 冻结 SSH 主流程入口与授权矩阵、合同样例、资料保全、原型状态、R01–R12 和统一测量口径。沿用 ssh2 fake server 构造四步隔离夹具，实测 A→B→C→D、拒绝 A→D、关闭后四端连接回收。
- `755f5bef4e49d0aee28dca9c6f6f1f02c87f16ea` 保存 01 实施记录。无依赖或 lockfile 变更。
- Linux 定向单测在本检出串行持锁执行。前缀为 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run`，依次为 `plugins/ssh/test/workbench-baseline.test.ts` 4/4、`plugins/ssh/test/manager.test.ts` 35/35、`plugins/ssh/test/domain-exposure.engine.test.ts` 2/2。包级 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-ssh run typecheck` 0 错误。
- 原始日志 — `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/01-baseline/`，见 `unit.log`、`manager.log`、`exposure.log`、`typecheck.log`。
- Lead E2E — `tests/e2e/ssh/workbench-baseline.spec.ts`，「SSH Engine 从空配置逐跳连接四个隔离夹具并回收连接」。Web 和外部客户端的既有对照用例名见业务验收报告。
- 真实 SSH、密钥、远程机器、OpenSSH 四节点网络与性能、Windows/macOS、release 打包为未验证（用户自测）。基线选择最多 4 个 SSH 节点、上传会话最大 4 GiB、分块 256 KiB。后续性能预算待同条件测量。

## 阻碍与接续

无阻碍。等待 Lead 派发 02。

## Lead 验收

清单：t243 task01.md → done。业务验收见 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/01-baseline.md「Lead 验收」。后续：派发 #20 02
