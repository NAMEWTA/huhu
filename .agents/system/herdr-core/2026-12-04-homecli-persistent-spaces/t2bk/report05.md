# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report05.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/02-project-worktrees.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/03-checkout-launch.md
- 执行结果 — done

## 成果与运行指针

分支 hc/core，提交 2c2db0a5187252c66c033cb0cf65afb9926c859d（fix(homecli): 修正启动表单退出和工作树入口）。工作区干净。Lead 的 7b0d186e 基线为 17 通过、3 失败，失败日志与 trace 在 /home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-04/。

1. **搜索模型时一次 Esc 关闭表单。** Lead 的 trace 顺序是模型搜索框填入 GPT-6.2、检查候选和提示词控件、按 Esc。Blink 在非空搜索框上把 Esc 用于清空搜索并标记为已处理，原生模态没有收到关闭请求。原型 v5 的关闭行为将焦点交回触发入口。LaunchMenu.tsx 的搜索框把 Esc 交给现有 requestDialogClose，保留原生 cancel、提交期间的关闭保护和焦点恢复。输入法组合期间沿用既有保护。定向测试覆盖一次 Esc 关闭、焦点回到「新建目标标签」和零启动。桌面用例增加 Esc 之前的搜索框焦点断言。[Blink 搜索框实现](https://chromium.googlesource.com/chromium/src/%2B/f50f372d7a7ba63d24b0b5aef7a4aec791e19c19/third_party/blink/renderer/core/html/forms/search_input_type.cc#89) · [v5 的模态关闭与焦点](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L1110)
2. **空检出只有一个启动主入口。** 默认布局含一个空的占位标签。原渲染条件以标签存在作为工作树提示的依据，通用 Space 空态则依据标签里有没有分栏内容，两者在占位标签上同时命中。本机和目标机现在共用 WorkspaceWorktrees.tsx 的工作树启动界面，按当前是否显示终端渲染完整空态或紧凑提示，命名为「在此工作树启动」。HomecliModule.tsx 与 TargetWorkspaceCanvas.tsx 在工作树启动界面生效时省去通用 Space 空态。已有终端继续显示。定向测试分别从本机和远端侧栏选择空关联检出，检查唯一入口并打开表单核对目录。[v5 的工作树与 Space 空态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L158)
3. **删除前后的工作树清单按夹具实际路径核对。** 目标机界面和 RPC 使用 /srv/review，夹具的 runGit 直接返回临时仓库使用的磁盘路径。homecli-machines.spec.ts 现在在相同夹具检出中读取规范顶层路径，精确匹配 NUL 分隔的 worktree 字段。取消后检查该路径仍在，移除后检查该路径消失。原有界面路径和终端 cwd 继续按 /srv/review 检查。

### 改动文件

- plugins/homecli/src/ui/LaunchMenu.tsx
- plugins/homecli/src/ui/WorkspaceWorktrees.tsx
- plugins/homecli/src/ui/HomecliModule.tsx
- plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx
- plugins/homecli/test/workbench-motion.test.tsx
- tests/e2e/agents/homecli-machines.spec.ts

已执行 Modern Web Guidance 的 search/retrieve。继续使用阶段一模态和空态原语，本机 Electron 44.9.1 捆绑 Chromium 152.0.7977.167。

### 已运行验证

三个定向回归先失败后通过。修前搜索框的 Esc 没有走关闭请求，本机和远端的空关联检出都出现两个「启动第一个会话」入口。修后 workbench-motion.test.tsx 共 13 项通过。Home CLI 单包类型检查、改动文件的 oxfmt 和 oxlint、git diff --check 通过。日志和指南附件在 /home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task05/，验证进程已退出。

    flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx
    flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .

### 未运行验证与 Lead 重跑清单

桌面 E2E、真实窗口焦点与原型视觉对照待 Lead。构建、打包、全仓类型检查、全仓 lint、knip 和视觉截图未运行。

tests/e2e/agents/homecli-machines.spec.ts 的三项待重跑用例为：

- homecli Codex 启动菜单在 1280 和 1440 宽度保留完整顶栏和原生单选控件
- hc02 同机独立项目保留同名检出，添加关联目录定位原 Space
- hc02 文件标题工作树入口保留所在检出和文件，创建、取消及移除都沿用原 Space

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：分支验收通过。在 `2c2db0a5` 上运行 `homecli-machines.spec.ts` 20 项全部通过（hc01 A1/A7/A12、A14、A16，hc02 三项，hc03 A2/A7/A8，以及既有机器、历史、启动菜单用例），前后单元数均为 2。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-05/summary.txt)。启动表单同步的 acceptance 三项与 UX10 已在 `7b0d186e` 通过。业务结论写入 evidences/01、02、03。下一项 task06（hc04）。
