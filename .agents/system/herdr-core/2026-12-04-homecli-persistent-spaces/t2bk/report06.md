# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report06.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

`hc/core` 已合入 `hc/integration`。合并提交为 `2d112a329daff1e5aa8e3528781c692524845aa9`（`merge: 并入 hc06 终端控制与 hc09/hc10 共享视图`）。第一亲本为 `2c2db0a5187252c66c033cb0cf65afb9926c859d`，第二亲本为 `18806c0c543603cc7b50a6a2ca0a6444234d8e6f`。已核对 `hc/controls` 的 `9e17d2bc` 与 `hc/views` 的 `5e1338d9` 均为祖先，工作区干净。合并相对第一亲本涉及 82 个文件，完整清单按新增和修改列出。[合并文件清单](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task06/merge-files.tsv) · [双亲记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task06/merge-commit.txt)

### 五处冲突

| 文件 | 合并结果 |
| --- | --- |
| `plugins/homecli/src/ui/HomecliModule.tsx` | 保留 Space 侧栏菜单、所选工作树标题、任务与自动化入口和启动回执。单窗格 × 仍直接收起，终止与批量关闭使用共享确认。全 Space 收起按来源预览，携带修订、布局版本和确认令牌提交 `terminate: false`，按版本更新目标缓存。当前 Space 与在途布局写入继续由工作台统一管理。删除配置使用独立对话框。 |
| `plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx` | 保留具备检出范围的启动表单、回执核对和「在此工作树启动」。接入关闭结果，远端布局写入与工作台共享在途回执，中断提示进入工作台底栏。 |
| `plugins/homecli/src/ui/WorkspaceFilesPanel.tsx` | 接入共享 `DirectoryFileTree`；子目录按需读取，本机提供分页，远端提示截断。浏览状态按 Vault、机器、Space 和检出记忆，列表与预览均携带所选检出的范围。标题分支图标切换外层共用的 `WorkspaceWorktrees`，返回文件时恢复滚动和焦点。 |
| `plugins/homecli/test/target-workspaces.test.ts` | 保留普通目录读取与启动、同名远端仓库图谱隔离检查。既有远端 Space 测试先获取新版全收起确认令牌，再核对空布局、空终止结果和进程保留。 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 合并原启动与选定检出回归、已接回终端中断的唯一底栏提示。增加本机与远端 A16 定向用例，核对目标机器与目录、取消归还原行焦点以及确认的写入范围。 |

### 接线与来源

