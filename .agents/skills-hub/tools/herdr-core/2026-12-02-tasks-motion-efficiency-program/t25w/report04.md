# Report 04：mo06 — 可跳过的初次使用导览（10）

## 1. 任务身份核对
- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端地址：`t25w`（`claude-mo-shell`）
- 派发单：`t25w/task04.md`（承接 `task03.md` / `48e3c845`）
- 代码工作目录：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`，分支 `feat/wave-motion`
- 提交：`ca1a1e93247045d600657d178d244592f3631c16`（`ca1a1e93`，父提交 `48e3c845`，单一干净 commit，工作树无遗留改动）
- 未派发任何子 Agent。只改了 `packages/workbench/src/launch/*`、`packages/workbench/src/shell/shell.css`、`packages/workbench/src/index.ts`（导出）、`apps/desktop/src/renderer/workbench.tsx`、两个新单测文件和指定的 2 个 E2E spec；未碰 `packages/ui/*`、`plugins/*`、`.agents/dev/changes/`。
- **`AppShell.tsx` 与 `apps/desktop/src/web/main.tsx` 没有改动**：`AppShell` 的 `onOpenTour` 入口（mo01 预留）本身已完整；Web 入口 `web/main.tsx` 直接渲染同一个 `WorkbenchApp` → `WorkbenchShell`，所以只在 `renderer/workbench.tsx` 接一次，桌面与获邀 Web 同时生效。

## 2. 执行状态：已完成（代码 + 定向单测 + 静态检查 + E2E spec 已写，E2E 未跑）

### 改动摘要
- **`WorkbenchTourDialog`**（新，`packages/workbench/src/launch/WorkbenchTourDialog.tsx`，从 `@huhu/workbench` 导出）：放在共享居中 `Dialog` 里（继承 mo03 的微缩放进出场、焦点陷阱与焦点归还），三页横向整页吸附（`scroll-snap-type: x mandatory` + `scroll-snap-stop: always`），页面内容沿用原型三页（从一个 Vault 开始／先记到收件箱／从记录回到资料）。
  - **候选页与语义当前页分离**：`candidate` 只驱动圆点高亮（`data-active`），`settled` 驱动 `aria-current="step"`、`aria-live="polite"` 播报、上一页禁用、末页「完成」按钮与非当前页 `inert`。滚动中圆点实时跟随位置；落位（`scrollend`）后才更新语义；浏览器没有 `scrollend`（`"onscrollend" in pager` 为假）时用 100ms 防抖的 `scroll` 回退，两条路径不会同时生效。
  - 操作：触摸/横滑整页、点圆点、上一页/下一页、`ArrowLeft/ArrowRight/Home/End`、`跳过`（任意页）、末页「完成」；Esc、关闭按钮、遮罩也都是退出。方向键与按钮基于「候选页」叠加，连续按键不会基于旧落点重复。
  - 用户点按钮/圆点/按键的那一刻圆点就变亮（`pending` 目标），滚动途中位置回读被跳过，避免平滑滚动开头把圆点拉回旧页；已经对齐的页（如首页再按 ArrowLeft）不会等待不存在的 `scrollend`。
  - **只在用户主动翻页时移动**：没有自动轮播、没有定时器翻页（单测快进 60s 无 `scrollTo` 调用）。
  - **resize 保持当前页**：`ResizeObserver` 在宽度真实变化时 `scrollTo({ left: width × settled, behavior: "instant" })`，不改语义状态。
  - **减少动效**（`useMotionPolicy().reduced`）：`behavior: "instant"`，并立即落位（不等 `scrollend`）。
  - 每次打开从第一页开始（pager 随 Dialog 重新挂载 + 渲染期重置状态）；初次 `aria-live` 为空，用户翻页并落位后才播报「第 N 页，共 3 页：标题」。
- **入口 A — 启动页**（`LaunchPage.tsx`）：在打开/示例/新建/导入按钮后新增 ghost「工作台导览」按钮（`data-testid="vault-tour"`，图标 Compass）；打开后不拦截任何 Vault 路径（原按钮仍可用）；跳过/完成/Esc 后 Dialog 的 `returnFocusRef` 把焦点还给该按钮；`busy` 时与其他入口一起禁用。
- **入口 B — 工作台抽屉**（`renderer/workbench.tsx`）：`WorkbenchShell` 持有 `tourOpen`，`AppShell onOpenTour` 打开同一个 `WorkbenchTourDialog`，对话框挂在 `shell` 片段里，所以有无引擎两种渲染分支都在。抽屉先收起并把焦点还给左上角导航按钮，随后打开导览；导览关闭时焦点回到导航按钮；底层模块不被打断。
- **样式**（`shell.css`，`@layer shell`）：`.shell-tour`、`-pager`、`-page`、`-visual`、`-dots`、`-dot`、`-live`，以及 `.shell-vault-launch-tour`。圆点的当前态除颜色外还放大到 9px（指南要求不能只靠颜色，WCAG 1.4.1）。全部使用 token，`check-ui-colors` 通过。
- 按「不做兼容」处理：没有旧导览，没有需要删除的旧实现。

### 设计取舍（请 Lead 知悉）
1. **没有用 `scrollsnapchange` / `scrollsnapchanging`**：原型在支持时用它们，但指南明确「carousel 不依赖 snap 事件」，且当前 Electron 与 Chromium 上 `scrollend` + 位置回读已足够；少一条代码路径，也少一组需要在 jsdom 里伪造的事件。
2. **`aria-current="step"`** 放在圆点按钮上（任务要求）；各页是 `role="group"` + `aria-roledescription="页面"` + `aria-label="1 / 3"`。
3. 末页按钮文案是「完成」（任务要求），原型是「完成导览」。
4. **`renderer/workbench.tsx` 的 diff 较大是因为 `shell` 外层加了 Fragment 后整段缩进变化**，逻辑上只新增了 `tourOpen` 状态、`onOpenTour` 和一个 `<WorkbenchTourDialog>`。
5. 导览对话框使用 `dismissOnBackdrop`：点击遮罩等同跳过（无草稿可丢）。

## 3. 已运行的验证
所有命令均在 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 下串行运行，每次一个测试文件；运行前 `MemAvailable` ≈ 25 GiB。

| 测试文件 | 结果 |
|---|---|
| `packages/workbench/test/workbench-tour-dialog.test.tsx` | 11 通过 |
| `packages/workbench/test/tour-entries.test.tsx` | 2 通过 |
| `packages/workbench/test/app-shell-motion.test.tsx`（回归，含 `drawer-tour` 入口用例） | 9 通过 |

覆盖要点：三页/首页当前态/焦点落在 pager/无自动翻页；滚动中圆点候选态与落位后 `aria-current`、播报、inert 分离；支持 `scrollend` 时只靠它落位、不支持时 100ms 防抖回退（99ms 时未落位、之后落位）；滑出再滑回同页；圆点、上一页/下一页、方向键、Home/End 与两端钳制；连续方向键基于候选页；末页「完成」、跳过/Esc/关闭按钮各自退出；关闭后焦点还给触发按钮、重开回到第一页且播报为空；减少动效下 `instant` 并立即落位；resize 保持当前页且不改语义；已对齐页不卡在等待状态；启动页入口（其余入口并存、跳过/完成后焦点回到导览按钮、之后 `vault-open` 仍调用目录选择）；工作台抽屉入口（抽屉收起后才打开同一份导览，跳过后焦点回到导航按钮、原模块仍在）。

静态检查 / 单包类型检查：
- `oxfmt` 已格式化；`oxlint -c oxlint.json`（launch、shell、两个新测试、`workbench.tsx`、两个 E2E spec）：0 警告 0 错误。
- `stylelint`（`shell.css`）：通过。
- `scripts/check-ui-colors|check-css-layers|check-css-classes|check-css-ownership|check-css-duplicates`：全部通过（中途 `check-css-classes` 报过 `shell-tour` 无定义，已补 `.shell-tour` 规则，它同时是 live 区域绝对定位的参照）。
- `pnpm --filter @huhu/workbench typecheck`：除既有 vendor 噪声外 0 错误；`pnpm --filter @huhu/desktop typecheck`：非 vendor 范围 0 错误（vendor/cordis 的既有基线错误仍在）。

## 4. 未运行的验证（不得记为通过）
- **Playwright E2E 一个都没跑**（按约束只写不跑），由 Lead 执行：
  - `tests/e2e/shell.spec.ts`
    - `MO06 启动页导览：打开、翻页、方向键、圆点、跳过与完成都走通，焦点回到导览按钮，打开/新建路径仍可用`（含：不点不动 1.2s、下一页后落位更新 aria-current、End/ArrowLeft/Home/圆点、`scrollTo` 模拟横滑整页、窗口宽度改为 420 再还原保持当前页、跳过与再开走到「完成」、减少动效、之后 `vault-new` 仍可建立 Vault）
    - `MO06 工作台抽屉导览：从左上角导航抽屉打开同一份导览，Esc 退出后回到原模块并把焦点还给导航按钮`
  - `tests/e2e/workflows/web-share.spec.ts`：在既有「Web 分享：两份邀请和三个浏览器会话…」用例的导航抽屉步骤后增加 MO06 步骤（获邀 Web 从抽屉打开导览、End 到末页、「完成」退出、焦点回导航按钮、页面不受影响）。
  - 建议命令：`pnpm e2e tests/e2e/shell.spec.ts -g 'MO06'`；web-share 的用例较重，用 `pnpm e2e tests/e2e/workflows/web-share.spec.ts -g 'Web 分享：两份邀请'`。
- **真实触摸横滑**（手指拖动整页、惯性、与纵向滚动的关系）没有验证；E2E 里用 `scrollTo` 模拟位置变化，单测用合成事件。需在触屏或 Chromium 触摸模拟下确认。
- **真实 Chromium 的 `scrollend` 触发时机**（特别是平滑滚动被用户中途打断、以及「已在目标页再按键」不触发 `scrollend`）只靠单测的合成事件与代码路径保证，需 E2E 实测。
- **窗口宽度改变时 scroll-snap 重新吸附的实际行为**（浏览器是否先于 `ResizeObserver` 自行吸到别页）未实机确认；`ResizeObserver` 回调会强制回到当前语义页作为兜底。
- 真实 Electron 里的视觉截图、动画观感、圆点大小、居中位置：未做。
- 构建、打包、全仓 typecheck/lint、`pnpm knip`：未运行（任务禁止）。
- `scripts/css-duplicates-baseline.json` 的过期登记如 report02 所述，未改。

### Modern Web Guidance
我在写完第一版实现后才补跑了 `search`/`retrieve`（`carousel`、`scroll-snap-state-sync`、`scroll-snap-realtime-feedback`、`scroll-completion-effects`），并按指南回头修正了三处，其余与指南一致。工具提示有更新版 SKILL（`2026_11_26-0b45137d`），本次仍用任务指定的 `2026_11_16-268fb9ea`。
- **`carousel`**: 圆点的当前态不能只靠颜色，我把当前圆点放大到 9px 并保留 `aria-current="step"`；初次 `aria-live` 区域留空，用户翻页落位后才播报，避免打开对话框就被打断；用 `scrollend`，仅在不支持时用防抖 `scroll` 回退，两者不同时运行 ("If `scrollend` is unavailable, use a debounced `scroll` listener"; "leaving the polite status region empty until user-initiated scrolling settles")。
- **`scroll-snap-realtime-feedback`**: 圆点跟随候选页、`aria-current` 只跟随落位，二者分离；按钮/圆点/按键点下的瞬间就点亮目标圆点，并在滚动途中跳过位置回读，避免被拉回旧页 ("aria-current is NOT toggled here. It tracks the settled \"current\" item"; "set it from the pending target the moment a marker or Previous/Next button is clicked")。
- **`scroll-snap-state-sync` / `scroll-completion-effects`**: 没有采用 `scrollsnapchange`，因为 carousel 指南说明导航不依赖 snap 事件；「已在目标页不触发 `scrollend`」的情形用对齐判断直接落位，不挂起等待 ("The carousel does not depend on snap events"; "`scrollend` does not fire when the target is already in view")。
- **减少动效**：导览翻页在 `useMotionPolicy().reduced` 下使用 `behavior: "instant"` 并立即落位，不依赖 CSS `scroll-behavior`（指南："Respect reduced motion for any smooth scrolling"）。


---
## Lead 阶段核验（2026-12-02 14:48）
- 清单决定：`task04.md` 阶段实施验收通过（`ca1a1e93`，3 个单测文件 22 通过、静态检查全绿），已交由独立审查者 `t25y/task03.md` 一并复核；待阶段一整合候选实机跑通 E2E 与截图验收后再回填 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/06-tour.md`。
- 后续安排：已将 `feat/wave-motion-b`（`mo05`/`mo07`/`mo04`）无冲突合入 `feat/wave-motion`，现继续在 `t25w` 派发 `task05.md` 集中修复独立审查报告 `t25y/report01.md` 与 `t25y/report02.md` 全部 15 项问题。
