# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task12.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task12.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report12.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — done

## 成果与运行指针

在 `hc/views` 上先创建合并提交 `e78f4628a2c8857c6b8a02a69c51881c41ac47ef`，再提交面板改动 `237cb05faa927977dfc4a5643ce2c278f308c147`。已核对合并双亲依序为 `3003789f43a5c3aa4be047e233ad0ea441fcc8e2` 和 `e89fb70b8ce7d09fb9e0f860d8afd8b4b0aec00f`。工作区干净。

### 合并

- `plugins/homecli/src/ui/HomecliModule.tsx` 采用整合头的页头、页签和 liveTerminal、远端、本机主区结构。在新位置的本机启动器关闭回调接回 UX10 的延迟焦点归还。历史面板继续按 `toolKey` 跟随分栏。
- `plugins/homecli/test/workbench-motion.test.tsx` 将焦点用例的入口切到整合后的「新建会话」，并使用「全部会话」验证用户主动转移焦点的分支。`tests/e2e/agents/homecli-workbench-tools.spec.ts` 保留审查夹具与两栏精确文件断言，`tests/e2e/shell.spec.ts` 保留按原生 ID 重选记录并定位分栏的用例。

### 第三轮视觉

已逐张打开 `stage3-changes`、`stage3-graph`、`stage3-vault` 和 `stage3-vault-graph` 的 v5 与 Linux Electron 并排图。按 §5.2 保留「版本管理 → 同步」和知识库入口。 [评审并排图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/)

1. 工作区变更在「未提交变更」标题右端放置树／列表图标与「打开图谱」。v5 没有「提交…／刷新」，本次将两项实际操作收进已有分支行，提交继续经过文件与说明确认，刷新使用图标按钮。改动位于 `plugins/homecli/src/ui/WorkbenchChanges.tsx`、`workbench-tools.css`、`packages/ui/src/components/ChangeFileTree.tsx` 和 `packages/ui/src/styles/components/file-tree.css`。 [v5 分组头和图标切换](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L83-L102)
2. 工作区与 Vault 图谱共用 v5 的标题字号和行高。文件区采用同一树／列表按钮。统一／并排保留键盘切换，移入差异卡片头部的比较基线行右侧。标题、模式栏和代码行按同一套紧凑尺寸排版，卡片由实际差异行撑开。改动位于 `packages/ui/src/components/CommitGraph.tsx`、`ReviewDiff.tsx` 和 `packages/ui/src/styles/components/commit-graph.css`、`review.css`。 [v5 图谱页](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/commit-graph.js#L73-L96) · [v5 标题字号](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L383-L394) · [v5 差异卡片](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.css#L44-L57)
3. Vault 同步来源行的「打开图谱」靠右，预览区按原型限制阅读宽度，文件视图及差异沿用共享组件。改动位于 `plugins/versioning/src/ui/sync/SyncPage.tsx`、`sync-page.css`。 [v5 来源行](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L103-L110) · [v5 同步区样式](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.css#L65-L68)

相关测试位于 `packages/ui/test/file-tree.test.tsx`、两个插件的 `test/workbench-motion.test.tsx` 和 `tests/e2e/agents/hc09-shared-file-tree.spec.ts`。覆盖选中文件跨显示方式保留、图谱入口位于分组头、差异头部模式切换，以及 Vault 已选文件恢复。Modern Web Guidance 用于核对工具栏图标命名、卡片与窄栏布局。桌面目标为 Electron 44.9.1、Chromium 152.0.7977.167。

### 已运行的验证

每个文件分别使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。合并后先验证 [工作区画布](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task12/merge-workspace-canvas.log)、[工具暴露](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task12/merge-tool-exposure.log) 和 [Home CLI 类型](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task12/merge-homecli-tsc.log)。Home CLI 交互用例更新为整合入口后，在包含面板改动的最终版本复跑。

| 定向单测 | 结果 |
| --- | --- |
| `plugins/homecli/test/workbench-motion.test.tsx` | 34 通过 |
| `plugins/homecli/test/workspace-canvas.test.tsx` | 7 通过 |
| `plugins/homecli/test/tool-exposure.test.ts` | 13 通过 |
| `packages/ui/test/file-tree.test.tsx` | 7 通过 |
| `packages/ui/test/commit-graph.test.ts` | 4 通过 |
| `plugins/versioning/test/workbench-motion.test.tsx` | 12 通过 |

在共享锁下逐包运行 `volta run --node 24.22.1 pnpm --filter <包名> exec tsc --noEmit -p .`，`@huhu/ui`、`@huhu/plugin-homecli` 和 `@huhu/plugin-versioning` 全部通过。改动文件的 oxfmt、TS／TSX 的 oxlint 及 Git 差异检查通过。Vitest 仍输出 workspace 配置弃用提示，Home CLI 组件测试输出 jsdom 对 `<search>` 的识别提示。 [运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task12/)

### 需 Lead 重跑的桌面用例

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | #19 09 同一文件再次保存后，旧的提交确认会被拒绝 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 从所选工作树恢复原生历史并按新进程定位原分栏 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 Home CLI 与 Vault 同步对比来回切换，分别恢复差异文件和原终端 |
| `tests/e2e/agents/hc10-change-graph.spec.ts` | hc10 工作区图谱沿父提交审阅真实改名和二进制，返回后提交原选路径 |
| `tests/e2e/agents/hc10-change-graph.spec.ts` | hc10 Vault 同步保持待推拉方向，图谱读取独立仓库，显式同步才改变引用 |
| `tests/e2e/shell.spec.ts` | homecli 历史：Claude 与 Codex 在原目录创建独立分支，恢复原会话并定位分栏 |
| `tests/e2e/workflows/workbench-baseline.spec.ts` | UX10 按需启动器支持模型搜索、键盘返回和窄窗启动 |
| `tests/e2e/visual-stage3.spec.ts` | 重拍 `stage3-changes`、`stage3-graph`、`stage3-vault`、`stage3-vault-graph` |

### 未运行的验证

桌面 E2E、视觉截图、全量单测、全仓类型检查、全仓 lint、构建、打包和 `pnpm knip` 未运行。

## 阻碍与接续

无。

## Lead 验收

2026-12-04 Lead：Lead 将 hc/frame `f917e49e` 合入为 `7c9aaa19`（无冲突）。workbench-motion 34 通过、homecli tsc 通过；workbench-tools、hc09、hc10 共 11 项通过；shell/workbench-baseline/acceptance 子集 22 通过、1 跳过（含 hc05 审查树、shell 历史定位、UX10）。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/views-12/summary.txt) · [子集](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/views-12b/summary.txt)。截图在合入 t2bk task14 后统一重拍。清单 done。
