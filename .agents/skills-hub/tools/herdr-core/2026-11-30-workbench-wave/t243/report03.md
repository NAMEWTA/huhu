# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t243
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/04-password-route.md
- 执行结果 — done

## 成果与运行指针

- `de3db07f55c5ecaed558b608bd58ba372ffcda34` 实施 SSH 密码、逐跳认证、路由预览与原子提交。
- `869650d58cc3837c79113d36e3f51919dfefcf21` 保存业务验收报告的实施记录。
- 密码空、保留、替换、清空、仅本次输入分开处理。受保护存储故障时保留草稿，可显式转到仅内存连接。窄范围路由修改展示每个受影响主机的前后链及关联模板和规则，版本变化会拒绝整笔写入。
- 四节点夹具验证 A → B → C → D，包含不同账号及指纹、B 密码错误、C 多问两轮 KBI／OTP，以及拒绝、过期、取消与迟到回复。断开 B 时终端与文件会话退出，转发租约收到关闭事件。A → D 的捷径被夹具拒绝。
- Linux 定向测试逐文件持锁运行 67 项通过。命令统一使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀。
  - `pnpm exec vitest run plugins/ssh/test/host-auth.engine.test.ts -t 'blank password|protected credential failure|keyboard-interactive rounds|旧主机仅显示|自有密码在 Safe|替换失败'`，6 项通过。
  - `pnpm exec vitest run plugins/ssh/test/workbench-baseline.test.ts`，6 项通过。
  - `pnpm exec vitest run plugins/ssh/test/route-edits.test.ts`，9 项通过。
  - `pnpm exec vitest run plugins/ssh/test/draft-and-keys.test.ts -t '草稿|停用路由'`，3 项通过。
  - `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'external one-time password|a changed jump revision|answers only its original SSH'`，4 项通过。
  - `pnpm exec vitest run plugins/ssh/test/manager.test.ts`，37 项通过。
  - `pnpm exec vitest run plugins/ssh/test/domain-exposure.engine.test.ts`，2 项通过。
- `pnpm --filter @huhu/plugin-ssh run typecheck` 退出码 0，`git diff --check` 通过。
- 原始日志目录 — /home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/04-password-route

需 Lead 运行的 Playwright 用例

- `tests/e2e/ssh/host-records.spec.ts`
  - A02 SSH 草稿测试独立于保存和连接，空密码在首次信任后本次输入
  - B04 B05 更换共享跳板先列出目标、工作区模板和规则
  - SSH 保存版本、保持编辑失败草稿、复制与显式修改认证补丁
- `tests/e2e/ssh/trust.spec.ts`
  - A03 快连空密码在核对指纹后询问，结束时回收临时终端及连接
  - B01 B03 B04 四跳连接分别核对指纹及 C 的两轮回答，断开清理所有跳点
  - SSH 指纹变化阻断准确跳点，经已知主机核对和移除后重新确认

未验证项

- Linux Playwright 与原型同状态截图由 Lead 验收。请附四个节点的可达性和断开后的资源回收证据。
- 未验证（用户自测）真实 SSH 主机、真实密钥、真实远程机器、Windows、macOS 和 release 打包。四节点证据使用 1 个回环 TCP 服务和 3 个仅由上一跳映射访问的 Unix socket，未在独立网络命名空间运行 OpenSSH。
- 完整 CLI/MCP 端到端流程及终端、Exec、SFTP 与各转发方式的目标对照由 #20 09 验收。

## 阻碍与接续

无。

## Lead 验收

清单：t243 task03.md → done（派发层面）。host-records/trust E2E 由 Lead 在整合后运行。后续：task04.md（#20 05–07）。
