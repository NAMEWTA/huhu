# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report09.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

`hc/core` 提交 `48863e6d53ca436ec97e3008a57b4099ae431ab2`（`fix(homecli): 对齐原型的局部组件与终端搜索`），工作树干净。逐项对照 pi 的评审和已有并排图。基线 `8c826de5` 与采集提交 `bb0d1cde` 的文件树一致。采集清单记录 `remote-menu`、`machines` 缺实机 PNG，这两项按 v5 固定源码对齐，等待 Lead 补拍。[b1 评审](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r1/b1.md) · [b2 评审](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r1/b2.md) · [并排图和清单](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs)

| 画面 | 修改位置与对照依据 | 定向证据 |
| --- | --- | --- |
| `stage3-launch` | `LaunchMenu.tsx` 按 Codex、Claude Code、Pi、Antigravity CLI、Shell、HC 模板排列，本机保留模板入口。模板读取、就绪判断和启动沿用 hc03，空列表显示真实空态。远端已有可用模板的入口继续可用。[launchForm](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L89-L132) · [程序顺序](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/model.js#L4) | `workbench-motion` 验证原生单选顺序、Shell 默认、模板空态及真实模板名提交。 |
| `stage3-space-menu`、`stage3-remote-menu` | `SpaceActionsMenu.tsx`、`workbench-tools.css` 收紧行距，聚焦项用内描边，长路径完整保留在 DOM 和提示中，菜单仅纵向滚动。本机和远端按所属机显示「机器管理 · HC 版本」，图标与状态在同一段。[菜单结构](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/space-menu.js#L14-L48) · [菜单尺寸和焦点](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L1047-L1076) | `workbench-motion` 核对完整路径提示、本机版本、无绑定远端入口保护及菜单取消后回焦。 |
| `stage3-hc-check`、`stage3-machines` | `HcMachinesDialog.tsx`、`HcUpdateControl.tsx`、`workbench-tools.css` 将窗口调整到 560px 上限，展开行显示描边，将检测图标移到行尾，保留详情中的连接目标、状态、原因和维护操作。更新结果继续在两处共享。[行及更新按钮](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L213-L226) · [机器列表](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L282-L310) · [机器行尺寸与密度](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L949-L986) | `workbench-motion` 验证收起时仍可从本机行尾调用既有检测能力。A17 E2E 定位改用行尾按钮。 |
| `stage3-terminate` | `WorkspaceCloseDialog.tsx`、`homecli.css` 使用紧凑原生对话框。「取消」初始聚焦，「终止列出的进程」用危险色描边。受保护预览提供「返回」和「仅收起视图」。[stopForm](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L195-L208) · [危险按钮](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L51-L73) | `workbench-motion` 验证两个操作、安全焦点及受保护路径。`dialog-motion` 验证共享对话框的焦点与离场。 |
| `stage3-close-all` | `WorkspaceCloseDialog.tsx` 的「仅收起视图」使用主题主按钮，保留影响计数和本机／远端目标信息。[收起确认](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L477-L485) | `workbench-motion` 核对主按钮和仅向原 Space 发出收起请求。 |
| `stage3-parked` | `ParkedWorkspaceNotice.tsx`、`homecli.css` 让收起提示在画布可用区域居中、内容左对齐，使用图标文字「打开原终端」。本机和远端复用同款提示。[收起提示和入口](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L179-L187) · [空态布局](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L636-L659) | `workbench-motion` 核对图标、回接动作和离线禁用。`workspace-canvas` 的窗格保活用例通过。 |
| 终端回滚搜索 | `TerminalView.tsx` 和共享样式将紧凑图标与搜索表单放到输出上方的独立空间。SSH 的收起搜索图标仍在标题栏位置，复用共享图标。保留名称「查找终端回滚」及搜索快捷键、Esc 和终端回焦。[窗格操作与输出的位置](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L111-L116) · [窗格操作图标尺寸](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L537-L555) | `terminal-view` 核对 HomeCLI 和 SSH 的按钮在输出之前、可访问名称、搜索框聚焦、Esc 返回及连接保留。`terminal-content` 的回滚匹配用例通过。 |

复用主题的焦点、危险色和主按钮颜色。本批保留 Home CLI 页头、工作台总体布局以及窗格头分支和路径行，窗格上下文与右侧辅助栏的整体验收随 hc05。Modern Web Guidance 已核对菜单键盘焦点、长文本、模态框安全焦点和图标名称。实测本地捆绑 Electron 44.9.1、Chromium 152.0.7977.167。[v5 主题变量](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/theme.css#L15-L34) · [运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task09)

改动文件如下。

- `plugins/homecli/src/ui/` 下的 `LaunchMenu.tsx`、`SpaceActionsMenu.tsx`、`HcMachinesDialog.tsx`、`HcUpdateControl.tsx`、`WorkspaceCloseDialog.tsx`、`ParkedWorkspaceNotice.tsx`、`HomecliModule.tsx`、`TargetWorkspaceCanvas.tsx`、`WorkbenchSpaces.tsx`、`homecli.css` 和 `workbench-tools.css`。
- `packages/ui/src/components/TerminalView.tsx`、`packages/ui/src/styles/base.css`、`plugins/ssh/src/ui/workbench.css`。
- `plugins/homecli/test/workbench-motion.test.tsx`、`packages/ui/test/terminal-view.test.tsx`、`tests/e2e/agents/homecli-machines.spec.ts`。

### 已运行

定向单测逐文件串行，命令为 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`，共 54 项通过。

| 文件 | 结果 |
| --- | --- |
| `plugins/homecli/test/workbench-motion.test.tsx` | 25 通过 |
| `plugins/homecli/test/workspace-canvas.test.tsx` | 6 通过 |
| `packages/ui/test/dialog-motion.test.tsx` | 16 通过 |
| `packages/ui/test/terminal-view.test.tsx` | 2 通过 |
| `packages/ui/test/terminal-content.test.ts` | 5 通过 |

HomeCLI 与共享 UI 的包内类型检查通过，分别使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter ./plugins/homecli exec tsc --noEmit -p .` 和 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter ./packages/ui exec tsc --noEmit -p .`。 改动文件 `oxfmt`、改动 TypeScript 文件 `oxlint -c oxlint.json`、`git diff --check` 通过。Vitest 仍提示 workspace 配置弃用，已有会话筛选测试在 JSDOM 提示不识别 `<search>`。

### 需 Lead 重拍和重跑

- 重拍 `stage3-launch`、`stage3-space-menu`、`stage3-remote-menu`、`stage3-hc-check`、`stage3-machines`、`stage3-terminate`、`stage3-close-all`、`stage3-parked`。回滚搜索另外对照 `stage3-workbench`、`stage3-workbench-dark`、`stage3-files`、`stage3-files-dark`，以及菜单截图中的右侧终端。
- `tests/e2e/agents/homecli-machines.spec.ts` 的「homecli Codex 启动菜单在 1280 和 1440 宽度保留完整顶栏和原生单选控件」「hc03 A8 本机模板回到发起 Space，取消受保护环境保持 HC 清单」「hc01 A14 窄窗的机器行展开完整 SSH 目标与原因，键盘重试一次并刷新当行」「hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space」「hc07 A17 Space 菜单与机器管理共享指定机器的检测结果」。
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts` 的「A6 收起接回原 Shell，中断前台后单独确认终止」「A6 批量终止显示原 Shell 的逐项退出结果」「A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置」。
- `tests/e2e/workflows/ssh-workspaces.spec.ts` 的「A06 live SSH scrollback search and terminal links use the same shell」，以及 `tests/e2e/ssh/prototype-workbench.spec.ts` 的「P05 抽屉高度、菜单回焦与独立文件页签」。这两处原有按名称定位的搜索按钮选择器可以继续使用。

### 未运行

本轮未运行 E2E、真实 Electron 和 Web 截图、构建、打包、全量套件、全仓类型检查或 lint、`pnpm knip`。回执中的截图描述来自 Lead 已有采集。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：收下 `48863e6d`。Lead 把 hc/views `a344f3d2` 并入 hc/core，得到 d7905506；`workbench-motion.test.tsx` 两侧新增用例并存，该文件 27 项通过，homecli 单包 tsc 通过。在 a344f3d2 上的第二轮视觉评审为 PASS 0 / P1 10 / P0 13（[reviews-r2](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r2/)），其中启动、菜单、机器管理、终止、收起、已收起几项在本提交前采集，待下一轮重拍复核。下一项 task10。
