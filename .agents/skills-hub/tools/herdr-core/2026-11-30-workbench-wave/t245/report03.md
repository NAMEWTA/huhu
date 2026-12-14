# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/evidences/08-management-grants.md
- 执行结果 — done

## 成果与运行指针

- `b43de88b4c55240911fb0b3493c99e4a7fe00b68` 在 `wave/ux` 实现 #20 08。共享改动涉及 contracts 策略 schema、Kernel 策略 CAS 和 MCP 主体、Engine 授权到期通知、Workbench U08 插槽、SSH 主机及路由守卫和复用台账。
- `67377d95aa3d1e94a62d87233eb8855f9d55cfa1` 记录实现、候选和基线结果及待验收项目。
- `ssh.hosts` 的已选主机范围与按主体保存的 `ssh.management` 共用 M3 的策略 revision。管理权绑定本机 CLI 或指定 MCP 凭据，支持长期、UTC 日期、撤销和 CAS 恢复。Task 委派限制仍适用，作业与回执维持单会话所有权。
- 以下 Linux 命令以 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 为前缀串行运行。
  - `pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts` — 101 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/kernel-exposure.log)
  - `pnpm exec vitest run plugins/ssh/test/domain-exposure.engine.test.ts` — 3 项通过。真实 MCP 请求和 CLI 入口覆盖 F03/F04，包含重开、受限主体、授予、撤权、管理回执以及作业隔离。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/ssh-domain-final.log)
  - `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'edits SSH routes|confines host edits|legacy policy defaults'` — 5 项通过，2 项失败，57 项未选中。两项是已认证连接在路由变化后关闭的旧断言，在 `6811b929` 基线复现。[候选日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/ssh-route-regression.log) · [基线日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/ssh-route-baseline.log)
  - `pnpm --filter <包名> run typecheck` — `@huhu/contracts`、`@huhu/kernel`、`@huhu/plugin-ssh`、`@huhu/engine`、`@huhu/workbench` 各退出 0。[原始日志目录](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/08-management-grants/)

### Lead 运行的 Playwright 用例

- `tests/e2e/ssh/management-grants.spec.ts` — SSH 网关按 MCP 凭据授予到期管理权、拒绝过期草稿并支持撤销恢复。
- `tests/e2e/ssh/settings.spec.ts` — SSH host grants are editable from desktop and invited browser workbenches。

### 未验证

- Linux Playwright、跨 UTC 日期自动刷新，以及和 M3 实际知识授权组合验收。跨组 CAS 已使用 Kernel 合同夹具验证。
- Windows/macOS、真实 SSH 主机和密钥、真实远程 HC、发布打包未验证（用户自测）。

## 阻碍与接续

无实施阻碍。Lead 在整合版本核对旧连接关闭断言，基线及候选均在 `public-resources.engine.test.ts:291` 等待关闭时失败。#20 04 的 `PublicSshProbes.revalidateRoutes` 跳过已认证的连接。

## Lead 验收

清单：t245 task03.md → done（派发层面）。E2E 由 Lead 运行。后续：task04.md。
