# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report06.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — blocked

## 成果与运行指针

分支 `hc/views` 已提交 `5418239006499f5227e70994c1217ef60c97c14c`，`feat(homecli): 按原窗格恢复焦点与工具作用域`。工作区干净。

### 票据四项验收条件

| 条件 | 实现位置和验证 |
| --- | --- |
| 1. 跨检出分栏与原目标写入 | `HomecliModule.tsx` 与 `pane-tools.ts` 共用会话身份查找唯一布局窗格。输入区、侧栏和搜索选择进入同一定位逻辑。文件读取和 Git 差异按检出隔离。确认绑定原检出、修订、路径和说明。组件测试先挂起左栏目录读取，切到右栏后返回左栏响应，核对右栏视图及返回后的展开项，并核对切走再返回后确认请求的完整参数。真实 Git 单测核对两份同名文件、不同分支，以及拒绝跨检出重放修订。 |
| 2. 草稿、滚动、输入与重开 | `space-navigation.ts` 保存 Vault 和 Space 下的标签、分栏与会话身份，恢复时按有效布局重新定位。测试覆盖原会话移到另一窗格时的身份定位及无效选择。继续使用 `WorkspaceCanvas.tsx` 按窗格 ID 挂载的 xterm，键盘换栏和拖放继续走原布局写入口。桌面 spec 检查窄窗 Escape、输入草稿、交换前后同一 xterm 实例和重载后的焦点。终端滚动、标签排序及四向拖放的桌面组合留待 Lead 走查。 |
| 3. 历史、失效检出与会话操作 | `history/HistoryPanel.tsx`、`TargetHistory.tsx` 及本地和目标机历史能力按原检出读取。恢复保留历史记录中的原工作目录，重复请求继续绑定同一检出。历史跳转校验进程代次并定位当前真实分栏。目标机已收起终端读取经核实的原进程代次和目录。辅助栏重新打开时复核工作树，失效时显示原目录并提供工作树选择入口。审查读取所选工作树，投递继续使用原终端控制。定向测试覆盖历史来源隔离、关联工作树恢复和重试、目标机检出移动及终端身份。桌面 spec 补充原生 Pi 历史、跨栏审查和失效目录。 |
| 4. 工具选中项 | `WorkspaceFilesPanel.tsx`、`WorkbenchChanges.tsx` 和共享 `CommitGraph.tsx` 保存各窗格的树展开项、文件、提交、引用和差异端点。状态键包括 Vault、机器、Space 修订、窗格、会话、进程代次和检出。组件测试核对切回原窗格时的树展开、变更草稿和图谱历史版本。Vault 同步对比的跨模块恢复待补，见「阻碍与接续」。 |

