# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task12.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task12.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report12.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

基于第四轮整合头 `ef20331c` 实施，已提交至 `hc/frame` 的 `c896e3b06f811e469886f23adeb489605db1f7c5`，工作区干净。逐张打开本票 10 张并排图，并核对共用框架或夹具的另外 7 个状态。 [第四轮评审](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r4/) · [并排图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/)

| 状态 | 改动与依据 |
| --- | --- |
| `stage3-machines` | 登记隔离端点的三台示例机器后，复用工作台夹具进入「Huhu 开发」的 Shell／Codex 双分栏与右侧文件树，再打开机器管理、展开 staging 的失败详情。机器管理的隔离端点为两个窗格提供 `fixture-ready` 输出。 [夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:457) · [原型机器管理入口](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L1128-L1131) |
| `stage3-launch` | 先确认「文件」被选中、右栏打开且目录已展开，再打开新建会话并确认 Shell 选中。 [夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:385) · [原型启动表单](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L89-L124) · [原型右栏](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L190-L199) |
| `stage3-workbench`／`stage3-workbench-dark` | 夹具程序通过 HC 的 OSC 7501 上报 `blocked`，断言「接口调整」窗格显示「需要处理」。展开 `src/ui` 后将焦点移回该终端并断言焦点位置，文件树仍可通过键盘操作。 [状态上报](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:126) · [取景](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:353) · [原型状态标记](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L338-L356) · [HC 状态协议源码](https://github.com/herdrdev/herdr-core/blob/ce81486e3d4032405060bb823687376fadaa087b/crates/ghostty-vt/src/tests.rs#L155-L167) |
| `stage3-reconnected` | 点击重新连接前，将原远端终端的 HC 清单记录设为 `done`。重连后断言同一窗格、会话和终端地址，以及「待命」和已打开的终端。 [夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:537) · [原型连接状态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/model.js#L334-L338) |
| `stage3-offline`／`stage3-space-menu` | 本机与目标机的终端标签条复用带圆角和可见边框的选中样式，保留标签语义、键盘焦点轮廓和强制颜色下的边框。两个夹具均断言圆角和下划线阴影已移除。 [终端标签样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/homecli.css:42) · [原型终端标签样式](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L445-L463) |
| `stage3-empty` | 14 px 外观设置下空态标题为 19 px、粗体 UI 字体，启动按钮最小高度 30 px。夹具断言对应计算样式和居中位置。 [空态样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/homecli.css:306) · [原型空态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L636-L659) · [原型按钮](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L31-L43) |
| `stage3-parked` 等 Space 页头 | 「Huhu 开发」等标题使用主题无衬线 UI 字体、700 字重和原型字距。 [Space 标题样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/workbench-tools.css:375) · [原型标题](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L387-L395) |
| `stage3-close-all` | 当前 Space 名称唯一时，确认文案只有 Space 名称、标签数和可重开的活跃会话数。非当前目标或存在同名 Space 时，确认仍显示实际目标的机器和目录，满足 A16。 [显示条件](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:1423) · [对话框](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/WorkspaceCloseDialog.tsx:65) · [单测](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/test/workbench-motion.test.tsx:644) · [原型确认文案](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L476-L486) |

改动文件共 6 个，分别为 `HomecliModule.tsx`、`WorkspaceCloseDialog.tsx`、`homecli.css`、`workbench-tools.css`、`workbench-motion.test.tsx` 和 `visual-stage3.spec.ts`。 [完整路径](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task12/files.txt)

### 已运行的验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`，37 项通过。首轮两个新增用例因测试定位范围未包含 portal 菜单失败，修正定位和异步刷新后整文件通过。 [最终单测日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task12/workbench-motion.log) · [首轮日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task12/workbench-motion-first.log)
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` 退出码 0。6 个改动文件的 oxfmt、4 个改动 TS／TSX 文件的 oxlint 及 Git 差异空白检查通过。 [验证附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task12/)
- 已用 Modern Web Guidance 核对标签选中态、焦点环与可缩放文字。目标 Electron 44.9.1，Chromium 152.0.7977.167。

### Lead 待运行用例与重拍状态

| Spec | 用例名 |
| --- | --- |
| `tests/e2e/visual-stage3.spec.ts` | 本票重拍 `stage3-machines`、`stage3-launch`、`stage3-workbench`、`stage3-workbench-dark`、`stage3-reconnected`、`stage3-offline`、`stage3-space-menu`、`stage3-empty`、`stage3-parked`、`stage3-close-all`。共用框架或夹具亦复跑 `stage3-hc-check`、`stage3-files`、`stage3-files-dark`、`stage3-terminate`、`stage3-changes`、`stage3-graph`、`stage3-remote-menu`。 |
| `tests/e2e/agents/homecli-machines.spec.ts` | homecli Codex 启动菜单在 1280 和 1440 宽度保留完整顶栏和原生单选控件<br>hc07 A5 A7 断线保留布局并撤销旧输入，同代重连、改名和地址复用逐一核对<br>hc07 A14 机器管理保持当前行，展示失败原因并重试到已连接 |
| `tests/e2e/agents/homecli-terminal-canvas.spec.ts` | hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点<br>A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置 |
| `tests/e2e/agents/hc08-integrated.spec.ts` | hc08 A16 取消远端同名 Space 操作保留本机双分栏草稿与两台 HC 进程 |

### 未运行的验证

E2E、实机重拍和新一轮并排验收由 Lead 执行。构建、打包、全量单测、全仓类型检查与 lint、`pnpm knip` 未执行。

## 阻碍与接续

无实施阻碍。Linux Electron 取景与样式等待 Lead 复验。

## Lead 验收

2026-12-04 Lead：与 hc/core `533aeeaf`、hc/views 合并为 `dca27f43`：homecli 六个 spec 47 全过；子集 21 过 1 败（shell :2600 归 t2bm task14）；截图 23 全过，第五轮评审 PASS 2 / P1 16 / P0 5。[运行](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-07/summary.txt) · [截图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/vis-05/summary.txt)。done，接续 task13。
