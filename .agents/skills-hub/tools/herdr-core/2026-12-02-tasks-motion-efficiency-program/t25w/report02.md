# Report 02：mo02 — 收件箱导航（01/09/15）与 MasterDetailPane / SwipeCategoryBar 原语

## 1. 任务身份核对
- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端地址：`t25w`（`claude-mo-shell`）
- 派发单：`t25w/task02.md`（承接 `task01.md` / `786366ba`）
- 代码工作目录：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`，分支 `feat/wave-motion`
- 提交：`7308c2aebe3aeddae19da9180707e0b53db99c20`（`7308c2ae`，父提交 `786366ba`，单一干净 commit，工作树无遗留改动）
- 未派发任何子 Agent；只改了 `packages/ui`、`plugins/inbox` 和两个指定 E2E spec，未碰 `SortableList`/`StepFlow`/`CollapsibleHeader`、`SystemDeleteDialog`、`Dialog`、`packages/workbench/src/home/*`、`plugins/mail|notes|tasks/*`、`.agents/dev/changes/`。

## 2. 执行状态：已完成（代码 + 定向单测 + E2E spec 已写，E2E 未跑）
- **MasterDetailPane**（01 推入/返回 + 15 分栏联动）：按容器自身宽度（ResizeObserver，宽度 0 视为不可测量并沿用上次结果）在 `split` / `stack` 间切换。窄屏进入详情用 WAAPI：详情 `translateX(100%)→0`，旧列表同时 `translateX(-7%)` + `brightness(.82)`，时长 `MOTION_TOKENS.move`（220ms，`--ease-out`），返回沿原路倒放。离场层立即 `inert` + `aria-hidden`；主列表节点从不重挂载，所以滚动位置和触发行都保留；返回时焦点回到触发行，触发行已消失则调用 `resolveReturnFocus`，仍无结果则落到主列表第一个可聚焦元素，绝不落到 body。减少动效、播放途中偏好翻转都直达终态；快速「打开 A→返回→打开 B」取消旧动画，新动画从当前计算位置接手；跨断点不播动画，保留选中、详情与滚动。窄屏详情里的 Esc（非 IME 组合、非内嵌 dialog）等同返回；返回按钮名为「返回」+ `backLabel`。
- **SwipeCategoryBar**（09 滑动分类）：`tablist`/`tab`/`tabpanel`，下划线与内容轨道由同一个进度值驱动（同一 WAAPI 时间轴，点击/键盘/吸附都走它）。拖动只在分类栏上生效（`touch-action: pan-y`，6px 阈值后才捕获指针，纵向手势归浏览器，不与行内左滑冲突）；释放吸附到最近分类；拖动后的点击被吞掉；快速反向从当前实际位置接手；`ArrowLeft/Right/Home/End` 选择跟随焦点（跳过 disabled）；减少动效直达终态。相邻分类的面板只在滑动/切换期间挂载，静止时 DOM 里只有当前分类的列表。
- **收件箱接入**：`breakpoint={820}`；宽屏（≥820）点击只换右侧详情，列表节点/分类/筛选/滚动不变；重新选中同一条保持阅读位置，选中另一条详情回到顶部；窄屏选中即推入，返回恢复筛选、分类、选中高亮、滚动与触发行焦点；触发行离开当前分组（归档/转换）时焦点落同组相邻行，列表空了落到「新建收集条目」按钮。三个状态用 `SwipeCategoryBar`（计数 = 该分类在当前搜索/来源筛选下的列表条数）。行带 `data-record-id`，按钮仍是 `data-testid="capture-item"`。
- 按「不做兼容」处理：删除 `inbox.css` 里按视口写死的 `.inbox-knowledge-inbox-list` 宽度及其 6 段媒体查询、列表条目的视口微调，详情内排版改为 `@container inbox-reader`（≤940 / ≤700 / ≤520px）；删除 ui `core.css` 里不再使用的 `.hu-knowledge-inbox-status-tabs` 规则；`Segmented` 不再被收件箱使用。

### 设计取舍（请 Lead 知悉）
1. **tab 的可访问名称保持为纯标签**（「待处理」），计数放在 `aria-describedby` 指向的 `aria-hidden` 计数元素里。原因：`tests/e2e/workflows/workbench-pages.spec.ts:298,338` 用 `getByRole("tab", { name: "待处理", exact: true })`，把计数并入名称会破坏它（该文件不在本票允许修改范围内）。
2. 窄屏不自动选中第一条（宽屏仍自动选中）。选中身份（`selected`）与「窄屏停在详情」（`reading`）分开保存，所以返回后选中仍在、再展宽不丢，宽屏选中后缩窄先停在详情。
3. 原 900px 视口规则让详情选项卡在更窄时又变回 3 列（与 1050px 规则矛盾）。改为容器宽度后统一：详情容器 >520px 为 3 列，≤520px 为单列列表样式。
4. `scripts/css-duplicates-baseline.json` 里有因删除/改写 inbox.css 规则而过期的登记条目（检查仍通过：登记 165 条，当前 138 条）。该文件不在允许范围，未改，建议收尾时 `--write` 一次。

## 3. 导出签名与 CSS 类名（供 mo03 / mo08–10 / nx04–06 调用）

均从 `@huhu/ui`（`packages/ui/src/index.ts`）导出，源文件 `packages/ui/src/components/MasterDetailPane.tsx`、`SwipeCategoryBar.tsx`，样式 `styles/components/master-detail.css`、`swipe-categories.css`（`@layer components`）。

### MasterDetailPane
```ts
export type MasterDetailLayout = "split" | "stack";

export interface MasterDetailPaneProps {
  /** 容器自身宽度 >= breakpoint 为 split，否则 stack（Inbox 820；Tasks 980/680 各传自己的值）。 */
  breakpoint: number;
  /** 调用方是否要求显示详情。split 下详情始终可见，只在收窄后才起作用。 */
  open: boolean;
  master: React.ReactNode;
  /** 两种布局都会渲染；split 下没有选中项时由调用方自己显示空态。 */
  detail: React.ReactNode;
  /** 返回按钮、窄屏详情里的 Esc 都会调用它。 */
  onBack(): void;
  /** 返回目标视图的名字；按钮文字与可访问名为「返回」+ backLabel。 */
  backLabel: string;
  /** 触发行消失或不可聚焦时由调用方给出焦点落点（相邻行 / 「新建」按钮）；不返回则落到 master 第一个可聚焦元素。 */
  resolveReturnFocus?(trigger: HTMLElement | null): HTMLElement | null | undefined;
  onLayoutChange?(layout: MasterDetailLayout): void;
  /** split 下 master 列的 CSS 宽度，写入 --hu-master-width；默认 292px。可用 clamp()/百分比（相对容器）。 */
  masterWidth?: string;
  className?: string;
  masterClassName?: string;
  detailClassName?: string;
  /** 根节点 data-testid；窄屏返回按钮的 testid 为 `${testId}-back`。 */
  testId?: string;
}
export function MasterDetailPane(props: MasterDetailPaneProps): JSX.Element;
```
- 调用约定：详情里把「进入后焦点落点」标 `data-detail-focus`（需 `tabIndex={-1}`；缺省焦点落在详情容器）。需要「窄屏停在详情」时，选中即设 `open=true`；返回只清 `open`，不要清选中身份。窄屏不要自动选中。
- DOM / 状态属性：根 `.hu-master-detail[data-layout="split|stack"][data-detail="open|closed"(仅 stack)][data-moving="opening|closing"(动画中)]`；子节点 `.hu-master-detail-master`、`.hu-master-detail-detail`（`tabindex=-1`）、`.hu-master-detail-body`；窄屏返回按钮 `.hu-master-detail-back`。离场层有 `inert` + `aria-hidden="true"`。
- 业务样式只通过 `className/masterClassName/detailClassName` 挂自己的类，不要在插件 CSS 里选 `.hu-master-detail*`。

### SwipeCategoryBar
```ts
export interface SwipeCategory<T extends string = string> {
  value: T;
  label: React.ReactNode;
  /** 显示在标签旁；作为 tab 的可访问描述（aria-describedby），可访问名称仍是 label。 */
  count?: number;
  disabled?: boolean;
  testId?: string;
}

