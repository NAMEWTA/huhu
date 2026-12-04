# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/02-project-worktrees.md
- 执行结果 — done

## 成果与运行指针

在 `hc/core` 分两次提交，工作区干净。

- `46750615cdc63f7289e8c448370f587b67dd6a09` · `test(homecli): 同步机器管理和 Space 菜单用例`
- `c74a7ebcf5514827c0f82f6e9a7aec9988bfcdda` · `feat(homecli): 把关联工作树收进原 Space`

### 第一步 · hc01 遗留

Lead 在 `ca940b3f` 上记录两处定位超时。核对了 `error-context.md`、trace 调用记录和该提交的现行组件。归档的两个 `trace.zip` 保有测试调用记录，未包含 renderer DOM 快照。[Lead 原运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-01/e2e.log)

- 本机机器行的 `has` 子定位器包含外层「机器管理」对话框，Playwright 会从候选机器行开始相对定位，行内没有该对话框。改用行已有的 `data-machine-id="local"`，核对「本机」文字，再通过原生 summary 展开，保留实际 HC 版本和两次断线重附着断言。
- 右键 box 后的实际入口是「新建 Git 工作树…」菜单项。将旧 `button("新建 Worktree")` 同步为限定 Space 的 `menuitem`。保持提交副作用、脏目录、未推送提交、过期确认拒绝和最终移除的断言。
- `tests/e2e/workflows/acceptance.spec.ts` 的改名与删除从 Space 菜单进入。文件保留断言沿用原测试。
- `tests/e2e/visual-audit.spec.ts` 从「机器管理」进入，添加截图通过标题「＋」打开表单，离线截图核对本行状态。worktree 截图同步菜单项名称和角色。

### 第二步 · hc02

| 票据验收条件 | 实现位置及证据 |
| --- | --- |
| 同机独立 clone、同名分支、仓库外检出及跨机同路径 | `engine/project-worktrees.ts` 读取规范 Git 公共目录与 `git worktree list --porcelain -z`。登记关联检出时复用其主工作树 Space，另返回所选检出。没有主工作树的 Git 清单以首个可用检出作为入口。项目归属检查独立于分支名和 remote URL，远端沿用机器和 Core 签名。真实 Git 临时仓库和远端协议夹具覆盖。 |
| 创建、打开并选中空检出 | 本机 `workspace-worktrees.ts` 和远端 `target-workspaces.ts` 的 open/create 统一返回 `WorktreeLocation`，含原 Space ID、修订和检出。打开核对 Git 成员与目录。创建只新增 Git 工作树。侧栏选中空检出时显示路径和启动入口。本机启动预览、远端启动实参和 Spaces 清单均有定向断言。 |
| 工作树变化与移除 | 侧栏及工具使用同一清单，显示分离 HEAD 的短提交和不可用原因。移动后的原路径会被拒绝。移除继续使用既有影响预览及修订核对，取消只关闭预览。定向测试核对移动、过期确认、干净删除及主树和独立 clone 的文件保留。 |
| A13 · 文件标题的分支图标 | `HomecliModule.tsx` 和 `WorkbenchPalette.tsx` 将 `IconActionButton` 放到「文件」标题右侧、关闭按钮左侧。复用共享提示组件，悬停和 Tab 显示提示，Esc 先收提示。相关文件视图在工作树工具打开时保持挂载，返回时恢复滚动与图标焦点。文件及启动请求用已核对的检出位置。桌面用例覆盖主检出和关联检出，实际双分栏和截图留待整合验收。 |
| A16 · Space 菜单进入同一工具 | 已核对 Git 项目才显示新建工作树菜单项。菜单与文件标题进入同一 `WorkspaceWorktrees`，按原 Space、机器和检出操作。现有菜单中的移除影响用例及新增工具用例交 Lead 复跑。 |

前端沿用 Modern Web Guidance 的图标名称、悬停和焦点提示、Escape 处理。Electron 已核对为 44.9.1，Chromium 152.0.7977.167。继续使用 Huhu 原工作树能力、文件权限校验和工作台原语。

