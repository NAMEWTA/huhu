# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t241
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/report05.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/08-terminal-canvas.md
- 执行结果 — done

## 成果与运行指针

- `29560d09fb17b69cce93ab03238b28b8e83da4f6` 交付 #19 08。本机与目标工作区共用 U01 标签栏、画布和关闭对话框。四向、中心及跨 Tab 移动只提交一次 CAS，支持键盘焦点、尺寸恢复、settle、park 和 keep。远端结束进程前，在确认与调用阶段分别核对原地址、代次、实际受影响的子终端和当前控制 socket。观察者只能收起视图。
- `9b561e0b5f6303720603e40cc118ee334d5f01a6` 补足远端启动重试的原收据核对，并在终端桥测试验证断流撤销控制凭据。
- 验收记录提交 — `e3d009e65a8869128512ac2a5d6f737494317170`
- 验证原始日志 — `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/08-terminal-canvas/`。Linux、Node 24.22.1，共享锁内串行。布局 7、画布 4、生命周期 3、暴露门禁 12、目标工作区 4、机器夹具 5、终端桥 2、TerminalView 1、SSH 终端 5、SSH 工作区布局 11 项通过。Engine 工作区 4 项通过，并用真实本机 HC 单独通过旧分栏版本防重跑与防误终止用例。另在两个隔离本机官方 HC 0.1.22 间通过转发、原终端重挂和本机布局验证用例。
- `pnpm --filter @huhu/plugin-agent-cli run typecheck`、`pnpm --filter @huhu/ui run typecheck`、`pnpm --filter @huhu/engine run typecheck` 均通过。
- Lead E2E — `tests/e2e/agents/homecli-terminal-canvas.spec.ts`「#19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次」「#19 08 批量关闭只弹一次，安全焦点和取消返回后可收起视图」，`tests/e2e/agents/homecli-machines.spec.ts`「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」，`tests/e2e/workflows/web-terminal-widgets.spec.ts`「G7.2 同包 Web Agent 观察、接管并刷新原 shell 会话」。真实 PTY、焦点与尺寸复用的其余 spec 和用例名见业务报告「待 Lead 验收」。
- 浏览器与 Electron E2E 由 Lead 执行。真实远程 HC machine、真实 SSH 主机及密钥、Windows/macOS 和 release 打包 **未验证（用户自测）**。
- 已向 t244 交接 AgentCliModule、样式和描述符。共享 target-workspaces、对应测试和上游台账仅提交本票段落。Engine index 无需修改。

## 阻碍与接续

无。

## Lead 验收

清单：t241 task05.md → done（派发层面）。E2E 由 Lead 运行。后续：待第四批 E2E 结果后派发修复。
