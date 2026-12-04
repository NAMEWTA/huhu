# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task13.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task13.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report13.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — done

## 成果与运行指针

`hc/views` 提交 `fae9769a2f7bfa958a59e8cf3b8badcd5184af73`（`fix(homecli): 对齐文件树选中态和变更图谱面板`），父提交为第四轮整合头 `ef20331cf943271633b67b5e852c37a6f37e5ef1`。工作区干净。已逐张核对 `stage3-files`、`stage3-files-dark`、`stage3-changes`、`stage3-graph` 的 v5 和 Linux Electron 并排图。 [第四轮评审](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r4/b1.md) · [并排图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/)

1. **文件树选中和焦点。** `packages/ui/src/components/FileTree.tsx` 将共享面板文件树的键盘焦点改为 2 px 环形轮廓，强制色模式使用系统高亮。移除选中且聚焦时的底边阴影，并取消 Pierre 根据内部活动行额外绘制的轮廓。`file-tree-presentation.ts` 的选中态用 1 px 左侧强调线和主题色，两套状态可同时辨认。 [v5 选中态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.css#L28-L41) · [v5 焦点态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L51-L58)
2. **文件预览。** `plugins/homecli/src/ui/WorkspaceFilesPanel.tsx` 和 `workbench-tools.css` 对齐仅显示字形与路径的预览标题，移除独立目录刷新和预览返回按钮。文件树或预览内按 Escape 收起预览并保留选中项，继续按 Escape 可关闭文件栏。重新打开文件栏会读目录，读取失败仍可逐目录重试。`packages/ui/src/components/DirectoryFileTree.tsx` 删除随刷新按钮退役的属性和批量刷新路径。 [v5 文件面板](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L92-L98)
3. **变更栏。** `plugins/homecli/src/ui/HomecliModule.tsx` 将可见栏标题改为「变更」，栏内区块标题和辅助区的上下文名称仍为「工作区变更」，与文件栏的可见标题和上下文命名方式一致。 [v5 辅助栏标题](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L194-L200)
4. **图谱。** `packages/ui/src/styles/components/review.css` 将差异卡片头部的基线说明与「统一／并排」固定在同一行的两列。长基线在左列换行，右列控件靠右。原型的 `flat` 初值为 `false`，并排图上的 v5 单根文件视觉也来自目录树。`plugins/homecli/test/workbench-motion.test.tsx` 以 `src/source.md` 验证图谱默认目录展开、文件选中和头部模式切换。 [v5 默认目录树](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L3-L27) · [v5 差异模式](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.css#L44-L51)

`tests/e2e/agents/hc09-shared-file-tree.spec.ts` 改走 Escape 返回并检查键盘焦点环、左侧线宽及焦点保留。Modern Web Guidance 用于核对键盘焦点和长内容布局，桌面目标为 Electron 44.9.1、Chromium 152.0.7977.167。

### 已运行的验证

| 定向命令（每次一个文件，使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 和 `volta run --node 24.22.1`） | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` | 35 通过 |
| `pnpm exec vitest run packages/ui/test/file-tree.test.tsx` | 7 通过 |
| `pnpm --filter @huhu/ui exec tsc --noEmit -p .` | 通过 |
| `pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` | 通过 |

改动文件的 oxfmt、TS／TSX 的 oxlint 和 Git 差异检查通过。Vitest 报告 workspace 配置弃用提示及 Home CLI 组件测试中 jsdom 对 `<search>` 的识别提示。 [运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task13/)

### 需 Lead 重跑与重拍

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换 |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 笔记沿用文件字形，改名后保留打开文件和目录位置 |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 SFTP 逐目录读取，保留权限提示、空目录和原文件表图标 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格 |
| `tests/e2e/agents/hc10-change-graph.spec.ts` | hc10 工作区图谱沿父提交审阅真实改名和二进制，返回后提交原选路径 |
| `tests/e2e/visual-stage3.spec.ts` | 重拍 `stage3-files`、`stage3-files-dark`、`stage3-changes`、`stage3-graph` |

文件面板截图夹具通过 Enter 选择文件，会显示键盘焦点环。核对纯选中样式时可用指针选中，或把焦点移到文件行以外后比对，左侧强调线应继续保留。 [重拍取景代码](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views/tests/e2e/visual-stage3.spec.ts:281)

### 未运行的验证

未运行桌面 E2E、截图、全量单测、全仓类型检查、全仓 lint、构建、打包或 `pnpm knip`。

## 阻碍与接续

无。

## Lead 验收

2026-12-04 Lead：合入 `dca27f43`：hc09、hc10、workbench-tools 在 homecli 六个 spec 的 47 项中全过；shell :2600「Agent 文件面板…」因 Escape 两段式失败，转 task14。done。
