# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task14.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task14.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report14.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — done

## 成果与运行指针

`hc/views` 通过 `git merge --ff-only hc/frame` 快进到 `dca27f436c5fa7c1fd6f62f7020023ace7c00928`，随后提交 `ad22d464195e9ba11df3f45986866ae3229ca12f`（`fix(homecli): 补全图谱页头并校准文件面板 Escape 用例`）。已核对父提交，工作区干净。

1. **文件面板 Escape。** 第五轮日志在第一次 Escape 后仍找到文件栏，旧用例等它隐藏后超时。v5 把文件预览放在树下，Escape 行为源码覆盖提示等局部内容，规格也未指定文件预览的 Escape 次数。采用 task13 的两段式返回，以便浏览同一目录时可以单独退出预览。`tests/e2e/shell.spec.ts` 在两个 Space 分别核对第一次 Escape 后预览消失、文件栏可见、原文件选中并保持焦点，再核对第二次 Escape 后文件栏隐藏且焦点回到「文件」页签。原用例的授权仓库 worktree 流程继续执行。 [Lead E2E 日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-07b/e2e.log) · [v5 文件预览](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L92-L98) · [v5 Escape](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L1073-L1091)
2. **图谱页头。** 已打开第五轮 `stage3-graph` 并排图。图谱顶部按 v5 显示「机器 / Home CLI / 工作区变更」，右端显示该机连接状态。标题下显示 Space 名称、实际检出路径和 Git 返回的分支，分离 HEAD 时显示对应状态。`plugins/homecli/src/ui/HomecliModule.tsx` 取本机 Core 或目标机器状态，`WorkbenchChanges.tsx` 把当前 Space 与机器信息传给 `packages/ui/src/components/CommitGraph.tsx`，布局在 `packages/ui/src/styles/components/commit-graph.css`。Vault 图谱继续使用自身来源标签。`plugins/homecli/test/workbench-motion.test.tsx` 验证右侧检出、Space、分支和连接状态随查询更新。 [第五轮图谱并排图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/stage3-graph.pair.jpg) · [v5 图谱页头](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/commit-graph.js#L87-L91) · [v5 页头构造](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L89-L91)

Modern Web Guidance 用于核对上下文路径、连接反馈及头部布局。桌面目标为 Electron 44.9.1、Chromium 152.0.7977.167。

### 已运行的验证

| 定向命令（使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 和 `volta run --node 24.22.1`，逐项串行） | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` | 37 通过，含两段式 Escape 的组件回归 |
| `pnpm exec vitest run packages/ui/test/commit-graph.test.ts` | 4 通过 |
| `pnpm --filter @huhu/ui exec tsc --noEmit -p .` | 通过 |
| `pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` | 通过 |

改动文件的 oxfmt、TS／TSX 的 oxlint 和 Git 差异检查通过。Vitest 输出 workspace 配置弃用提示，Home CLI 组件测试输出 jsdom 对 `<search>` 的识别提示。 [运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task14/)

### 需 Lead 重跑与重拍

| Spec | 用例 |
| --- | --- |
| `tests/e2e/shell.spec.ts` | Agent 文件面板按两个 Space 开文件，并从授权仓库建立和打开 worktree |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格 |
| `tests/e2e/agents/hc10-change-graph.spec.ts` | hc10 工作区图谱沿父提交审阅真实改名和二进制，返回后提交原选路径 |
| `tests/e2e/agents/hc10-change-graph.spec.ts` | hc10 Vault 同步保持待推拉方向，图谱读取独立仓库，显式同步才改变引用 |
| `tests/e2e/visual-stage3.spec.ts` | 重拍 `stage3-graph` |

### 未运行的验证

未运行桌面 E2E、截图、全量单测、全仓类型检查、全仓 lint、构建、打包或 `pnpm knip`。

## 阻碍与接续

无。

## Lead 验收

2026-12-04 Lead：合入 `b7dc6f84`：shell「Agent 文件面板…」两段式 Escape 用例与 hc10 两项均通过；第六轮 stage3-graph 为 P1。done。
