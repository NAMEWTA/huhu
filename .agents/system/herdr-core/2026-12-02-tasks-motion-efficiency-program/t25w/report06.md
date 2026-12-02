# Report 06：mo06 — WorkbenchTourDialog 独立审查 2 项 P2

## 1. 任务身份核对
- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端地址：`t25w`（`claude-mo-shell`）
- 派发单：`t25w/task06.md`（承接 `task05.md` / `6b584f1b`；来源 `t25y/report03.md` 第 6、7 项）
- 代码工作目录：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`，分支 `feat/wave-motion`
- 提交：`26f0cc6b`（单一干净 commit，父提交 `6b584f1b`，工作树无遗留；信息以 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` 结尾）
- 只改了 `packages/workbench/src/launch/WorkbenchTourDialog.tsx` 与 `packages/workbench/test/workbench-tour-dialog.test.tsx`。未派发子 Agent，未碰 `.agents/dev/changes/`。

## 2. 执行状态：2 项均已完成（代码 + 回归单测 + 静态检查 + typecheck）

### #6 [P2] 按钮启动滚动后手势截断、关闭/跳过后重开的残留
- 修复位置：`WorkbenchTourDialog.tsx`。`pending`（按钮/圆点/按键要去的页）、`candidate`（圆点高亮）、`settled`（语义当前页）三者保持分离，`pending` 只负责让圆点在平滑滚动期间停在用户的决定上，现在会在下列任一时刻被清除：
  - pager 上的 `pointerdown` / `touchstart` / `wheel`（`takeOver`）：清除 `pending`，圆点立即回到真实滚动位置对应的页；
  - `onScroll` 发现滚动位置在远离目标（与上一次位置相比离目标更远，容差 1px）：平滑滚动只会靠近目标，远离即用户反向拖动，同样清除，不依赖是否有指针事件；
  - 落位（`settle`）、关闭、卸载。
  - 关闭/跳过/卸载：新增以 `[open]` 为依赖的清理，`open` 变为 false 或卸载时立即清除 `pending` 与无 `scrollend` 的回退定时器（`clearSettleTimer`），晚到的定时器不会再对新打开的 pager 提前播报。
- 回归单测（`workbench-tour-dialog.test.tsx`）：
  - `pointerdown`/`touchstart`/`wheel` 三种截断（`test.each`）：点圆点 3 后滚到 0.3 页时截断，圆点回到第 1 页，继续拖动圆点跟手，落位后语义页为第 2 页；
  - 无指针事件、仅滚动位置掉头：0.8 → 0.4 页，圆点立即回到第 1 页，再拖到 0.9 页跟到第 2 页；
  - 滚动中立刻跳过再重开（浏览器无 `scrollend`）：快进 1000ms 前后都没有残留播报，新一轮第一次拖动圆点立即跟随；
  - 滚动中卸载：回退定时器数量减少（比滚动后的计数少一个）。
- 测试夹具调整：`scrollTo` mock 对 `behavior: "smooth"` 不再立刻跳到终点（真实平滑滚动由用例分步驱动），`instant` 仍立即落位。原有 11 条用例不用改断言即全部通过。
- 红绿核对：把源文件临时还原到上一提交后，新增的 6 条用例（3 种截断、掉头、跳过重开、减少动效）全部失败；恢复后全部通过。卸载定时器那条在旧代码里本来就成立（旧代码已有卸载清理），作为保护性用例保留。

### #7 [P2] 滚动开始后打开减少动效，立即中断平滑滚动
- 修复位置：`WorkbenchTourDialog.tsx` 新增以 `[reduced]` 为依赖的副作用：当 `reduced` 为真且还有 `pending` 目标（即按钮发起的平滑滚动在途）时，清除 `pending`，对 pager 做 `scrollTo({ left: 目标页 × 宽度, behavior: "instant" })` 打断平滑滚动，清掉回退定时器，并通过 `settle` 同步更新候选圆点、`aria-current="step"`、播报、惰性页与末页“完成”按钮。没有在途滚动时不动（手势在途的 scroll-snap 不被劫持）。
- 回归单测：正常动效下点末页圆点、滚到半途后把偏好切到 reduced → 最后一次 `scrollTo` 为 `{ left: 2×宽度, behavior: "instant" }`，`aria-current` 与高亮圆点是第 3 页、播报“第 3 页，共 3 页：从记录回到资料”、只有第 3 页不惰性、按钮变“完成”，随后迟到的 `scrollend` 不改变任何东西；另一条：没有在途滚动时切到 reduced 不触发任何 `scrollTo`。

## 3. 运行结果（每次 1 个文件，持 `flock /home/wta/projects/huhu/temp/dev/verify.lock`）
- `pnpm exec vitest run packages/workbench/test/workbench-tour-dialog.test.tsx`：19 passed（原 11 + 新增 8，其中 `test.each` 展开 3 条）
- `pnpm exec vitest run packages/workbench/test/tour-entries.test.tsx`：2 passed
- `oxfmt`：通过；`npx oxlint -c oxlint.json`（两个文件）：0 问题
- `pnpm --filter @huhu/workbench run typecheck`：退出码 0、无错误

## 4. 未运行的验证
- 没有跑任何 E2E（`tests/e2e/shell.spec.ts`、`web-share.spec.ts` 里的导览用例未改也未跑）。
- 真实 Electron/浏览器里的触摸整页吸附、滚动途中反向拖动、系统减少动效在播放中切换、无 `scrollend` 浏览器、读屏播报，仍只有 jsdom 单测，未实测。
- `takeOver` 在鼠标点击 pager 内容时也会清除 `pending`（浏览器的平滑滚动并不会被点击打断）：此时圆点改为跟随真实位置，滚到目标页后与原先一致，只是中途圆点会先回到当前页再前进。这是为了不遗漏触摸/滚轮而接受的取舍。
- 未跑构建、打包、全仓 lint/typecheck、knip、视觉截图。

### Modern Web Guidance
- 本任务只改既有导览组件的状态管理（取消待达目标、偏好变化时中断平滑滚动），没有新增 HTML/CSS/浏览器 API 用法，所以没有再运行 `modern-web-guidance` 的检索；实现沿用 task04 时按指南做的 `scrollend` + 回退、`behavior: "instant"` 的减少动效处理。


---
## Lead 阶段核验（2026-12-02 15:40）
- 清单决定：`task06.md` 2 项修复全部通过（`26f0cc6b`，21 用例与静态检查全绿）；`feat/wave-motion`（`mo01`–`mo07` 全部原语与 18 项审查修复）已双亲合入 `main`（`9d07d56f`），X1 与 X2 正式解锁。
- 后续安排：继续在 `t25w` 派发 `task07.md`（`mo08` 知识库、档案与查看器接入）。
