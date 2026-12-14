# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task11.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report11.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

分支 `hc/frame` 提交 `f917e49ead263729bd70cbd54ef937d91891dd0a`，基线为第三轮视觉的整合头 `e89fb70b`。工作区干净。已打开并核对本票相关的 13 张并排图，包括工作台明暗、文件预览明暗、空态、机器检测、启动、收起全部、已收起、终止、离线、重连和共用分栏页签的变更状态。[九个改动文件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task11/files.txt) · [第三轮并排图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/)

| 项目 | 实现与 v5 依据 |
| --- | --- |
| 1 · 空 Space | 共享空态默认占用整列宽度，内部左对齐后就贴到了主内容区左边。Home CLI 把内容组宽度收束到内容，整组在工作区水平、垂直居中，图标、标题、说明和次级按钮仍左对齐。夹具在项目 Git 根之外创建普通目录「发布清单」，核对实际选中的 Space，并检查空态组和主区的中心坐标。[空态样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/homecli.css:254) · [夹具断言](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:347) · [原型空态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L179-L188) · [原型居中](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L636-L659) |
| 2 · 机器检测背景 | 先打开主工作树与关联工作树的双终端，等终端输出和右侧文件树出现，再打开机器管理并展开本机行，确认「检测与更新」可用。[夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:521) · [旧并排图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/stage3-hc-check.pair.jpg) · [原型双窗格与文件栏](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L164-L197) |
| 3 · 工作区终端页签 | 本机与目标机共用标签规则。按布局顺序取首个有会话的分栏，只有多分栏时才加「· N 栏」。窗格焦点切换不改名。本机原有活动分栏状态继续显示。新增渲染断言核对 `左终端 · 2 栏` 在右栏获得焦点后仍成立，截图夹具核对 `开发环境 · 2 栏`。[共用标签规则](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/pane-tools.ts:9) · [渲染测试](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/test/workbench-motion.test.tsx:233) · [原型标签](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L164-L178) |
| 4 · 文件面板及预览 | 栏头显示「文件」，内区仍显示「工作区文件」和所选根路径。互补区域及关闭按钮沿用「工作区文件」的可访问名称。「工作台／深色工作台／已收起／终止进程」只展开目录树。按第三轮对照图，「收起全部视图」和「机器检测」也只展开目录树。「文件／深色文件」仍选中 `src/workspace.ts` 并等预览内容出现。[面板入口](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:2121) · [夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:267) · [原型文件栏](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L190-L199) · [原型内区和预览](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L90-L101) |
| 5 · 离线夹具 | 用 `disconnected` 模拟断开，清除超时原因。核对「未连接」、暂停且禁用输入的原终端及缓存输出。重连继续核对同一窗格及会话。离线提示条和重连按钮样式归 t2bk。[夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:481) · [原型断开状态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/model.js#L24-L30) |
| 6 · 弹窗 | 启动弹窗使用文字款「取消」。启动、终止和收起全部弹窗的紧凑变体使用 18 px 加粗标题和收紧间距。收起全部时，机器与目录以小字保留，便于辨认同名 Space 或从侧栏操作非当前 Space。[启动表单](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/LaunchMenu.tsx:140) · [弹窗样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/homecli.css:76) · [原型弹窗样式](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L730-L767) · [原型启动表单](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L89-L140) |

### 已运行验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` 通过，31 个用例。[单测日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task11/unit.txt)
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` 通过。[类型检查](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task11/types.txt)
- 改动文件的 oxfmt、oxlint 和 `git diff --check` 通过。用 Modern Web Guidance 核对内容组居中、页签语义和紧凑弹窗布局。目标为 Electron 44.9.1 / Chromium 152.0.7977.167。[验证附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task11/)

### Lead 复跑与重拍

| E2E spec | 用例 |
| --- | --- |
| `tests/e2e/visual-stage3.spec.ts` | 优先重拍 `stage3-empty`、`stage3-hc-check`、`stage3-workbench`、`stage3-workbench-dark`、`stage3-files`、`stage3-files-dark`、`stage3-parked`、`stage3-terminate`、`stage3-close-all`、`stage3-launch`、`stage3-offline`、`stage3-reconnected`。同时复核共用分栏页签的 `stage3-changes`。 |
| `tests/e2e/agents/homecli-terminal-canvas.spec.ts` | hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点<br>A6 收起接回原 Shell，中断前台后单独确认终止<br>A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置 |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换 |
| `tests/e2e/agents/homecli-machines.spec.ts` | homecli Codex 启动菜单在 1280 和 1440 宽度保留完整顶栏和原生单选控件 |

### 未运行的验证

E2E、截图及新一轮视觉对照由 Lead 执行。未运行构建、打包、全量单测、全仓类型检查、全仓 lint 或 `pnpm knip`。笔记与 Vault 的入口沿用规格 §5.2。

## 阻碍与接续

无。空态坐标、弹窗密度和修改后的截图取景等待 Lead 在 Linux Electron 复验。

## Lead 验收

2026-12-04 Lead：在 `f917e49e` 上运行 terminal-canvas、hc09、homecli-machines 与 workbench-baseline 的相关子集 36 项，全部通过。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/frame-11/summary.txt)。截图在三方合并后统一重拍。清单 done。