按 Modern Web Guidance 核对了焦点恢复、辅助栏关闭和 DOM 状态保留，桌面 Electron 44.9.1 对应 Chromium 152.0.7977.167。沿用确认原型 v5 的定位规则和辅助栏布局、阶段三的终端实例管理及上一票复用的 Orca 图谱。 [原型焦点](../../../../dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js) · [原型辅助栏](../../../../dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js) · [基线终端画布](https://github.com/NAMEWTA/huhu/blob/2d112a329daff1e5aa8e3528781c692524845aa9/plugins/homecli/src/ui/WorkspaceCanvas.tsx) · [Orca 图谱固定提交](https://github.com/stablyai/orca/blob/dc9745faa8adc78519fe806936b8a83f2fe488c5/src/renderer/src/components/editor/git-graph/git-graph-tab.tsx)

### 改动文件

- `plugins/homecli/src/ui/` 中的 `pane-tools.ts`、`space-navigation.ts`、`HomecliModule.tsx`、`TargetWorkspaceCanvas.tsx`、`WorkspaceCanvas.tsx`、`WorkspaceWorktrees.tsx`、`WorkspaceFilesPanel.tsx`、`WorkbenchPalette.tsx`、`WorkbenchChanges.tsx`、`ReviewPanel.tsx`、`TargetHistory.tsx`、`history/HistoryPanel.tsx`。
- `plugins/homecli/src/engine/` 中的 `capabilities.ts`、`index.ts`、`sessions.ts`、`workbench-changes.ts`、`target-workspace-capabilities.ts`、`target-workspaces.ts`、`history/host-files.ts`、`history/history-capabilities.ts`，及 `plugins/homecli/src/shared/native-history.ts`。
- `packages/ui/src/components/CommitGraph.tsx`。下表中五个 Home CLI 单测文件、两份桌面 spec 和票据 `05-pane-context.md` 的进度行。

### 已运行的验证

逐文件加锁执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。

| 文件 | 结果 |
| --- | --- |
| `plugins/homecli/test/workbench-motion.test.tsx` | 18 通过 |
| `plugins/homecli/test/workbench-tools.test.ts` | 4 通过 |
| `plugins/homecli/test/target-workspaces.test.ts` | 17 通过 |
| `plugins/homecli/test/history-evidence-window.test.ts` | 9 通过 |
| `plugins/homecli/test/sessions.test.ts` | 62 通过，1 跳过 |
| `plugins/homecli/test/tool-exposure.test.ts` | `-t "Pi 历史绑定指定 Space"`，CLI 和 HTTP MCP 各 1 通过，11 个用例未匹配 |
| `packages/ui/test/commit-graph.test.ts` | 3 通过 |
| `plugins/versioning/test/workbench-motion.test.tsx` | 10 个既有用例通过，覆盖版本管理模块内部交互 |

`@huhu/plugin-homecli` 与 `@huhu/ui` 分别加锁执行 `pnpm --filter <包名> exec tsc --noEmit -p .`，均通过。29 个改动的 TS／TSX 文件通过 `oxfmt`、`oxlint -c oxlint.json`，提交前通过 `git diff --cached --check`。Home CLI 组件测试输出测试 DOM 对 `<search>` 的识别警告。

共享锁下的日志保存在 [task06 运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task06/)。

### 需 Lead 运行的桌面用例

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 从所选工作树恢复原生历史并按新进程定位原分栏 |
| `tests/e2e/agents/homecli-terminal-canvas.spec.ts` | hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点 |

相邻回归用例为画布 spec 的「#19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次」「mo10 HomeCLI 四个终端标签切回时保持原实例与会话」，以及工具 spec 的「#19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车」。

### 未运行的验证

桌面 E2E、原型与桌面截图对照、全量单测、全仓类型检查、全仓 lint、构建、打包及 `pnpm knip`。Vault 同步选中项尚无工作台跨模块回归用例。

## 阻碍与接续

第四条验收有一项需要扩展写入范围。工作台切到 Home CLI 时会卸载版本管理页面，`VersioningModule.tsx` 的当前子页和 `SyncPage.tsx` 的对比预览、分组、选中文件都存在组件状态，切回会重建。task06 允许变更 Home CLI 与共享文件树、图谱接口。接续需要授权修改版本管理的同步入口及定向测试，按 Vault 和同步配置保留预览与选中项，再补同一桌面会话里从同步对比切到 Home CLI 并返回的用例。 [工作台模块挂载](https://github.com/NAMEWTA/huhu/blob/2d112a329daff1e5aa8e3528781c692524845aa9/packages/workbench/src/shell/AppShell.tsx#L261) · [版本管理入口](https://github.com/NAMEWTA/huhu/blob/2d112a329daff1e5aa8e3528781c692524845aa9/plugins/versioning/src/ui/VersioningModule.tsx#L38) · [同步选中项](https://github.com/NAMEWTA/huhu/blob/2d112a329daff1e5aa8e3528781c692524845aa9/plugins/versioning/src/ui/sync/SyncPage.tsx#L158)

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：实现收下。Vault 同步选中项的跨模块恢复授权在 task07 完成。Lead 试把 hc/views 并入 hc/core（bb0d1cde，已含 hc04、hc07 与整合修复）时，7 个文件冲突，已中止；由你在 hc/views 一侧合并，task07 一并处理。