- `plugins/homecli/src/ui/SpaceActionsMenu.tsx` 的「收起全部视图…」将实际触发元素传给 `requestCloseAllViews`。本机 Space 也带机器 ID，布局接口按已登记 Space 的来源区分。复用现有菜单和 `WorkspaceCloseDialog`。Modern Web Guidance 的 search 与 retrieve 记录已保存，并核对 Electron 44.9.1 捆绑的 Chromium 152.0.7977.167。[原型 v5 的 Space 菜单](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/space-menu.js#L27) · [原型 v5 的全部收起确认](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L477-L488)
- 继承 hc09 的共享树和 hc10 的变更树、差异及图谱入口。工作树工具沿用 hc02 的统一实现。[hc09 共享目录树](https://github.com/NAMEWTA/huhu/blob/ea8d83aee95a7cae1f53b021808d0514fdcc3d08/packages/ui/src/components/DirectoryFileTree.tsx) · [原型 v5 的工作树和 Space 空态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L158) · [Orca 图谱布局](https://github.com/stablyai/orca/blob/dc9745faa8adc78519fe806936b8a83f2fe488c5/src/renderer/src/components/editor/git-graph/git-graph-tab.tsx)
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts` 的 A16 从目标行菜单的 `menuitem` 打开确认，断言取消焦点、提交目标 Space 与 `terminate: false`、当前窗格和会话保留。`tests/e2e/agents/homecli-machines.spec.ts` 更新各文件节点和变更树选择器，并核对 hc01 的 A16 确认入口。合并涉及的 `tests/e2e/shell.spec.ts` 同步文件工作树用例的分支图标和「打开工作树」入口，并验证新检出留在原 Space。

### 已运行的验证

各单测文件分别加锁串行运行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。最终共 10 个文件、93 项通过。

| 文件 | 通过 |
| --- | ---: |
| `plugins/homecli/test/target-workspaces.test.ts` | 17 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 16 |
| `plugins/homecli/test/workspace-lifecycle.test.ts` | 7 |
| `plugins/homecli/test/terminal-bridge.test.ts` | 5 |
| `plugins/homecli/test/project-worktrees.test.ts` | 2 |
| `plugins/homecli/test/launch-reconcile.test.ts` | 19 |
| `packages/ui/test/file-tree.test.tsx` | 5 |
| `plugins/homecli/test/workspace-canvas.test.tsx` | 6 |
| `plugins/homecli/test/tool-exposure.test.ts` | 13 |
| `packages/ui/test/commit-graph.test.ts` | 3 |

`@huhu/plugin-homecli` 和 `@huhu/ui` 分别通过同一把锁下的 `volta run --node 24.22.1 pnpm --filter <包名> exec tsc --noEmit -p .`。手动处理的九个文件通过 `oxfmt` 格式检查或格式化及 `oxlint -c oxlint.json`，暂存差异通过 `git diff --cached --check`。首轮远端测试因旧调用缺少确认令牌失败，更新调用后 17 项均通过。共享树的 UI 依赖使用本检出已有的 Pierre 缓存，通过忽略的依赖目录链接提供。运行日志同时保留首轮失败和复跑结果。[验证与指导附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task06/) · [A16 定向单测](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task06/workbench-motion-a16.log)

### 未运行的验证

以下 E2E 留待 Lead 在合并提交上运行。

- `tests/e2e/agents/homecli-machines.spec.ts` —「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」「#19 09 工作台在同路径双机查看文件，从 Agents 与搜索定位原终端」「hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space」「hc02 同机独立项目保留同名检出，添加关联目录定位原 Space」「hc02 文件标题工作树入口保留所在检出和文件，创建、取消及移除都沿用原 Space」「hc02 本机关联工作树添加后只保存主 Space，分离 HEAD 可直接打开文件」「hc03 A2 主树 Shell 与关联检出 Agent 在原 Space 分别落位」「hc03 A7 超时与布局冲突核对原终端，切回 Space 和重新落位不重复启动」「hc03 A8 本机模板回到发起 Space，取消受保护环境保持 HC 清单」。
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts` —「#19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次」「#19 08 批量关闭只弹一次，安全焦点和取消返回后可收起视图」「mo10 HomeCLI 四个终端标签切回时保持原实例与会话」「A6 收起接回原 Shell，中断前台后单独确认终止」「A6 批量终止显示原 Shell 的逐项退出结果」「A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置」。
- `tests/e2e/agents/hc09-shared-file-tree.spec.ts` —「A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换」「A10 笔记沿用文件字形，改名后保留打开文件和目录位置」「A10 SFTP 逐目录读取，保留权限提示、空目录和原文件表图标」。
- `tests/e2e/agents/hc10-change-graph.spec.ts` —「hc10 工作区图谱沿父提交审阅真实改名和二进制，返回后提交原选路径」「hc10 Vault 同步保持待推拉方向，图谱读取独立仓库，显式同步才改变引用」「hc10 Vault 文本冲突显示共同基线与两侧，预览不自动确认」。
- `tests/e2e/agents/homecli-workbench-tools.spec.ts` —「#19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车」「#19 09 同一文件再次保存后，旧的提交确认会被拒绝」。
- `tests/e2e/shell.spec.ts` —「ACC-AG-04 homecli：在 Space 里启动 shell，经 xterm 输入并看到输出；关闭视图后进程仍在，可重新打开」「ACC-AG-08：有运行中的会话，退出 HUHU 再打开同一 Vault，会话仍在运行并可重新连接」「Agent 文件面板按两个 Space 开文件，并从授权仓库建立和打开 worktree」「homecli 递归分栏在两个 Space 隔离，终端身份、比例和收起的会话在重开后保留」「homecli 跨标签移动分栏与重排标签保留实际终端」「homecli 关窗等分栏保存回执，再打开看到已提交布局」「homecli 的启动响应丢失后，用原请求找回原终端及目标分栏」「homecli：shell 里 exit 之后，会话标记为已结束（带退出码），不再提供终端；其他会话不受影响」「homecli 变更审查（ACC-AG-10）：显示工作树差异，在行上加意见，发送后会话终端收到文本并标记已发送；非 Git 目录给出说明」。
- `tests/e2e/workflows/web-terminal-widgets.spec.ts` —「G7.2 同包 Web Agent 观察、接管并刷新原 shell 会话」，复核接管和旧写者失效。

未运行全量单测、全仓类型检查、全仓 lint、构建、打包、安装包检查、`pnpm knip` 或视觉截图。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：合并提交 `2d112a32` 双亲核对无误（2c2db0a5 + 18806c0c）。整合 E2E 在 controls 检出 detach 到该提交运行，结果追加到 evidences/08。hc/views 已快进到同一提交。下一项 task07（hc04）。
