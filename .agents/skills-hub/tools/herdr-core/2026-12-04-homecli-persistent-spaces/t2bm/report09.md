# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report09.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — blocked

## 成果与运行指针

### 提交

| 步骤 | 提交 | 结果 |
| --- | --- | --- |
| 同步基线 | `cc6f41b74f62b3f77e660d8f56335ad49bade5b5` | 将 `hc/core` 的 `d7905506c3f0a7530ae6bcf16cedbb97b2d2bd5e` 合入当时的 `ccb20fd0`，双亲提交，自动合并通过。 |
| hc05 | `6de7ba874b0605ce111d46673cac7dac17918d63` | 会话审查使用共享树的可访问文件行，验收同时核对两栏审查请求、响应和实际差异。历史定位用例记录原进程代次和归属分栏。引擎修复等待范围授权。 |
| 工具面板 | `e32c1caf9398e703fde578e9b7350018f8ee1ecd` | 主区图谱、工作区变更、文件预览、Vault 差异卡片及配套测试。 |

### hc05 诊断

- **审查文件。** Lead 在 `ccb20fd0` 的轨迹停在 `review-file` 与文本组合定位。该选择依赖 Pierre 虚拟行附加的测试标记。采用 hc09 已验证的 `treeitem` 与键盘入口，并移除审查树专用标记。用例依次核对主检出和关联检出的真实审查调用，断言两边都返回 `src/same.md`，再选中文件并核对各自差异。组件测试用各自的 Git 响应，验证分栏选择、目录文件的可访问名和差异内容。Lead 原轨迹缺少该超时点的页面快照，旧定位未命中的具体桌面条件仍待复验。
- **历史定位。** Lead 的失败快照中已经有 Pi 标签和终端，错误发生在切回 Shell 后点「前往会话」。引擎 `history.locate` 校验原进程、返回布局位置与 `generation`。界面重读会话和布局后比较原地址与代次。桌面 `homecli.sessions.list` 调用 `records.map(publicSession)`，漏掉现有 `sessionView(c, session)` 补入的 `generation`，所以进入「原会话的分栏已变化」分支。授权范围外的最小修复和相关回归见接续节。 [Lead 日志与失败快照](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-08/) · [引擎会话投影与列表调用](https://github.com/NAMEWTA/huhu/blob/e32c1caf9398e703fde578e9b7350018f8ee1ecd/plugins/homecli/src/engine/index.ts#L311) · [界面校验](https://github.com/NAMEWTA/huhu/blob/e32c1caf9398e703fde578e9b7350018f8ee1ecd/plugins/homecli/src/ui/HomecliModule.tsx#L431)

### v5 对照与改动

| 状态 | 实现 |
| --- | --- |
| `stage3-graph`、`stage3-vault-graph` | `packages/ui` 的 `CommitGraph` 和样式将遮罩弹窗替换为带返回按钮、范围栏、提交表和详情的页面。默认选择真实 HEAD 和第一条文件差异。Home CLI 保持侧栏，原终端画布及辅助工具保持挂载，返回恢复原分栏及选择。Vault 图谱占同步页主区，返回恢复方向和路径。细节采用提交短 ID、日期时间和可见的父提交入口。 [v5 图谱](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/commit-graph.js#L73) · [Orca 图谱原实现](https://github.com/stablyai/orca/blob/dc9745faa8adc78519fe806936b8a83f2fe488c5/src/renderer/src/components/editor/git-graph/git-graph-tab.tsx) |
| `stage3-changes` | `WorkbenchChanges` 和共享 `ChangeFileTree` 显示检出路径、分支及「未提交变更」，从分组打开图谱。将已核验的 Git hunk 转成共享 `ReviewDiff` 的统一与并排行，保留 Git 的原始行号和增删内容，预览不输出补丁头。v5 面板没有常驻提交表单，提交说明移至现有确认框，保留按分栏保存草稿和通过原修订核对提交。 [v5 工作区变更](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L87) |
| `stage3-files`、`stage3-files-dark` | 共享面板文件树使用填充底色，键盘焦点由底线表达。`WorkspaceFilesPanel` 把文件图标、路径、返回和文件内容放进独立卡片。 [v5 文件预览及样式](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L93) · [选中态和卡片边界](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.css#L39) |
| `stage3-vault` | `sync/SyncPage.tsx` 与工作区和图谱共用差异卡片，按顺序展示来源与「统一／并排」，采用 Huhu 主题的绿增红删及符号。同步配置和读写动作沿用「版本管理 → 同步」。 [v5 差异和同步视图](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L65) |

按 Modern Web Guidance 核对了非模态主区、返回焦点、面板内容宽度和颜色以外的差异标记。桌面版本为 Electron 44.9.1、Chromium 152.0.7977.167。

变更文件按两项工作汇总。基线合入文件由合并提交记录。

- 共享组件与样式 — `packages/ui/src/components/{ChangeFileTree,CommitGraph,FileTree,ReviewDiff}.tsx`、`packages/ui/src/styles/components/{commit-graph,review}.css`。
- Home CLI — `plugins/homecli/src/ui/{HomecliModule,ReviewPanel,WorkbenchChanges,WorkbenchPalette,WorkspaceFilesPanel}.tsx`、`plugins/homecli/src/ui/workbench-tools.css`。
- Vault 同步 — `plugins/versioning/src/ui/sync/SyncPage.tsx`、`plugins/versioning/src/ui/sync/sync-page.css`。
- 定向单测 — `packages/ui/test/commit-graph.test.ts`、`plugins/homecli/test/workbench-motion.test.tsx`。
- 桌面用例 — `tests/e2e/agents/{hc09-shared-file-tree,hc10-change-graph,homecli-workbench-tools}.spec.ts`、`tests/e2e/workflows/task-journey.spec.ts`。

### 已运行的验证

逐文件在共享锁下执行 `volta run --node 24.22.1 pnpm exec vitest run <文件>`。

| 文件 | 结果 |
| --- | --- |
| `plugins/homecli/test/workbench-motion.test.tsx` | 27 通过。覆盖两栏审查、按检出读取差异、确认草稿隔离、图谱默认展开及返回保留终端。 |
| `packages/ui/test/commit-graph.test.ts` | 4 通过。覆盖实际 Git 图谱和不同 hunk 的增删、原始行号及仅文件末尾换行的变化。 |
| `packages/ui/test/file-tree.test.tsx` | 6 通过。覆盖树和列表切换、键盘与虚拟行，以及目录读取。 |

`@huhu/ui`、`@huhu/plugin-homecli`、`@huhu/plugin-versioning` 在同一共享锁下分别执行 `pnpm --filter <包> exec tsc --noEmit -p .`，均返回 0。改动文件的 oxfmt、oxlint 和 Git 差异检查通过。`workbench-motion` 的 jsdom 继续输出 `<search>` 识别警告。 [本次运行日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task09/)

### 需 Lead 运行的桌面验证

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | #19 09 同一文件再次保存后，旧的提交确认会被拒绝 |
| 同上 | hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格 |
| 同上 | hc05 从所选工作树恢复原生历史并按新进程定位原分栏 |
| 同上 | hc05 Home CLI 与 Vault 同步对比来回切换，分别恢复差异文件和原终端 |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换 |
| `tests/e2e/agents/hc10-change-graph.spec.ts` | hc10 工作区图谱沿父提交审阅真实改名和二进制，返回后提交原选路径 |
| 同上 | hc10 Vault 同步保持待推拉方向，图谱读取独立仓库，显式同步才改变引用 |
| `tests/e2e/agents/homecli-machines.spec.ts` | homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响 |
| `tests/e2e/shell.spec.ts` | homecli 变更审查（ACC-AG-10）；homecli 历史中 Claude 与 Codex 分支、恢复及定位分栏 |
| `tests/e2e/workflows/task-journey.spec.ts` | W8.2/W8.3 候选安装包：跨 Space 分栏、原生会话重连、消费 ACK 重交与历史恢复 |

重拍 `stage3-files`、`stage3-files-dark`、`stage3-changes`、`stage3-graph`、`stage3-vault`、`stage3-vault-graph`。截图候选需等图谱详情中的差异卡片与同步页首个真实差异可见，沿用 `hc/frame` 已写入的等待条件。 [第二轮并排图与评审](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/)

### 未运行的验证

本 worker 未运行桌面 E2E、Linux 截图、原型视觉复验、全量单测、全仓类型检查、全仓 lint、构建、打包或 `pnpm knip`。

## 阻碍与接续

- **历史定位产品修复。** task09 的业务写入范围限于共享 UI、指定 Home CLI UI 和 Vault 同步 UI。授权扩展至 `plugins/homecli/src/engine/index.ts` 后，把桌面列表分支改为 `records.map((session) => sessionView(c, session))`，由定向引擎用例断言真实列表代次与 `history.locate` 回执一致。随后用桌面用例验证从 Shell 标签回到同一 Pi 分栏。
- **分支整合。** `git merge-tree` 预检 `hc/frame` 的 `d2e9c01b` 看见 `HomecliModule.tsx`、`WorkbenchPalette.tsx`、`workbench-motion.test.tsx`、`homecli-workbench-tools.spec.ts` 有重叠。合入时保留 frame 工具页签和可访问面板名，以及本分支的主区图谱、历史请求核对和审查树定位。frame 验收中的跨检出 E2E 先停在移除的侧栏会话行；本分支改用真实分栏焦点。 [frame Lead 日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/frame-01/e2e.log)
- **独占 E2E 文件。** 请对应写者或 Lead 同步两处定位。`homecli-machines.spec.ts` 双机提交用例先打开「提交…」，再经确认框填写「提交说明」。`visual-stage3.spec.ts` 的 `changes` 工具夹具查询树名改为「未提交变更」。机器用例和截图夹具由原写者维护。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：收到 `cc6f41b7`（合入 hc/core d7905506）、`6de7ba87`（hc05）、`e32c1caf`（工具面板视觉）。授权把历史定位的引擎修复扩展到 `plugins/homecli/src/engine/index.ts`，并同步 `homecli-machines.spec.ts` 双机提交用例，转 task10。E2E 待 task10 后由 Lead 一并在 hc/views 上运行。

2026-12-04 Lead：已由 task10–12 接续并通过。done。