- [固定 v5 原型 · 项目和检出侧栏](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js)
- [固定 v5 原型 · 工作树表单与机器管理](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js)
- [固定 v5 原型 · Space 菜单](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/space-menu.js)
- [Orca · 工作树按执行宿主分组](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/renderer/src/components/sidebar/workspace-card/activity/worktree-agent-rows-projection.ts#L29-L52)
- [Huhu 原本机 worktree 能力](https://github.com/NAMEWTA/huhu/blob/ca940b3f5b46280a327b3dc733479a91035534cc/plugins/homecli/src/engine/workspace-worktrees.ts)

### 定向验证

每次一个文件，使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。共 96 项通过、1 项跳过。原始日志和资源检查存放在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task02/`。

| 文件 | 结果 | 日志 |
| --- | ---: | --- |
| `plugins/homecli/test/project-worktrees.test.ts` | 1 通过 | `project-worktrees.log` |
| `plugins/homecli/test/target-workspaces.test.ts` | 12 通过 | `target-workspaces.log` |
| `plugins/homecli/test/tool-exposure.test.ts` | 13 通过 | `tool-exposure.log` |
| `plugins/homecli/test/workbench-motion.test.tsx` | 9 通过 | `workbench-motion.log` |
| `plugins/homecli/test/sessions.test.ts` | 61 通过，1 跳过 | `sessions.log` |

同一验证锁下 `volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` 通过，见 `typecheck.log`。改动文件的 oxfmt、oxlint 和 git diff 检查通过。

### Lead 运行的桌面用例

- `tests/e2e/agents/homecli-machines.spec.ts` · 「homecli 停用 SSH 后添加 HC machine 并在断线后重挂原终端」与「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」。
- `tests/e2e/agents/homecli-machines.spec.ts` · 用 `-g '^hc02 '` 选中新用例。「hc02 同机独立项目保留同名检出，添加关联目录定位原 Space」「hc02 文件标题工作树入口保留所在检出和文件，创建、取消及移除都沿用原 Space」「hc02 本机关联工作树添加后只保存主 Space，分离 HEAD 可直接打开文件」。
- `tests/e2e/workflows/acceptance.spec.ts` · 「homecli：Space 可以编辑（改名）与删除（只删配置，不动目录文件）」。
- `tests/e2e/visual-audit.spec.ts` · `h19-machine-add`、`h19-machine-offline`、`h19-worktree`。

### 未运行的验证

桌面 E2E 重跑、实际双机 HC 对照、原型视觉截图、全量套件、构建打包、安装包检查、全仓类型检查、全仓 lint、knip。以上按工单交 Lead。

### 改动文件

- `tests/e2e/agents/homecli-machines.spec.ts`
- `tests/e2e/visual-audit.spec.ts`
- `tests/e2e/workflows/acceptance.spec.ts`
- `.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/02-project-worktrees.md`
- `plugins/homecli/src/engine/capabilities.ts`
- `plugins/homecli/src/engine/index.ts`
- `plugins/homecli/src/engine/project-worktrees.ts`
- `plugins/homecli/src/engine/sessions.ts`
- `plugins/homecli/src/engine/spaces.ts`
- `plugins/homecli/src/engine/target-workspace-capabilities.ts`
- `plugins/homecli/src/engine/target-workspaces.ts`
- `plugins/homecli/src/engine/workspace-files.ts`
- `plugins/homecli/src/engine/workspace-worktrees.ts`
- `plugins/homecli/src/ui/HomecliModule.tsx`
- `plugins/homecli/src/ui/LaunchMenu.tsx`
- `plugins/homecli/src/ui/ProtectedLaunchDialog.tsx`
- `plugins/homecli/src/ui/SpaceActionsMenu.tsx`
- `plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx`
- `plugins/homecli/src/ui/WorkbenchPalette.tsx`
- `plugins/homecli/src/ui/WorkbenchSpaces.tsx`
- `plugins/homecli/src/ui/WorkspaceFilesPanel.tsx`
- `plugins/homecli/src/ui/WorkspaceWorktrees.tsx`
- `plugins/homecli/src/ui/workbench-tools.css`
- `plugins/homecli/test/project-worktrees.test.ts`
- `plugins/homecli/test/target-workspaces.test.ts`
- `plugins/homecli/test/tool-exposure.test.ts`

## 阻碍与接续

实施无阻碍。Lead 整合时按以下已知交叉点处理。

- hc09 合并点在 `WorkspaceFilesPanel.tsx:13` 的属性、`:18` 的文件读取作用域、`:38` 的检出路径展示，以及原目录末尾的工作树按钮。原文件树列表、浏览和预览实现保留。远端工具组件从该文件尾移入统一的 `WorkspaceWorktrees.tsx`。`HomecliModule.tsx:1980` 接入文件面板标题图标和保留滚动的容器。
- `TargetWorkspaceCanvas.tsx` 的接线集中在分栏目录通知及启动输入。会话终止、关闭确认和租约处理沿用原路径。`sessions.ts` 的改动限于有显式检出时的启动目录核对，阶段二的逐会话点查和 `terminal-bridge.ts` 未调整。
- hc03 可复用规范 Git 公共目录和工作树清单进行外部会话精确归属。hc05 承接跨分栏的历史、变更等工具状态整体验证。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：实现收下，E2E 已排队（验证锁当前由 hc/views 运行占用），结果追加到本节。为不阻塞链路，先派发 task03（hc03）；若 E2E 失败，修复并入后续任务。

2026-12-04 Lead（E2E 结果）：在 `c74a7ebc`（于空闲的 controls 检出临时 detach 运行，已切回 hc/controls）上构建后运行 `homecli-machines.spec.ts`：13 通过、4 失败。hc01 遗留的 :66 与 :150 已通过。失败：:226「homecli 同名远端历史分别预览和固定…」在 :234 保存远端普通目录时报 `INVALID_INPUT: Git 未返回可核对的检出与公共目录`（hc02 回归：普通目录必须照常保存）；:818、:882、:969 三个 hc02 用例在选中关联检出后 `.homecli-space-heading` 仍显示 Space 根（如期望 `box · /srv/box-review`，实得 `Appbox · /srv/app`）。acceptance「Space 可以编辑」通过；visual-audit 的 h19 截图在无截图开关时跳过，留整合视觉验收。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-02/summary.txt) · [acceptance](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-02b/summary.txt)。单元数前后均为 2。修复在 hc03 完成后作为 task04 派发。
