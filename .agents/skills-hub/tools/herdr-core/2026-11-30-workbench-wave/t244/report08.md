# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report08.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/11-candidate.md
- 执行结果 — done

## 成果与运行指针

- `git merge --no-edit main` 确认 `wave/remote` 已含 `main@ba5104c0`。
- 修复提交 `b1868c5f6d533f9b1fe6f2e8154133d38ed1c5f2`。修复 6-21 与 6-22 的容器宽度为 0、6-22 的远端启动夹具缺少布局版本与落点、6-23 的 Core 客户端连接顺序、6-24 的默认 Space 目录冲突。
- 证据提交 `5f0da04ab76407c993b62740a2265acf4e09f228`，分别追加到 08 画布、09 工作台、10 切换和 11 候选的实施记录。
- Linux 持共享锁以 `volta run --node 24.22.1 pnpm` 执行。 `--filter @huhu/plugin-homecli run typecheck` 通过。定向单测共 20 项，目标工作区 6 项、HC machine 6 项、工作台工具 3 项、画布 4 项和四入口 1 项。HC machine 包含实际的本机隔离 HC 转发与重挂。逐文件命令见候选报告。
- Chromium 几何夹具使用项目样式和最小 DOM。1280×800 与 800×600、125% 两档均由 0 宽恢复到内容区宽度，三处控件均命中。E2E TS 语法检查和 `git diff --check` 通过。附件 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/11-candidate/06-e2e-*.log`。

### 交 Lead 复跑

- `tests/e2e/agents/homecli-workbench-tools.spec.ts`，两例「#19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车」「#19 09 同一文件再次保存后，旧的提交确认会被拒绝」。
- `tests/e2e/agents/homecli-machines.spec.ts`，全文件七例。覆盖停用 SSH 后再挂原终端、协议重连与登录、同路径双机文件和 Git、同名历史恢复、自动化观察、可见终端应答登录和指纹、Agents 与搜索定位。
- `tests/e2e/agents/homecli-candidate.spec.ts`，「#19 11 停用 SSH 后用两台隔离 HC 启动 Agent，断流重挂并区分同名历史」。
- `tests/e2e/workflows/web-share.spec.ts`，「#19 10 桌面、获邀 Web、CLI 和 MCP SDK 发现同一 homecli 工作区并按入口撤权」。

## 阻碍与接续

实施无阻碍。实现者未运行 Playwright、构建或打包。真实远程 HC、真实 SSH/密钥、Windows/macOS、发布包未验证（用户自测）。

## Lead 验收