export interface SwipeCategoryBarProps<T extends string = string> {
  categories: readonly SwipeCategory<T>[];
  value: T;
  onChange(value: T): void;
  /** tablist 的可访问名称。 */
  label: string;
  /** 省略时只渲染分类栏（无 tabpanel），用于结果列表在别处的筛选条。 */
  renderPanel?(value: T): React.ReactNode;
  /** 渲染在分类栏与面板之间，不随面板移动（搜索框、来源筛选等）。 */
  toolbar?: React.ReactNode;
  className?: string;
  barClassName?: string;
  panelClassName?: string;
  testId?: string;
}
export function SwipeCategoryBar<T extends string = string>(props: SwipeCategoryBarProps<T>): JSX.Element;
```
- 受控：`value` 变化（点击/键盘/拖动释放/外部）都会从当前位置滑到目标。`onChange` 在拖动释放吸附到**不同**分类时才触发。
- DOM：`.hu-swipe-categories`（根，拖动时带 `data-dragging`）→ `.hu-swipe-bar[role=tablist]`（含 `.hu-swipe-tab[role=tab][aria-selected][data-value]`、`.hu-swipe-label`、`.hu-swipe-count`、`.hu-swipe-indicator`）→ 调用方 `toolbar` → `.hu-swipe-viewport` → `.hu-swipe-track` → `.hu-swipe-panel[role=tabpanel][aria-labelledby][data-value]`（非当前面板 `inert` + `aria-hidden`，仅滑动期间存在）。内部用 CSS 变量 `--hu-swipe-count`（分类数）、`--hu-swipe-index`（面板序号）。
- 现有 Segmented 的使用方（首页任务卡、插件中心、Ledger、SSH 传输、HomeCLI 历史）按需迁移；不带面板的筛选条直接省略 `renderPanel`。

### 收件箱给 mo03 留的稳定落点
- 行：`.inbox-knowledge-inbox-item[data-record-id]`（含 `.active`），行内选择框 + `button[data-testid="capture-item"]`。
- 焦点：窄屏返回的兜底顺序＝触发行 → `resolveReturnFocus`（当前分类面板 `[role=tabpanel]:not([inert]) [data-testid=capture-item]` 的同序号相邻行）→「新建收集条目」按钮（`button[aria-label="新建收集条目"]`）。
- 详情标题 `h2.inbox-knowledge-inbox-detail-title[tabindex=-1][data-detail-focus]`；窄屏容器 `data-testid="inbox-pane"`（返回按钮 `inbox-pane-back`）。
- 列表头现在只有标题 + 新建按钮；搜索/来源筛选在 `.inbox-knowledge-inbox-filters`（`SwipeCategoryBar` 的 `toolbar`），mo03 要把它们挪进居中弹窗时直接替换该节点即可。

## 4. 已运行的验证
共享锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock …`；每次一个文件；启动前 `MemAvailable` ≈ 25 GiB、根卷 49% 使用。

