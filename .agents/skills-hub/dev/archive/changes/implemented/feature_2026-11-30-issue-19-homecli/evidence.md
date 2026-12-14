# #19 homecli 验收汇总

> 2026-12-02 归档：本 Change 约定的 Linux 整合候选交付已完成并随 `0.0.2`（`main@ff0d8ec3`）合入推送，后续 `bug-fix_2026-12-01-v001-ux-repair` P04 在 `main@10e28897` 接替了旧只读预览卡与工作台入口。原路径 `.agents/dev/changes/2026-11-30-issue-19-homecli`；归档路径 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli`；主类型 feature。提炼到长期知识：[Agent 与 homecli](../../../../notes/context/agent-launch.md)。

- **最终冻结候选**：`main@544b6629`（2026-12-01，Linux x64 `wta-ubuntu`，宿主官方 `hc 0.1.22`）；v0.0.1 P04 整合复验 `main@10e28897`（`0.0.2`：`ff0d8ec3`）
- **状态**：已归档（`implemented`）。Linux 开发与整合候选验证全部通过，随包 HC 分发链已彻底移除、全仓已切换至 `homecli` 正式命名；Windows/macOS、release 安装包、真实远程 HC machine、真实 SSH/密钥及正式 1/4/8 pane 多轮跨版性能对比仍单列为 **未验证（用户自测）**。
- **已确认界面基线**：[prototype-review.md](prototype-review.md)（`4a87fc9c`）

## 同一候选全局验证（Linux）

| 检查项 | 命令 / 范围 | 结果 | 日志 |
| --- | --- | --- | --- |
| 静态 / 类型 / 构建 | `c12-static`、`c12-typecheck`、`c12-build`（无 `apps/desktop/resources/herdr/`，无 `scripts/herdr.lock.json`） | 全 0 错误 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-{static,typecheck,build}.log` |
| 全量单测与 Vendor | `pnpm test`（2783/2783 通过）与 `pnpm test:vendor`（9148/9148 通过） | 全部通过 | `c12-vitest.log`、`c12-testvendor.log` |
| 双机隔离与跨模块独立 | `tests/e2e/agents/homecli-candidate.spec.ts`（停用 SSH 双机隔离 HC 断流重挂与同名历史）及 `tests/e2e/ssh/independent-runtime.spec.ts` | 全部通过 | `c12-e2e-combined.log` |
| 终端吞吐与停机回收 | `tests/e2e/perf.spec.ts`「终端吞吐：10 MiB 输出期间界面输入响应 p95 ≤ 100 ms」（含 `010d1aaf` Engine HTTP 停机回收修复，p95 31.9 ms，描述符与进程回收） | 通过 | `c9-e2e-flood.log`、`c6-e2e-hc.log` |
| 工作台与矩阵 E2E | `homecli-machines`、`homecli-terminal-canvas`、`homecli-workbench-tools`、`linux-environment`、`shell.spec.ts`、`web-share.spec.ts`、`web-terminal-widgets.spec.ts`、`ux-matrix` W1 18/18 | 全部通过 | `c2-e2e-agents-1.log`、`c3-e2e-rest.log`、`c6-e2e-hc.log`、`u09c-7.log` |

## 逐票报告索引

- [01 基线与目标身份](evidences/01-baseline.md)
- [02 连接已装 HC 并添加真实远程机器](evidences/02-remote-transport.md)
- [03 首次准备与官方安装](evidences/03-host-runtime.md)
- [04 目标机工作区与 Git](evidences/04-target-workspaces.md)
- [05 原生历史提供方](evidences/05-native-history.md)
- [06 Task 派遣与周期观察](evidences/06-controlled-runs.md)
- [07 确认工作台原型](evidences/07-workbench-prototype.md)
- [08 终端画布与生命周期](evidences/08-terminal-canvas.md)
- [09 Agents、历史与工作区工具](evidences/09-workbench-tools.md)
- [10 名称、权限与消费者切换](evidences/10-cutover.md)
- [11 同一候选实机验收](evidences/11-candidate.md)

## 未验证项（用户自测）

- Windows x64、macOS arm64、Linux x64 release 安装包（含打包后 `--via` 参数拆分、无随包 HC 检查及平台剪贴板/IME）。
- 真实远程 HC machine、真实 OpenSSH 登录与密钥、真实 provider 原生受理回执。
- 1/4/8 pane 正式多轮 Electron 性能基线对比（`scripts/measure-homecli-workbench.mjs` 已通过 `--smoke` 校验）与固定版 `herdr-app` 有数据实机并排截图。
