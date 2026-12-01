# #20 SSH 工作台验收汇总

> 2026-12-02 归档：本 Change 约定的 Linux 整合候选交付已完成并随 `0.0.2`（`main@ff0d8ec3`）合入推送，后续 `bug-fix_2026-12-01-v001-ux-repair` P05 在 `main@10e28897` 接替了文件抽屉与五个相邻面板的旧布局。原路径 `.agents/dev/changes/2026-11-30-issue-20-ssh-workbench`；归档路径 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench`；主类型 feature。提炼到长期知识：[SSH 模块](../../../../notes/context/ssh.md)。

- **最终冻结候选**：`main@544b6629`（2026-12-01，Linux x64 `wta-ubuntu`）；v0.0.1 P05 整合复验 `main@10e28897`（`0.0.2`：`ff0d8ec3`）
- **状态**：已归档（`implemented`）。Linux 开发与整合候选验证全部通过（无 HC 独立运行、四跳隔离夹具、终端/SFTP 分栏、四类隧道、管理授权与 Desktop/Web/CLI/MCP 四入口）；真实 SSH 主机/密钥/OpenSSH 四节点网络、正式性能基线对比、Windows/macOS 与 release 安装包仍单列为 **未验证（用户自测）**。
- **已确认界面基线**：[prototype-review.md](prototype-review.md)（`a7800215`）

## 同一候选全局验证（Linux）

| 检查项 | 命令 / 范围 | 结果 | 日志 |
| --- | --- | --- | --- |
| 静态 / 类型 / 构建 | `c12-static`、`c12-typecheck`、`c12-build` | 全 0 错误 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-{static,typecheck,build}.log` |
| 全量单测与 Vendor | `pnpm test`（2783/2783 通过，含全部 `plugins/ssh/test/*`、`apps/cli/test/ssh-*` 与四跳 fake 性能探针）与 `pnpm test:vendor`（9148/9148 通过） | 全部通过 | `c12-vitest.log`、`c12-testvendor.log` |
| 独立运行与管理授权 | `tests/e2e/ssh/independent-runtime.spec.ts`、`tests/e2e/ssh/management-grants.spec.ts` | 全部通过 | `c12-e2e-combined.log`、`c12-e2e-grants.log` |
| 全量 SSH E2E 与矩阵 | `tests/e2e/ssh/*.spec.ts`、`tests/e2e/workflows/ssh-workspaces.spec.ts`、`tests/e2e/workflows/acceptance.spec.ts`（跳板与认证）、`ux-matrix` SSH 18/18 | 全部通过 | `c2-e2e-ssh-{1,2}.log`、`c2-e2e-workflows-2.log`、`c3-e2e-rest.log`、`c5-e2e-auth.log`、`u09c-8.log` |

## 逐票报告索引

- [01 能力与基线](evidences/01-baseline.md)
- [02 独立运行与有界 Exec](evidences/02-independent-runtime.md)
- [03 确认工作台原型](evidences/03-experience-prototype.md)
- [04 密码、逐跳认证与路由](evidences/04-password-route.md)
- [05 终端、分栏与流控](evidences/05-terminal-workspace.md)
- [06 SFTP 与客户端传输](evidences/06-file-transfers.md)
- [07 隧道规则与运行](evidences/07-tunnel-rules.md)
- [08 配置管理授权](evidences/08-management-grants.md)
- [09 CLI、MCP、获邀 Web](evidences/09-client-journey.md)
- [10 同一候选、旧路径与监控回归](evidences/10-candidate.md)

## 未验证项（用户自测）

- 真实 SSH 主机、真实密码/密钥/证书/OTP、真实 OpenSSH 四节点网络与 GatewayPorts。
- 基线与候选的正式四节点 OpenSSH 性能/RSS/大文件对照（`scripts/measure-ssh-workbench.mjs` 与探针已通过四跳 fake 校验）。
- Windows x64、macOS arm64、Linux x64 release 安装包、真实用户旧 SSH 资料外部保全及 Termix 实机并排截图对照。