| 命令 | 结果 |
|---|---|
| `pnpm exec vitest run packages/ui/test/master-detail-pane.test.tsx` | 13 / 13 通过 |
| `pnpm exec vitest run packages/ui/test/swipe-category-bar.test.tsx` | 11 / 11 通过 |
| `pnpm exec vitest run plugins/inbox/test/inbox-navigation.test.tsx` | 11 / 11 通过 |
| `pnpm --filter @huhu/ui typecheck` | 通过（0 错误） |
| `pnpm --filter @huhu/plugin-inbox typecheck` | 退出码 2：全部 105 条 TS 错误都在 `vendor/cordis`、`vendor/cosmokit`（`allowImportingTsExtensions` 等，经 workspace 引入），**`plugins/inbox`、`packages/ui` 下 0 条**；与本次改动无关，未处理 |
| `oxlint`（仅改动的目录/文件，含 `-c oxlint.json`） | 无告警 |
| `oxfmt --check`（改动的目录/文件） | 通过 |
| `stylelint`（4 个改动的 css） | 通过 |
| `scripts/check-ui-colors`、`check-css-layers`、`check-css-classes`、`check-css-ownership`、`check-css-duplicates`（这 5 个是 `pnpm lint` 里的静态脚本，非全仓 lint，未触发全量构建） | 全部通过 |

单测覆盖要点：
- **MasterDetailPane**：宽屏无返回按钮/无 inert；窄屏推入帧与时长（`translateX(100%)→0%`、`-7%`+`brightness(.82)`、220ms、`--ease-out`）；离场层 `inert`/`aria-hidden`；返回倒放且旧详情保留到动画结束；触发行焦点与滚动恢复；触发行消失走 `resolveReturnFocus`、无回答走第一个可聚焦元素；减少动效无动画；播放中偏好翻转立即完成；A→返回→B 只保留最后意图；跨断点保留选中/滚动且不播动画；0 宽度沿用上次布局；Esc 返回（IME 组合、dialog 内、split 下均忽略）；首次挂载即窄屏+open 不播放。
- **SwipeCategoryBar**：ARIA 与 roving tabindex、无 `aria-controls`、计数为描述；点击时下划线与轨道同帧同时长；减少动效直达终态；方向键/Home/End 与 disabled 跳过；拖动跟随与吸附、越界夹紧、拖动后点击被吞；小幅纵向移动不触发；反向拖动从当前位置接手；中断后回到受控分类；pointercancel 还原；无 `renderPanel` 仍滑动下划线。
- **inbox-navigation**：宽屏行身份（`data-record-id`）与只换详情；同条保持阅读位置/换条回顶；三分类计数与列表一致、切换清选中；空分类空态；窄屏推入/返回/触发行焦点/选中保留/分类保留；Esc 返回；归档后返回落相邻行、列表空时落「新建」；窄屏切分类停在列表；跨断点保留选中；`requestOpenCapture` 在窄屏推入详情。

