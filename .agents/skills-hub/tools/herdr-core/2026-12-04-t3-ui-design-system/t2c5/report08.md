# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report08.md
- 执行结果 — done，启动时的七例均已处理，定向单测与 E2E 待复验

## 成果与运行指针

本轮从 `ef04777a` 开始，提交 `4eefe740`、`56c842ff`、`7eb8bf4c`。交回时 `t3/frame` 的 HEAD 为 `7eb8bf4c`，工作区干净。启动快照的全量日志已记录到第 199 例，范围内七个失败为第 1、2、4、6、29、37、44 例。2026-12-04 Change 的设计决定 D3 与 A02、A04、A05 用于判定。 [全量日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log) · [设计决定](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md) · [规格](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md)

| 编号及用例 | 根因、证据及处理 | 提交 |
| --- | --- | --- |
| 1 · `a11y.spec.ts` · axe：每个模块主页面没有 serious / critical 违规 | 产品对比度回归。各模块选中的工作台标签与部分分段控件使用 Claude 浅色 `#a3624d`／`#f5e7df`，axe 报 3.93∶1。基线 `23e6baf1` 生成器只校准 `bg` 和 `panel`，旧 TabStrip 以 `text`／`panel` 呈现选中。T3 使用 `accent-text`／`accent-soft` 后暴露了校准缺口。共享生成器把 `accent-soft` 一并纳入，测试门槛仍为 4.5∶1。 [失败快照](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/a11y-axe：每个模块主页面没有-serious-critical-违规/error-context.md) | `4eefe740` |
| 2 · `a11y.spec.ts` · axe：顶栏搜索与快速捕获对话框 | 同一产品问题。trace 停在第 54 行，顶栏搜索已打开，选中搜索项、工作台标签与活动分段同为 3.93∶1。基线选中搜索项在强调底色上用普通文字色，T3 切到共享强调文字色。用同一生成器修正，保留搜索与快速捕获两段 axe 检查。 [失败快照](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/a11y-axe：顶栏搜索与快速捕获对话框/error-context.md) | `4eefe740` |
| 4 · `a11y.spec.ts` · axe：知识库打开两篇笔记后（文档标签条 + 编辑器 + 详情面板） | 同一产品问题。失败节点为已选知识库标签、编辑模式和详情分区，三处均用该强调色对。共享主题修正覆盖三个节点，编辑器和详情面板测试继续执行原断言。 [失败快照](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/a11y-axe：知识库打开两篇笔记后（文档标签条-编辑器-详情面板）/error-context.md) | `4eefe740` |
| 6 · `agents/hc08-integrated.spec.ts` · hc08 A3 A6 A9 归入目录外的远端 Shell 后，文件等待明确检出且继续原进程 | 用例定位随票 05 变化。归入后原地址已在终端中出现，快照里的完整路径迁到 `WorkspaceDirectory`，分为目录前缀和末段。E2E 在归入、检索回到原终端后都验证可见工作目录行的完整路径。继续验证检出选择、文件内容和两台 Core 的进程标识。基线由 `TargetWorkspaceCanvas` 传入旧终端目录。 [失败快照](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/agents-hc08-integrated-hc0-3464e-外的远端-Shell-后，文件等待明确检出且继续原进程/error-context.md) | `56c842ff` |
| 29 · `agents/homecli-machines.spec.ts` · hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space | 用例操作随 D3 变化。trace 第 795–797 行缩到 560px 后向已移出的桌面侧栏发送 Shift+F10。现在打开「会话导航」，在框内定位 box 的原 Space 行并触发键盘菜单。抽屉条目触发后续对话框时退出抽屉，取消把焦点返给「会话导航」。桌面右键归焦、窄屏菜单边界、目标机与原本机终端身份断言保留。 [失败快照](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/agents-homecli-machines-hc-987f7-端菜单的键盘、右键、标题与取消焦点都指向原-Space/error-context.md) | `7eb8bf4c` |
| 37 · `agents/homecli-machines.spec.ts` · hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态 | 用例入口随 D3 变化。trace 的宽窗首次「全部会话」已通过，缩至 640px 并附着 box/t3 后，第 1345 行才在旧侧栏入口超时。重新打开「全部会话」时通过会话导航抽屉，等待抽屉关闭再继续检查筛选、分组、离线和原会话。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/agents-homecli-machines-hc-93ed9-18-全部会话组合筛选、分组计数、原终端定位与离线状态/trace.zip) | `7eb8bf4c` |
| 44 · `agents/homecli-terminal-canvas.spec.ts` · hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点 | 用例入口随 D3 变化。trace 已通过缩窗、换栏、交换和重载前的面板身份检查，650px 重载后第 182 行寻找已折叠的功能图标栏。保留自动恢复分支，需重新进入时通过「工作台导航」的 homecli 项，再检查原活动分栏与会话 ID。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/agents-homecli-terminal-ca-aa2a7-收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点/trace.zip) | `7eb8bf4c` |

### 已运行的验证

经 Lead 确认，按现有 `pnpm gen:themes` 生成 CSS。用生成结果独立计算 8 组 `accent-text`／`accent-soft` 的 WCAG 对比度，同时核对文字在 `bg` 与 `panel` 上仍均 ≥4.5∶1。复用主题生成器的色相混合规则，`syntax-keyword` 随既有派生关系更新。

| 主题 | 浅色 | 深色 |
| --- | ---: | ---: |
| Claude | 3.9393 → 4.7615 | 4.6597 |
| Apple | 4.5740 | 4.1748 → 4.7234 |
| Notion | 5.3237 | 4.6972 |
| Vercel | 12.3351 | 13.4248 |

改动文件的 oxfmt、oxlint 与 `git diff --check` 通过。对比度与抽屉语义按 Modern Web Guidance 核对。

## 未运行的验证

发布前 `flock -n /home/wta/projects/huhu/temp/dev/verify.lock true` 未获得锁，Lead 的全量 E2E 仍在使用既有产物。待锁释放后，定向运行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/theme.test.ts` 并补记结果。E2E、构建、打包和全仓检查本轮未运行。

## 阻碍与接续

上表七个用例是需由 Lead 使用新产物复跑的清单。正在运行的候选仍用修正前产物。启动快照之后出现的其他失败留给后续派发。

## Lead 验收

- 2026-12-05 Lead 收到；七例与 theme 单测待全量结束后用新产物复跑。manifest 记 `done`，接 task09。
