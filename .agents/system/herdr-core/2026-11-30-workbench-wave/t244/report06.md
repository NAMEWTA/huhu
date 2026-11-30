# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report06.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/10-cutover.md
- 执行结果 — done

## 成果与运行指针

- 合并基线 `898777f3` 纳入 `main@7eff73d3`。实现提交 `fa029f8096fac7011688af95c25b28048bbdbd8c`。验证记录提交 `34ed7d6877adc09626b0b029dce2416e09275355`。
- 插件目录及包、Engine 注册、Desktop 与邀请 Web、CLI/MCP、Task、Automations、Notes、持久化和导出同批启用 homecli。manifest 的 104 个能力逐项对应运行时描述符。允许旧格式出现在部署保留材料、冷导出排除规则、回归夹具与历史来源。
- 四入口同一 Space 的连续修订、输入校验、版本冲突、旧名称与撤权后重试通过。冷导出验证排除机器路径与标识，当前可移植 Space 仍可恢复。旧观察目标显示需重建，保留原计划。
- 在 Linux 持共用验证锁执行 `volta run --node 24.22.1 pnpm --filter @huhu/<包> run typecheck`，16 包通过。执行 `volta run --node 24.22.1 pnpm exec vitest run <单文件>`，暴露策略 13 项、冷导出 1 项、HC 观察 2 项、Notes 历史摄取 10 项、Vault 打包格式 18 项、Workbench 查询 38 项、远端派遣 1 项，共 83 项通过。逐包和逐文件命令详见业务验收报告，原始日志与全仓调用点清单在 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/10-cutover/`。
- E2E 交 Lead 执行。 `tests/e2e/workflows/web-share.spec.ts` 的「#19 10 桌面、获邀 Web、CLI 和 MCP SDK 发现同一 homecli 工作区并按入口撤权」。`tests/e2e/workflows/task-journey.spec.ts` 的「T7.2 AU13 Linux 定时与手动运行共享 Tasks 派遣，待处理可定位受阻子运行」与「停用时已受理的手动和定时运行继续收尾，未受理队列重启不派发」。
- 未运行 Playwright、真实部署排空和 Linux 候选安装包验收。Windows/macOS、真实 SSH 主机与密钥、真实远端 HC machine、发布打包未验证（用户自测）。

## 阻碍与接续

实施无阻碍。真实部署前按业务报告核对并排空已受理 attempt。本检出探针未发现运行中的候选 Engine、Electron 或 Core。实现提交已回告 Lead。wave-knowledge 使用 `NATIVE_HISTORY_SERVICE` 获取 `homecliNativeHistory`。M11 的新夹具路径 `plugins/homecli/test/fixtures/hc-history-core.ts` 已回告 t240。

## Lead 验收

清单：t244 task06.md → done（派发层面）。E2E 由 Lead 运行。后续：task07.md（#19 11 实施部分）。