## 5. 未运行的验证
- **未跑任何 Playwright E2E**（按约定只写不跑）。需 Lead 执行：
  - `pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'MO02 收件箱宽屏分栏只换右侧详情，窄屏推入详情、返回恢复触发行焦点，并随窗口宽度往返'`
  - `pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'MO02 收件箱状态分类：点击、方向键、横向拖动与减少动效共用同一进度，计数与列表一致'`
  - `pnpm e2e tests/e2e/workflows/workbench-knowledge.spec.ts -g 'MO02：窄屏转为笔记后详情可干净退出，焦点落到同组相邻行，处理结果出现在「已整理」'`
  - 回归（本票不能改、但收件箱 DOM 变了，建议一并过一遍）：`compact-inbox.spec.ts` 其余用例（桌面与 Web 转笔记、G07、H05 系列）；`tests/e2e/workflows/workbench-pages.spec.ts` 里 `openAttention` / 「已整理」→「归档记录」那条流程（1440 宽 web 页，应为 split）；`tests/e2e/workflows/acceptance.spec.ts` 的首页卡片打开收件；`tests/e2e/shell.spec.ts` 的「收件箱与档案：捕获 → 转为任务」。
  - 两个 MO02 E2E 里用 `BrowserWindow.setContentSize(760|1500, …)` 调窗口宽度，断言 `data-layout`；若本机 Electron 外壳（rail + 导航）占宽与预期不同，阈值 760 / 1500 可能需要调。
- 未做真实浏览器/Electron 里的视觉与手感核对（推入/变暗观感、拖动手感、容器查询断点处的排版、`@container` 在 Electron 捆绑 Chromium 上的行为）；jsdom 没有布局与真实 WAAPI，计算位置接手逻辑在单测里用桩验证。
- 未运行构建、打包、全仓 typecheck/lint、`pnpm knip`、视觉截图。
- 已知边界：分类栏拖动目前按位置吸附，未用释放速度做 fling；不处理 RTL；`MasterDetailPane` 的中断接手依赖 `getComputedStyle().transform`。

### Modern Web Guidance
按 `zh-modern-web-guidance` 的 `search` → `retrieve` 流程检索并按条目落地：
- **Tabs（ARIA tablist）**：选中态样式来自 `aria-selected`；下划线用独立指示元素而非仅靠颜色；roving `tabindex`、选择跟随焦点（Arrow/Home/End）；`tabpanel` 用 `aria-labelledby` 指向 tab，不加 `aria-controls`。
- **stack-drill-down（栈式下钻）**：不可见视图 `inert`（并 `aria-hidden`）；返回控件以目标视图命名（「返回收件箱」）；返回后恢复触发元素焦点；动效受 `prefers-reduced-motion`（经 `useMotionPolicy`）控制，减少动效直达终态。
- **size-aware-styling（容器查询）**：布局宽窄由容器自身宽度（ResizeObserver 驱动 `MasterDetailPane`）而非视口决定；详情内排版改用 `@container inbox-reader`；`container: … / inline-size` 只放在宽度不依赖内容的弹性子元素上。
- **swipe-to-reveal / 手势**：`touch-action: pan-y` 让纵向滚动优先，水平拖动在 6px 阈值后才捕获指针（Pointer Events + pointer capture）；拖动后吞掉紧随其后的 click；手势只绑在分类栏，不与行内左滑冲突。
- 动效使用 Web Animations API（`Element.animate`）与既有 `MOTION_TOKENS`/`--ease-out`；自定义属性、颜色、阴影均用 token（`check-ui-colors` 通过）。


---
## Lead 阶段核验（2026-12-02 14:04）
- 清单决定：`task02.md` 阶段实施验收通过（`7308c2ae`，3 个单测文件 35 通过、oxlint/oxfmt/stylelint 及 5 项 CSS 静态检查全过），待阶段一整合候选实机跑通 E2E 与截图验收后再回填 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/02-inbox-navigation.md`。
- 后续安排：继续在同一终端 `t25w` 派发 `task03.md`（`mo03` 居中弹窗动效、SystemDeleteDialog、SwipeActionRow 原语与收件箱操作）。
