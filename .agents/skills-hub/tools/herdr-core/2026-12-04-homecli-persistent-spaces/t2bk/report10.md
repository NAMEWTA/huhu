# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report10.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

在 `hc/core` 的 `d7905506` 上提交 `cf501e238beea4bd224b439ac460fc88201b6afc`（`fix(homecli): 对齐机器会话视图并保留离线终端画面`）。工作树干净。已读第二轮 pi 评审，并逐张查看任务涉及的六张并排图。[b1](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r2/b1.md) · [b2](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r2/b2.md) · [b3](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r2/b3.md) · [并排图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs)

| 画面 | 实现位置和行为 | 原型依据 |
| --- | --- | --- |
| `stage3-machines` | `HcMachinesDialog.tsx` 与 `workbench-tools.css` 使用「已连接／未连接／连接失败／连接中」和对应实点、空心点、带横线红点、虚线圈。展开行用主题底色高亮。连接与重试在行尾，需登录或确认指纹时在详情中直达授权终端。其他能力收进「维护操作」，保留工作区、Shell、系统信息、检测更新和登记管理。行尾检测与详情入口共享同一状态。 | [机器行和连接动作](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L282-L310) · [行高亮和状态点](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L949-L986) |
| `stage3-unclassified` | `SessionBrowser.tsx` 按机器／外部发现、标题、说明分层。目录分组和原终端地址保留。复用的 `AgentRow` 对完整会话行显示对应程序图标及进入箭头，箭头和整行共用一次附着入口。 | [层级、会话行](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L89-L94) · [按目录分组](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L204-L224) |
| `stage3-offline` | `TargetWorkspaceCanvas.tsx`、`WorkspaceCanvas.tsx` 与 `LiveWorkspaceTerminal.tsx` 保留原渲染实例。`TerminalView.tsx` 停止旧 WebSocket、撤销输入和控制回执，使最后一屏不可交互，并显示窗格离线提示。保留工作区现有「重新连接」入口。旧流的迟到输出、控制帧和关闭回调均被丢弃，避免覆盖新连接。 | [窗格输出和离线操作](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L111-L131) |
| `stage3-reconnected` | 远端窗格与临时附着把状态形状和文字放在标题左侧区域。显示实际 HC 会话状态，例如 idle 显示「待命」。现有身份核对通过后才解除暂停，新 WebSocket 须获得新控制帧才接收输入。首帧替换旧画面，地址被复用时移除原终端视图。已停放预览还核对已知进程代次。 | [窗格头和状态标记](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L111-L116) · [原进程与地址复用状态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L699-L708) |
| `stage3-sessions`、`stage3-sessions-dark` | `SessionBrowser.tsx`、`WorkbenchAgentTree.tsx`、`AgentIcon.tsx` 提升标题层级，进入页面时聚焦标题，搜索框获得焦点才显示描边。按 HC 返回的 provider 选择图标，复用既有筛选、分组与父子行逻辑。 | [标题和会话工具栏](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L282-L304) · [标题、层级和排版](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L367-L405) |

工作台框架、侧栏结构和工具面板由同批负责方整合。保留 hc07 后端核对与分流，沿用既有布局缓存、终端保活和控制租约。Modern Web Guidance 用于核对焦点、表单和可访问的冻结状态。本地捆绑 Electron 44.9.1、Chromium 152.0.7977.167。[运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task10)

改动文件如下。

- `plugins/homecli/src/ui/` 下的 `AgentIcon.tsx`、`HcMachinesDialog.tsx`、`HcUpdateControl.tsx`、`LiveWorkspaceTerminal.tsx`、`SessionBrowser.tsx`、`TargetWorkspaceCanvas.tsx`、`WorkbenchAgentTree.tsx`、`WorkspaceCanvas.tsx`、`homecli.css`、`workbench-tools.css`。
- `packages/ui/src/components/TerminalView.tsx`、`packages/ui/src/styles/base.css`。
- `packages/ui/test/terminal-view.test.tsx`、`plugins/homecli/test/workbench-motion.test.tsx`、`plugins/homecli/test/workspace-canvas.test.tsx`、`tests/e2e/agents/homecli-machines.spec.ts`。

### 已运行

定向单测逐文件串行，命令为 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。64 项通过。

| 文件 | 结果 |
| --- | --- |
| `packages/ui/test/terminal-view.test.tsx` | 3 通过，核对渲染保留、旧流关闭及屏蔽、新控制帧前后的输入 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 29 通过，核对机器四态和详情、外部发现、程序图标、标题聚焦和临时终端冻结 |
| `plugins/homecli/test/workspace-canvas.test.tsx` | 7 通过，核对远端窗格保留终端、状态位置和原身份失效 |
| `plugins/homecli/test/terminal-bridge.test.ts` | 6 通过 |
| `plugins/homecli/test/target-workspaces.test.ts` | 19 通过，含断线禁写、同代核对、新租约和地址复用 |

HomeCLI 和共享 UI 类型检查通过。分别使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter ./plugins/homecli exec tsc --noEmit -p .`、`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter ./packages/ui exec tsc --noEmit -p .`。改动文件 `oxfmt`、改动 TypeScript 文件 `oxlint -c oxlint.json` 和 `git diff --check` 通过。Vitest 输出既有的 workspace 配置弃用提示，JSDOM 输出既有的 `<search>` 标签提示。

### Lead 重拍与 E2E

重拍 `stage3-machines`、`stage3-unclassified`、`stage3-offline`、`stage3-reconnected`、`stage3-sessions`、`stage3-sessions-dark`。离线与重连使用同一原终端，对照最后一屏和身份核实后的状态。第二轮夹具的部分 HC 会话仅有状态字段，缺少程序信息；会话图标和重连待命状态用带实际 `status.app`、`status.state` 或 `argv` 的夹具核对。

Spec 为 `tests/e2e/agents/homecli-machines.spec.ts`。

- `homecli 停用 SSH 后添加 HC machine 并在断线后重挂原终端`
- `homecli 区分机器协议重连和可见的官方登录终端`
- `hc01 A14 窄窗的机器行展开完整 SSH 目标与原因，键盘重试一次并刷新当行`
- `hc07 A14 机器管理保持当前行，展示失败原因并重试到已连接`
- `hc07 A17 Space 菜单与机器管理共享指定机器的检测结果`
- `P04 同目录派生保存与最后退出`
- `P04 外部终端交互、租约和代次重连`
- `hc04 独立 HC 启动匹配同机检出，单独归入与保存目录均继续原终端`
- `hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态`
- `hc07 A5 A7 断线保留布局并撤销旧输入，同代重连、改名和地址复用逐一核对`

### 未运行

E2E、桌面和 Web 截图、构建、打包、全仓类型检查和 lint、全量套件、`pnpm knip`。回执的并排图观察来自 Lead 已有采集。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：在 `cf501e23` 上运行 homecli-machines 与 terminal-canvas：29 通过、3 失败，均为 Space 菜单项被禁用并带 title「目标机未连接」，本机 Space 也是如此（hc01 A1 的「删除 Space 配置…」、hc01 A16 同名远端、hc06 A16 的「收起全部视图…」）。属于第一或第二批视觉对齐引入的回归。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-10/summary.txt)。转 task11。
