# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system`
- terminal_address — `t2c6`，本机默认 Core，Lead 为 `t2br`
- task — `task02.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task02.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report02.md`
- 执行结果 — done，三例分析和修正已提交，运行验证待 Lead 全量任务释放验证锁。

## 成果与运行指针

工作目录为 `wave-t3-settings`，分支为 `t3/frame`。基线为 `23e6baf1`，前轮候选 `1cf89f5d` 和 `cccf8ef2` 的全量日志中这三例均通过。 [本轮全量日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log) · [前轮候选日志](../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/runs/s3/cand/e2e.log) · [D3 手机导航决定](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md)

| 全量序号与用例 | 根因、证据与修正 | 提交 |
| --- | --- | --- |
| #410 · `tests/e2e/ssh/lifecycle.spec.ts` · mo10 SSH 窄窗目录返回恢复焦点，工具切换和通知抽屉保留原终端 | **新契约对应的测试调整。** 旧测试请求 830px，基线以 SSH 模块容器 ≤900px 判断窄窗。票 05 按 D3 改为外壳低于 820 CSS px，共享断点下才渲染「主机目录」按钮。trace 已点中远程连接，随后在该按钮处超时。改用渲染器 819px 视口并通过工作台抽屉进入远程连接。目录归焦、右侧面板切换、通知互斥、原终端节点与会话 ID 断言悉数保留。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/ssh-lifecycle-mo10-SSH-窄窗目录返回恢复焦点，工具切换和通知抽屉保留原终端/trace.zip) | `99d9962b` |
| #425 · `tests/e2e/ssh/remaining.spec.ts` · H4.3 整工作区换窗和移回保留布局、全部分栏与焦点，目标分栏失败时保持原窗口 | **基线已有的产品竞态。** trace 中左右新窗输入已到达各自服务器，移回后原左分栏的聚焦断言通过，紧接着的 `restored-left` 一直未到服务器。基线 `23e6baf1` 的 `WorkspaceRunView` 及 SSH 桥接代码和候选一致。原窗口通过 Electron IPC 得知新窗口关闭，经独立的 WebSocket `mode: control` 消息恢复写入权，二者没有先后保证。在后者之前，`TerminalView` 的观察模式会过滤输入。现在 `WorkspaceRunView` 复用已存在的 `onTerminalInput` 状态，活动分栏可输入后才把焦点还给终端。保留原 E2E 的自动归焦和紧接着键入的断言，仍需实际复跑验证修复。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/ssh-remaining-H4-3-整工作区换窗和移回保留布局、全部分栏与焦点，目标分栏失败时保持原窗口/trace.zip) | `23795c6e` |
| #649 · `tests/e2e/workflows/acceptance.spec.ts` · ACC-AG-11 本机没有任何受支持 CLI：新建会话默认选中 Shell，未安装的智能体不可启动 | **基线已有的测试环境依赖。** trace 找到「新建会话」按钮，但始终是 disabled。基线与候选都要求本机 Core connected。这次 Playwright 进程未指定 `HUHU_HOMECLI_HC_BIN`，宿主入口在用户的 `~/.local/bin`，原夹具同时隔离 PATH 和 HOME，导致探测不到 Core。复用 `candidateHostHc` 在隔离前解析真实宿主 HC，再用 `HUHU_HOMECLI_HC_BIN` 显式传给隔离桌面。保留空 PATH、Unix 空 HOME、Windows 系统 profile 与原 Shell 回退断言，结束后回收临时目录。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-acceptance-ACC-A-a2249-：新建会话默认选中-Shell，未安装的智能体不可启动/trace.zip) | `99d9962b` |

三个改动文件的 `oxfmt --check`、`oxlint -c oxlint.json` 和 `git diff --check cef6c7d2..99d9962b` 通过。按 Modern Web Guidance 核对模态导航的焦点与触发入口。三个用例均无主题颜色断言。

## 未运行的验证

- `flock -n /home/wta/projects/huhu/temp/dev/verify.lock true` 返回 1，Lead 的全量 E2E 仍在运行。本次未启动单测、E2E、构建、打包、全仓检查或截图验证。
- 验证锁释放后，逐文件跑 `pnpm exec vitest run plugins/ssh/test/terminal-runtime.test.ts` 和 `pnpm exec vitest run plugins/ssh/test/workbench-motion.test.tsx`。前者覆盖整组控制权转移与归还，后者覆盖 SSH 窄窗切换、归焦与终端保留。
- Lead 使用包含 `23795c6e` 的已构建产物，逐一复跑 `pnpm e2e tests/e2e/ssh/lifecycle.spec.ts -g 'mo10 SSH 窄窗目录'`、`pnpm e2e tests/e2e/ssh/remaining.spec.ts -g 'H4\.3 整工作区换窗'`、`pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'ACC-AG-11'`。

## 阻碍与接续

- #425 以原分栏自动聚焦后的第一笔输入是否到达假 SSH 服务器完成实机验收。
- #649 以宿主 HC 可用而智能体 CLI 缺失的环境验收。当前夹具保留 Windows 使用宿主 profile 的既定约束。

## Lead 验收

- 2026-12-05 Lead 收到；待全量结束后复跑。manifest 记 `done`，接 task03。
