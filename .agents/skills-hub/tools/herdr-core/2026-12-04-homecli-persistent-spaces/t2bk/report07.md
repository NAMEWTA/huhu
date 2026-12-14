# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report07.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/04-external-sessions.md
- 执行结果 — done

## 成果与运行指针

`hc/core` 提交 `0b1ea847f52332dd2377ae9f273d54cd743fbb3c`（`feat(homecli): 核实外部终端归属并整理全部会话`），直接亲本为 `2d112a329daff1e5aa8e3528781c692524845aa9`。工作区干净。本票进度已更新为「已实施，待 Lead 桌面联验」。[提交记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task07/commit.txt) · [24 个文件的完整清单](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task07/changed-files.tsv)

### 五条验收对应

| 验收条件 | 实现位置与验证方式 |
| --- | --- |
| 同机唯一且经核实的最深命中，工作台会话按回执归属 | `engine/external-session-ownership.ts` 复用 hc02 的 Git 公共目录与 worktree 清单，按目标 OS 比较完整路径，再核对实际检出。归属使用 HC 启动目录，`foreground.cwd` 供显示和搜索。等深冲突、前缀邻居、未知目录和未登记嵌套仓库由对应机器的「未归类」接收。`engine/workbench-agents.ts` 优先核对本机启动回执和 `HcMachines.matchingLaunch`。定向测试使用本机及两台协议夹具的 Git 对象，覆盖仓库外检出、嵌套仓库、跨机同路径、最长目录、等深冲突和前缀邻居。 |
| 目录保存与单项归入 | 每台机器的「未归类」按启动目录分组。点击会话附着原终端。保存目录后由引擎重算同目录会话归属，未知目录要求输入。显式「归入 Space」在写入前重新核对原地址、PID、创建时间和同机 Space 修订，将该代的选择写入 Vault 的设备状态。`AssignSessionDialog.tsx` 与 `LiveWorkspaceTerminal.tsx` 沿用原连接。定向测试覆盖同目录与未知目录保存、重复提交、只移动一项、重开引擎读取选择、附着 ID 相同以及替换代次拒绝旧选择。 |
| 退出、父子关系、去重与 Vault 隔离 | `workbench-agents.ts` 收起已核实退出或身份失效的组，保存已打开视图的目录信息。断线或暂时失去进程信息时保留已确认的行，回查仍执行 Vault 归属校验。机器和 Space 树、搜索及全部会话使用同一结果，父子只计一次。`target-workspaces.test.ts` 复核退出、临时未知、代次复用、附着前核对和其他 Vault 标签排除。`workbench-sessions.test.ts` 覆盖重复行、异常父环和分组计数。 |
| A15 搜索、筛选和分组 | `SessionBrowser.tsx` 使用原生搜索框与两组筛选、常显的分组选择。查询与状态、机器条件取交集。收起条件保留摘要；「清除筛选」保留搜索词和分组；零结果的「清空搜索与筛选」保留分组。点击行走既有终端定位。`workbench-motion.test.tsx` 验证操作、焦点、原行身份与两种清除；桌面用例覆盖窄窗、键盘、原终端、进程清单以及同名项目。 |
| A18 四种状态标记与可见计数 | `SessionMarker.tsx` 共用于优先级标题、会话行、侧栏与窗格。琥珀菱形、绿色实心圆、蓝色圆角方块和灰色空心环同时用形状与可读名称表达状态，强制颜色下使用系统前景色。分组按可见父子中的最高优先级，行继续显示各自的状态。定向测试验证父子计数、过滤后重算、离线待核对与重连恢复。亮暗、强制颜色和真实渲染由桌面用例复核。 |

### 改动范围与来源

- 引擎和共享模型包括 `external-session-ownership.ts`、`workbench-agents.ts`、`index.ts`、`target-machine.ts`、`target-workspace-capabilities.ts`、`target-workspaces.ts`、`workspace-worktrees.ts` 及 `shared/workbench-agents.ts`。Git 事实短期复用，Space 修订、应用内 worktree 变动和重连触发重取。本机已受管会话通过 HC 标签点查会话文件。`sessions.ts`、`terminal-bridge.ts` 与阶段二 versioning 路径保持原实现。[v5 归属模型](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/model.js#L190-L206) · [hc02 工作树源实现](https://github.com/NAMEWTA/huhu/blob/2d112a329daff1e5aa8e3528781c692524845aa9/plugins/homecli/src/engine/project-worktrees.ts)
- 界面包括 `AssignSessionDialog.tsx`、`SessionBrowser.tsx`、`SessionMarker.tsx`、`WorkbenchAgentTree.tsx`、`WorkbenchSpaces.tsx`、`LiveWorkspaceTerminal.tsx`、`TargetWorkspaceCanvas.tsx`、`HomecliModule.tsx` 和 `workbench-tools.css`。全部会话与未归类使用独立视图，原终端仍挂载。采用 Modern Web Guidance 的原生筛选控件、结果播报和焦点处理，并核对 Electron 44.9.1 的 Chromium 运行环境。[v5 未归类及全部会话](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L204-L301) · [v5 状态样式](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L337-L359)
- 回归覆盖 `workbench-sessions.test.ts`、`target-workspaces.test.ts`、`workbench-motion.test.tsx`、两份 HC 夹具以及 `tests/e2e/agents/homecli-machines.spec.ts`。桌面 spec 用独立 HC 协议客户端向夹具发出外部启动请求，随后通过实际工作台操作，保留真实主机 CLI 的联验入口。

### 已运行的验证

定向单测逐文件串行执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/<文件>`。8 个文件、83 项通过。

| 文件 | 通过 |
| --- | ---: |
| `workbench-sessions.test.ts` | 3 |
| `target-workspaces.test.ts` | 18 |
| `workbench-motion.test.tsx` | 17 |
| `project-worktrees.test.ts` | 2 |
| `workspace-canvas.test.tsx` | 6 |
| `terminal-bridge.test.ts` | 5 |
| `launch-reconcile.test.ts` | 19 |
| `tool-exposure.test.ts` | 13 |

`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` 最终通过。改动文件通过 `oxfmt`、定向 `oxlint -c oxlint.json` 与 `git diff --cached --check`。首轮修正了测试夹具的 Vault 身份与隐藏标题定位；最终类型复跑补齐了 `Space` 的类型导入。定向复跑保留了 JSDOM 对原生 `search` 元素的提示，筛选交互断言均通过。[验证、指导和资源记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task07/)

### 未运行的验证

`tests/e2e/agents/homecli-machines.spec.ts` 留待 Lead 运行以下用例。

- 「hc04 独立 HC 启动匹配同机检出，单独归入与保存目录均继续原终端」
- 「hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态」
- 「P04 同目录派生保存与最后退出」
- 「P04 外部终端交互、租约和代次重连」

未运行 Playwright E2E、真实主机 CLI 联验、视觉截图对照、全量单测、全仓类型检查与 lint、构建、打包、安装包检查及 `pnpm knip`。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：在 `0b1ea847` 上运行 `homecli-machines.spec.ts`：20 通过、2 失败。:897 hc02 属整合回归，t2bn 正在 `hc/int-fix` 处理；:1178「hc04 独立 HC 启动匹配同机检出…」在「归入 Space」对话框里找不到标签为「同机 Space」的控件。其余 hc04 用例通过。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-07/summary.txt)。修复与 hc07 合派 task08。
