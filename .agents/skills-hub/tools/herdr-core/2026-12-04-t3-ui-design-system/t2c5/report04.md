# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report04.md
- 执行结果 — done

## 成果与运行指针

`t3/frame` 从 `4ffda3d6` 推进到 `c7182eee`，工作区干净。Lead 的 `frame-all1` 基线为 T3 10 过、4 败，回归 24 过、3 跳过。四个失败均有对应修正，homecli 图标尺寸已对齐。 [T3 日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all1-t3.log) · [回归日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all1-reg.log)

| 事项 | 根因、依据及修正 | 提交 |
| --- | --- | --- |
| T3 共享控件容器断点、焦点与粗指针命中 | 产品集成缺陷。实际应用在 `(1089, 46)` 的五个触摸、指针和 click 事件均由「搜索与命令」接收，而精确坐标的 `elementFromPoint` 通过。隔离探针在 Chromium 152 复现了相邻行的触摸目标重定向。按原型粗指针标签条的 8px 上下内边距，在 `shell.css` 应用 `--space-2` 隔开两排目标。控件继续使用 44×44px 实体命中与 28px 可见盒。E2E 保留四角几何检查及原角落点触，并检查内边距、菜单打开和标题栏搜索保持关闭。 [触摸 trace](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all1-t3-results/workflows-t3-ui-01-controls-T3-共享控件容器断点、焦点与粗指针命中/trace.zip) · [规格 A02](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md#a02) · [D2、D6](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md) · [原型样式](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype/workbench.css) | `ca33bd71` · `shell.css`、`t3-ui-01-controls.spec.ts` |
| T3 homecli 对齐、路径复制回执与真实终端保留 | 测试命中点错误。819px 的 `y=24` 位于 Electron 的 40px 原生标题栏区域，日志中的抽屉仍为 `open` 且已设 `closedby=any`。`SlideDrawer` 已接入原生关闭和兼容浏览器的遮罩指针处理。E2E 根据抽屉定位，点击抽屉右边缘到视口右边缘之间、抽屉半高处的内容遮罩。保留 Escape、关闭按钮、关闭后归焦、终端节点保留及 820px 切换断言。 [失败 trace](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all1-t3-results/workflows-t3-ui-05-workspaces-T3-homecli-对齐、路径复制回执与真实终端保留/trace.zip) · [规格 A06](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md#a06) | `d80c7c50` · `t3-ui-05-workspaces.spec.ts` |
| T3 Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦 | 测试时序错误。票 06 调整了任务页头部工具和空态，行内完成仍走 `useTaskStatusChanges.ts`，预览完成后待 5000ms 撤销窗口结束才写入。旧轮询同样在约 5 秒到期，可能早于写回。E2E 先验证行内显示「撤销完成」且引擎仍为 `open`，再推进 Playwright 页面时钟 5000ms，保留原轮询验证真实引擎变为 `completed`。 [失败 trace](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all1-t3-results/workflows-t3-ui-06-modules-T3-Tasks、Inbox、Mail-的列表操作、空态与窄屏回焦/trace.zip) · [Playwright Clock](https://playwright.dev/docs/api/class-clock) | `294b9736` · `t3-ui-06-modules.spec.ts` |
| T3 插件中心、网关及健康中心的入口和状态 | 测试定位范围错误。`SwipeCategoryBar` 在状态切换动画中保留多个面板，非当前面板设有 `inert` 和 `aria-hidden`，仍可匹配 Playwright 的可见性筛选。E2E 先核对内置来源已选中，在可访问的「全部」`tabpanel` 内定位 `safe`，继续验证停用及其余入口。 [失败 trace](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-all1-t3-results/workflows-t3-ui-06-modules-T3-插件中心、网关及健康中心的入口和状态/trace.zip) | `09b2c07d` · `t3-ui-06-modules.spec.ts` |
| homecli 图谱 A03 | 产品图标尺寸偏差。机器行的 Monitor／Server 从 15px 调到 16px，登出风险从 13px 调到 12px。会话筛选的 ListFilter 和 Space 文字菜单的前置图标沿用共享 `--control-compact-icon-size`（14px），在已有选择器只覆写图标尺寸。保留菜单的箭头、按钮高度与间距。 [图谱](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/research.md) · [规格 A03](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md#a03) | `c7182eee` · `WorkbenchSpaces.tsx`、`workbench-tools.css` |

触摸原始附件为上表 trace 内的 `attachments/f81abc0085eb63366e97cc2da7d08bcfc12bc1a9`，DPR 和视口缩放均为 1。

### 已运行的验证

逐次检查内存、cgroup、磁盘容量及 inode，再通过共享验证锁运行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`，每次一个文件。

| 单测文件 | 结果 |
| --- | --- |
| `packages/workbench/test/app-shell-motion.test.tsx` | 20 项通过 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 40 项通过 |
| `plugins/tasks/test/task-status-changes.test.tsx` | 15 项通过 |
| `packages/ui/test/swipe-category-bar.test.tsx` | 17 项通过 |
| `packages/ui/test/slide-drawer.test.tsx` | 13 项通过 |

临时隔离探针以相同验证锁通过 `xvfb-run -a pnpm exec vitest run packages/ui/test/chromium152-hit-spacing.probe.test.ts` 运行，1 项通过。Electron 使用 Chromium 152.0.7977.167，加载实际的 token、共享控件、外壳及 homecli CSS。零内边距时，三个水平偏移与三种触摸半径组成的九组试验将五个事件全部投给搜索按钮。应用生产样式中的 8px 后，四个偏移与三种半径组成的十二组试验均将五个事件投给标签排列按钮。会话筛选、编辑 Space、管理机器三个代表按钮的计算图标宽度均为 14px，最小块尺寸分别为 32px、31px、31px。探针、临时 Electron 用户目录和虚拟显示已回收，探针中使用的是独立组件夹具。

改动文件的 oxfmt、`oxlint -c oxlint.json` 和 `git diff --check 4ffda3d6..HEAD` 通过。Modern Web Guidance 用于核对触摸目标间距、模态遮罩和图标尺寸。

## 未运行的验证

Huhu E2E、构建、打包、类型检查、全仓检查及视觉验收未运行。Lead 可在 `c7182eee` 的新产物上按上表复跑 `t3-ui-01-controls.spec.ts` 的粗指针用例、`t3-ui-05-workspaces.spec.ts` 的 homecli 用例与 `t3-ui-06-modules.spec.ts` 的两个模块用例。实际应用的角落点触、819px 遮罩关闭、任务保存和内置插件交互以该次复跑为准。

## 阻碍与接续

修正均已提交。触摸用例继续保留失败时的事件附件，供 Lead 校验实际应用的输入目标。

## Lead 验收

- 2026-12-05 Lead 在 `c7182eee` 构建复跑（`frame-all2-*`）：粗指针命中与插件中心通过，T3 14 例 12 过；回归 24 过。homecli 遮罩点击与 Mail 引用回复仍失败。manifest 记 `done`，接 task05。
