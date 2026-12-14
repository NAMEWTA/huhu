# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task15.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task15.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report15.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/04-external-sessions.md（由 Lead 写，你不改）
- 执行结果 — done

## 成果与运行指针

提交 `533aeeaf9bf2bd52012bf88508b0f715dc24201f`（`fix(homecli): 显示已核实的受控任务归属`），分支 `hc/core`，工作区干净。

| 改动 | 实现与依据 |
| --- | --- |
| 引擎和共享会话行 | 增加 `controlled: true`，取自引擎已经核实的本机 `controlled`／`dispatchOwned` 或目标机启动记录。复用原 Vault、机器、Core 与进程代次校验。会话列表只接收这一布尔标识。 [引擎 projection](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/engine/workbench-agents.ts:133) · [共享结构](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/shared/workbench-agents.ts:29) |
| 受控任务行 | 「全部会话」和 Space 会话树共用来源文案。受控项显示「受控任务」，外部项显示「外部」，各自行状态照常使用既有状态标记。侧栏按钮的可访问名称也带来源。 [全部会话](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/WorkbenchAgentTree.tsx:38) · [Space 会话树](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/WorkbenchSpaces.tsx:19) · [v5 来源文案](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L20) |
| `stage3-sessions`、`stage3-sessions-dark` | 这两种截图使用一个私有宿主 HC 和两台以私有 socket 连接的目标 HC。通过 Tasks 共用的 `HcMachines.launchProgram` 启动「核对用例」的真实 Shell 进程并登记受控事实，核对存活状态与 PID，再按会话 ID 验证界面上的「受控任务」。普通示例由 HC 收到的 `status.app` 表明 Codex、Claude Code、Pi 或 Shell，截图前断言对应的图标，同时保留父子分组和实际断线待核对场景。 [会话夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/tests/e2e/visual-stage3.spec.ts:478) · [v5 会话行](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L92-L109) |
| `stage3-unclassified` | 保留首条 Shell，为第二条「部署检查」设置 Pi 的 `argv[0]`，截图前核对 `Pi · lab/t13` 与 Pi 图标。 [未归类夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/tests/e2e/visual-stage3.spec.ts:547) · [v5 外部发现](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L204-L226) |
| `stage3-remote-menu` | 菜单标题的文件夹使用 Space 自身色位生成浅色底块，按主题取 v5 的混色比例。弹层使用 v5 的 `--shadow-dialog`，强制颜色下图标底块保留可见边界。该样式也由本机 Space 菜单共用。 [菜单样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/workbench-tools.css:413) · [v5 标识](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.css#L1-L12) · [v5 阴影](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L1047-L1052) |

逐张核对了第四轮追加的深色会话、未归类和远端菜单并排图。按 Modern Web Guidance 核对状态文字、颜色和菜单边界，浏览器基线取本机 Electron 44.9.1 捆绑的 Chromium 152.0.7977.167。 [第四轮评审](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r4) · [并排图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs)

### 已运行的验证

- 用 Node 24.22.1 持共享验证锁串行运行 `pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts`，20 项通过。新增验证覆盖本机两种受控来源、目标机受控启动、父子独立归属、普通会话和同地址不同代次。 [引擎单测](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/test/target-workspaces.test.ts:648) · [运行日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task15/target-workspaces.log)
- 持同一锁运行 `pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`，35 项通过。验证全部会话区分受控、外部和普通行，以及侧栏受控行的可见文字和可访问名称。已有 Vitest workspace 配置及 JSDOM `search` 标签提示。 [界面单测](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/test/workbench-motion.test.tsx:726) · [运行日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task15/workbench-motion.log)
- 持同一锁运行 `pnpm --filter ./plugins/homecli exec tsc --noEmit -p .`，通过。改动文件的 `oxfmt`、`oxlint` 和 `git diff --cached --check` 通过。 [检查附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task15)

### Lead 待重跑的用例及重拍状态

- `tests/e2e/visual-stage3.spec.ts` 重拍 `stage3-sessions`、`stage3-sessions-dark`、`stage3-unclassified`、`stage3-remote-menu`。共享样式可同时重拍 `stage3-space-menu` 核对本机菜单。会话两种主题使用当前候选指定的官方二进制 `HUHU_HOMECLI_HC_BIN`。
- `tests/e2e/agents/homecli-machines.spec.ts`「hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态」复核列表分组与定位。

### 未运行的验证

E2E 用例、实机截图、真实 Web 联验、全量套件、构建、打包、全仓类型检查和 lint、`pnpm knip`。截图夹具中的真实进程启动与渲染结果待 Lead 在候选版本上运行。

## 阻碍与接续

无。

## Lead 验收

2026-12-04 Lead：在 `533aeeaf` 上运行 homecli-machines.spec.ts 25 项全过（含 hc04 A15 A18）。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-15/summary.txt)。截图在三方合并后统一重拍。清单 done。
