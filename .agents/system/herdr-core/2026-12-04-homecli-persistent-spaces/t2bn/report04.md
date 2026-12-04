# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report04.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

分支 `hc/int-fix` 的提交为 `c6a97b99df8703ae7820eab4d111be31bd12ec02`，父提交为 `2d112a329daff1e5aa8e3528781c692524845aa9`。工作树干净。

### 原型 v5 和五项回归

新 Space 对应零标签、零分栏的空状态。第一次成功启动创建一个真实标签，收起确认按已接受的布局标签数计数。显式保存的空布局和导入的未绑定分栏照常恢复。沿用现有界面和共享文件树。原型来源为 [空 Space](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/model.js#L43-L56)、[首次落位](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/model.js#L306-L328)、[收起计数](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L477-L489)和[文件面板规格 §5](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md#L116)。

| 失败 | 分类、证据与修复 |
| --- | --- |
| 1 · A10 目录开合、预览及重开 | 产品键盘缺陷。基线 trace 中，嵌套目录展开、预览、从 worktree 返回及空目录状态均已通过。Escape 后再点 Files 的失败快照显示整个辅助栏已关闭。原先只在按键冒泡到辅助栏时响应 Escape，焦点落回 `body` 时会漏掉按键。jsdom 中复现了该路径，基线 Electron trace 没有记录 Escape 的焦点目标。`WorkbenchPalette.tsx` 为当前可交互的辅助栏补上页面失焦路径，保留对模态、输入法和已处理事件的判断。A10 在点击重开前单独断言 Escape 已关闭辅助栏。 |
| 2 · hc02 文件标题工作树入口 | 用例步骤与虚拟文件树不匹配。根目录夹具有 36 个排序在 `readme.txt` 前的文件，Pierre 只挂载滚动窗及附近的行。共享文件树单测复现了末尾文件初始未挂载，并验证 End 和 Enter 可到达并预览文件。`homecli-machines.spec.ts` 先用 End 到达尾部，保留 `readme.txt` 和原文件内容断言，在文件树自身的滚动容器检查往返位置，符合 v5 的独立滚动与恢复位置约定。 |
| 3 · #19 08 跨 Tab 中心交换 | 产品布局缺陷。新 Space 的虚拟标签被首个启动追加动作带入真实布局，前置的 `pane-space-…` 使双标签布局索引及会话对比错位。`workspace-layout.ts` 和 `target-workspaces.ts` 的初始、无文档与离线后备改为零标签，复用原会话落位逻辑。`HomecliModule.tsx` 的当前布局复位也使用零标签。 |
| 4 · A6 收起接回原 Shell | 同一产品布局缺陷。空 Space 被记录为曾访问标签，启动后占位叶子随保活画布留下第二个 `workspace-pane-close`。空布局消除了该叶子，真实终端保活逻辑沿用现有实现。 |
| 5 · A16 从非当前 Space 收起全部视图 | 同一产品布局缺陷。关闭预览按布局标签数计数，合成空标签和两个会话一起得到 3。改为零标签后，计数仍使用版本化布局。定向单测断言空布局计数 0，首个会话落位后计数 1。 |

三项终端画布用例保留原断言。另更新了对应引擎单测的 Space 夹具和启动回执断言，按现行格式核对首个分栏与原启动回执。工作台中断单测在菜单关闭回调执行后核对调用。范围外的共享 `emptyLayout` 目前仅供原有测试造显式空叶子，生产入口已解除调用。

### 改动文件

- 业务 — `plugins/homecli/src/engine/workspace-layout.ts`、`plugins/homecli/src/engine/target-workspaces.ts`、`plugins/homecli/src/ui/HomecliModule.tsx`、`plugins/homecli/src/ui/WorkbenchPalette.tsx`。
- 单测 — `apps/engine/test/agent-workspace.test.ts`、`packages/ui/test/file-tree.test.tsx`、`plugins/homecli/test/workspace-lifecycle.test.ts`、`plugins/homecli/test/target-workspaces.test.ts`、`plugins/homecli/test/workbench-motion.test.tsx`。
- E2E — `tests/e2e/agents/hc09-shared-file-tree.spec.ts`、`tests/e2e/agents/homecli-machines.spec.ts` 各一条失败用例。

### 已运行验证

每个文件独立执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。运行附件在 [task04](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task04)。

| 测试文件 | 结果与日志 |
| --- | --- |
| `plugins/homecli/test/workspace-lifecycle.test.ts` | 8 通过 · `workspace-lifecycle.log` |
| `plugins/homecli/test/target-workspaces.test.ts` | 17 通过 · `target-workspaces.log` |
| `packages/ui/test/file-tree.test.tsx` | 6 通过 · `file-tree.log` |
| `plugins/homecli/test/workbench-motion.test.tsx` | 17 通过 · `workbench-motion.log` |
| `apps/engine/test/agent-workspace.test.ts` | 7 通过 · `agent-workspace-rerun.log`，设置 `HUHU_AGENT_LAUNCH_TEST_BIN` 使用本机 HC 0.1.22，真实 Core 用例已运行 |

修复前失败保存在 `red-*.log`。改动文件的 `oxfmt --check`、`oxlint -c oxlint.json` 及 `git diff --check` 通过。前端先执行 Modern Web Guidance 的 search 与 retrieve，确认桌面 Electron 44.9.1 捆绑 Chromium 152.0.7977.167。

### Lead 重跑 E2E

- `tests/e2e/agents/hc09-shared-file-tree.spec.ts` · A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换
- `tests/e2e/agents/homecli-machines.spec.ts` · hc02 文件标题工作树入口保留所在检出和文件，创建、取消及移除都沿用原 Space
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts` · #19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts` · A6 收起接回原 Shell，中断前台后单独确认终止
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts` · A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置

### 未运行的验证

按 worker 分工，E2E、视觉截图、构建、打包、类型检查、全仓 lint 和 `pnpm knip` 均未运行。文件树的实际 Electron 失焦交互及 worktree 往返滚动由上述 E2E 确认。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：在 `c6a97b99` 上重跑五个 homecli spec：32 通过、2 失败（A10 Esc 后辅助栏仍可见；hc02 :894 End/Enter 后「所选文件」未出现）。#19 08、A6、A16 已通过。加跑 shell／workbench-baseline／acceptance 的 homecli 相关用例：19 通过、3 失败（shell :2560 建立 worktree 后无 review-fixture 分支；:2817 空 Space 文案「这个 Space 没有打开的标签」不存在；:2864 期望「待核实」实为「待核对」）。[五 spec](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-02/summary.txt) · [shell 等](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-02b/summary.txt)。转 task05。
