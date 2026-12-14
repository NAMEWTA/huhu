# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report07.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/11-candidate.md
- 执行结果 — done

## 成果与运行指针

- `6780eb1deea45d1995fff45e4978f9781525d0e7` 新增性能与资源采样、两套真实隔离 HC machine、断流重挂及同名历史 E2E。布局键长度修正随 `873f9f3e` 落地。
- 按 Lead 指定执行 `git merge --no-edit main`。合并提交 `92aa45ff` 包含 `04266e9f`。改名与当前包范围修复提交 `ef0cd58dc5620e74e78d9b499a60fe2a13b99a72`，已回告 Lead。Knip、PTY 文档与验证、notices、UX 矩阵和候选入口使用新名及宿主官方 HC。退役目录名只用于 ZIP 过滤和冷导出负例，以保护旧数据里的机器路径及身份。
- 验收矩阵和提交记录在 `68b1ae28fb53e3f1e2fa3b36169906c68f268d7e`。覆盖 Issue §13.1–13.4 的 7/9/9/6 项及 §13.5–6 的取证与性能方法。
- 在 Linux 持共享锁用 `volta run --node 24.22.1 pnpm` 串行验证。`--filter @huhu/<包> run typecheck` 对 vault、engine 和 plugin-homecli 合并后通过。`exec vitest run <单文件>` 的目标工作区和 HC machine 各 6 项通过。合并后的 Vault ZIP 19 项、Engine 冷导出 4 项和 Space ZIP 2 项通过，Engine 另 3 项被定向过滤。
- `exec node scripts/measure-homecli-workbench.mjs --smoke --hc /home/wta/.local/bin/hc --out <附件>/perf-smoke.json` 通过，收得一 pane 的 24 行预填、90 行持续输出、6 次标记往返，确认尾标、原输入顺序、进程退出及 socket 回收。该结果用于验证工具。原始日志、测量数据及类型检查结果位于 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/11-candidate/`。
- Lead 执行 `tests/e2e/agents/homecli-candidate.spec.ts` 的「#19 11 停用 SSH 后用两台隔离 HC 启动 Agent，断流重挂并区分同名历史」。同包可用 `scripts/accept-linux-candidate.sh homecli`。同时执行 `tests/e2e/workflows/ux-matrix.spec.ts -g 'U09 W1 homecli 工作台'` 和 `tests/e2e/workflows/web-share.spec.ts -g '#19 10 桌面、获邀 Web、CLI 和 MCP SDK'`。完整跨票 E2E 入口和命令见业务验收报告。
- 正式 Electron 1/4/8 pane 采样、Playwright、候选包和真实系统操作未运行。真实远端 HC machine、真实 SSH/密钥、Windows/macOS 和发布安装包未验证（用户自测）。

## 阻碍与接续

实施无阻碍。Lead 在同一冻结候选运行正式测量、双机组合、安装及包内取证。单 pane 辅助分隔条采样需要候选提供可见控件。没有可比较的正式结果前，性能结论待验收。工作树无未提交改动。

## Lead 验收

清单：t244 task07.md → done（派发层面）。#19 11 签收由 Lead 在最终候选执行。
