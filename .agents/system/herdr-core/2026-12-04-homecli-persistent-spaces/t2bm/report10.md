# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report10.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — done

## 成果与运行指针

`hc/views` 提交 `2810e9f74ddf07b723ee55d7f52cd60e04f8d8dd`，`fix(homecli): 恢复历史定位所需的会话代次`。工作区干净。

- `plugins/homecli/src/engine/index.ts` — 桌面 `homecli.sessions.list` 复用 `sessionView` 返回现有进程代次。点历史的「前往会话」时，界面可按会话 ID、终端地址和代次核对定位回执，继续聚焦同一实际分栏。 [改动前的共享投影](https://github.com/NAMEWTA/huhu/blob/e32c1caf9398e703fde578e9b7350018f8ee1ecd/plugins/homecli/src/engine/index.ts#L311) · [历史定位引擎入口](https://github.com/NAMEWTA/huhu/blob/e32c1caf9398e703fde578e9b7350018f8ee1ecd/plugins/homecli/src/engine/index.ts#L1020)
- `plugins/homecli/test/tool-exposure.test.ts` — 沿用 CLI 与 HTTP MCP 启动 Pi 历史的夹具，经桌面调用身份分别读取列表和历史定位，核对同一会话的运行状态、终端地址及进程代次，定位回执也须指向原落位。
- `tests/e2e/agents/homecli-machines.spec.ts` — 仅同步双机提交用例的操作顺序。先点「提交…」，再在确认框填写「提交说明」，继续断言所选文件只提交到指定机器。

### 已运行的验证

- 修复前在共享锁下运行 `volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/tool-exposure.test.ts -t 'Pi 历史绑定指定 Space 和来源版本'`。两条回归都在同一处失败，列表的运行状态和终端地址正确，`generation` 缺失。
- 修复后在共享锁下运行同文件，筛选 `Pi 历史绑定指定 Space 和来源版本|核对会话、布局和审查的当前对象代次|四种入口共享 homecli 能力`。5 通过，8 项被筛选跳过。
- 共享锁下执行 `volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` 通过。三个改动文件的 oxfmt、oxlint 和 Git 差异检查通过。 [修复前后日志与类型检查](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task10/)

### 需 Lead 重跑的桌面用例

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 从所选工作树恢复原生历史并按新进程定位原分栏 |
| `tests/e2e/agents/homecli-machines.spec.ts` | homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响 |

### 未运行的验证

桌面 E2E、视觉截图、全量单测、全仓类型检查、全仓 lint、构建、打包和 `pnpm knip`。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：在 `2810e9f7` 上运行 workbench-tools、hc09、hc10、homecli-machines（33 通过、3 失败）及 shell/acceptance/workbench-baseline 子集（19 通过、3 失败、1 跳过）。hc05「从所选工作树恢复原生历史…」与双机提交用例通过。Space 菜单禁用的 3 项已由 hc/core `bbba7f9f` 修复，不计。仍失败：hc05 :93 的 review-panel same.md（:187）、shell :1559 的 history-locate（:1699）、UX10 :1306 的「新终端」焦点。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-10/summary.txt) · [子集](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-10b/summary.txt)。转 task11。

2026-12-04 Lead：已由 task11 接续并通过。done。
