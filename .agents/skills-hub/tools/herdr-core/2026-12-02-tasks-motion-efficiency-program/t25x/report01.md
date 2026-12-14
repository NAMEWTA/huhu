# Report 01：mo05 — 首页卡片翻卡（12）与长按排序原语（14）

## 1. 任务身份核对

| 项 | 值 |
| --- | --- |
| 共享根 | `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program` |
| 终端地址 | `t25x`（`claude-mo-home`） |
| 派发单 | `task01.md` |
| 回执 | `t25x/report01.md` |
| 工作目录 | `/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-b` |
| 分支 | `feat/wave-motion-b` |
| 最终 commit | `30fdb57e8d5f8f384dbc8979be517d774098e30c`（单个提交，工作树干净） |

## 2. 执行状态：`done`

代码、单测、E2E spec 均已提交。E2E 只写未跑；其余未运行项见第 5 节。没有修改 `motion.tsx`、`tokens.css`、`overlays.css`、`AppShell`、`CommandPalette`、`Dialog`、`plugins/*`、`packages/contracts/*`、`.agents/dev/changes/`。

### 改动清单

- 新增 `packages/ui/src/components/SortableList.tsx`、`packages/ui/src/styles/components/sortable.css`；`index.ts` 末尾追加一行导出，`styles/index.css` 在 `feedback.css` 之后追加一行导入。
- `packages/workbench/src/home/`：`Dashboard.tsx`、`DashboardGrid.tsx`、`DashboardCatalog.tsx`、`dashboard-layout.ts`、`dashboard.css`。
- 测试：`packages/ui/test/sortable-list.test.tsx`、`packages/workbench/test/dashboard-catalog.test.tsx`、`dashboard-draft.test.tsx`、`dashboard-grid-sort.test.tsx`，并更新 `dashboard-layout.test.ts`。
- E2E：`tests/e2e/workflows/dashboard-appearance-package.spec.ts` 新增一个用例。

### 与派发单不同或需 Lead 知悉的决定

1. **多导出了一个 `useSortable` 钩子，`SortableList` 是它的薄封装。** 首页单列模式不能换成另一棵组件树：`acceptance.spec.ts` 的“窄屏调整顺序…宽屏重开”用例断言卡片 DOM 节点在窄↔宽切换后仍是同一个（`element === originalTile`）。所以首页继续让 React Grid Layout 承载卡片，钩子通过 `data-sortable-id` 找条目，只在单列时启用。该用例我没有改（不在允许范围），也没有运行。
2. **没有导出 `FlipCard`。** 翻卡只有首页目录一处使用，直接放在 `DashboardCatalog.tsx`（`CatalogCard`）和 `dashboard.css`，不增加 `packages/ui` 的公共面，也避免与 `wave-motion` 争抢 `index.ts`/`index.css`。
3. **删除了 `reorderPlacement(layout, id, offset)`**，由 `reorderPlacements(layout, ids)` 取代（未发布阶段不留旧入口），调用方与单测同批修改。
4. **读屏播报**：单列移动沿用既有措辞“名称，第 N 列，第 M 行，w × h。”，写进 Dashboard 自己的 `role="status"` 区域（通过 `onAnnounce`），没有第二个 `role="status"`，现有 `getByRole("status")` 断言不会触发 strict 冲突。拾起/取消用 SortableList 默认文案。
5. **卡片目录正面不再显示“推荐尺寸”，改到背面**（规格要求）。`workbench-baseline.spec.ts` 里 `toContainText("推荐尺寸 3 × 2")` 仍成立，因为 `textContent` 含 inert 的背面。
6. 保存失败重试、取消、重开读回的逻辑本来就在 `useDashboard.ts`，未改动，只补了单测锁定行为。

## 3. 导出的 TypeScript 签名与样式类名

### `packages/ui/src/components/SortableList.tsx`（经 `@huhu/ui` 导出）

```ts
export const SORTABLE_LONG_PRESS_MS = 280;

export interface SortableMove { id: string; from: number; to: number; source: "pointer" | "keyboard" | "button" }
export interface SortableAnnouncements {
  picked(label: string, position: number, count: number): string;
  moved(label: string, position: number, count: number, move: SortableMove, nextIds: readonly string[]): string;
  cancelled(label: string): string;
}
export interface SortableItemProps { "data-sortable-id": string; "data-sortable-lifted": "" | undefined }
export interface SortableHandleProps {
  disabled: boolean;
  "data-sortable-handle": "";
  "aria-keyshortcuts": string;
  onPointerDown(e: PointerEvent<HTMLElement>): void;
  onPointerMove(e: PointerEvent<HTMLElement>): void;
  onPointerUp(e: PointerEvent<HTMLElement>): void;
  onPointerCancel(e: PointerEvent<HTMLElement>): void;
  onLostPointerCapture(e: PointerEvent<HTMLElement>): void;
  onContextMenu(e: { currentTarget: EventTarget; preventDefault(): void }): void;
  onKeyDown(e: KeyboardEvent<HTMLElement>): void;
}
export interface SortableMoveProps { disabled: boolean; "data-sortable-move": "up" | "down"; onClick(): void }
export interface SortableItemControls {
  id: string; index: number; count: number; lifted: boolean; disabled: boolean;
  itemProps: SortableItemProps; handleProps: SortableHandleProps;
  moveUpProps: SortableMoveProps; moveDownProps: SortableMoveProps;
}
export interface UseSortableOptions {
  ids: readonly string[];                       // 当前真实顺序
  labelFor(id: string): string;
  onReorder(nextIds: string[], move: SortableMove): void;   // 只在释放/按键/按钮确认时调用
  disabled?: boolean;                           // 禁用或只读
  containerRef?: { readonly current: HTMLElement | null };  // 条目在别处承载时传入
  onAnnounce?(message: string): void;           // 提供后不渲染内置 aria-live
  announcements?: Partial<SortableAnnouncements>;
}
export function useSortable(options: UseSortableOptions): {
  containerRef: RefObject<HTMLDivElement | null>;
  containerProps: { "data-sortable-sorting": "" | undefined };
  controls(id: string): SortableItemControls;
  liveRegion: ReactNode;                         // onAnnounce 存在时为 null
};
export function SortableControls(props: { controls: SortableItemControls; label: string; buttons?: boolean }): JSX.Element;

export interface SortableListProps<T> extends Omit<UseSortableOptions, "ids" | "labelFor" | "containerRef"> {
  items: readonly T[];
  getId(item: T): string;
  getLabel(item: T): string;
  renderItem(item: T, controls: SortableItemControls): ReactNode;
  as?: "ul" | "ol" | "div";                      // 默认 "ul"
  className?: string;
  itemClassName?: string;
  "aria-label"?: string;
}
export function SortableList<T>(props: SortableListProps<T>): JSX.Element;
```

调用方式：`<SortableList items getId getLabel onReorder renderItem={(item, controls) => <>…<SortableControls controls={controls} label=… /></>} />`；条目要放在自己的容器里时用 `useSortable` + `controls(id)`，把 `itemProps` 展开到条目、`handleProps`/`moveUpProps`/`moveDownProps` 展开到按钮即可。展开 `handleProps` 后若要追加按键处理（例如首页的 Shift+方向键缩放），先调自己的处理，`event.defaultPrevented` 为假再调 `handleProps.onKeyDown`。

行为契约：

- 只在手柄上拖动。`pointerType === "mouse"`：按下后移动 ≥3px 即拾起，不移动则是普通点击。`touch`（或 `(pointer: coarse)` 的笔等）：按住 280ms 拾起，期间移动 >6px 取消拾起并释放指针捕获。
- 拾起后条目用 `translate` 跟手，其他条目按预计落点让位（`translate 120ms var(--ease-out)` 过渡）。真实顺序只在释放时通过 `onReorder` 提议，释放后用 FLIP（`220ms`、`easeOut`）滑到新位置。
- `Esc`（文档级捕获）、`pointercancel`、`lostpointercapture`、被禁用、卸载：立即回位并播报“已取消移动 X”。只跟随最初的 `pointerId`。
- 方向键（无修饰键）与上/下移按钮得到同一提议顺序；移动后焦点回到原控件（原按钮在端点被禁用时落到同条目另一个移动按钮，再不行落手柄），并 `scrollIntoView({block:"nearest"})`；位置播报延后 500ms，避免被焦点播报吞掉。
- `useMotionPolicy().reduced`：没有让位过渡、没有 FLIP，直接终态；拾起项仍跟随指针（直接操纵）。
- 靠近滚动容器上/下缘时 rAF 自动滚动，并重新计算落点。

### 样式类名与属性（`sortable.css`，`components` 层）

`.hu-sortable-list`、`.hu-sortable-item`、`.hu-sortable-controls`、`.hu-sortable-live`（视觉隐藏的 `aria-live="polite"`）；属性钩子 `[data-sortable-id]`、`[data-sortable-lifted]`、`[data-sortable-sorting]`、`[data-sortable-handle]`（`cursor: grab; touch-action: none; user-select: none`，含 `-webkit-` 前缀）、`[data-sortable-move]`。拾起项样式：`scale: 1.02`、`--shadow-popover`、`--accent` 描边、`z-index: 2`、`pointer-events: none`。无颜色字面量。

### 翻卡（`DashboardCatalog.tsx` / `dashboard.css`，不导出）

`CatalogCard`：`article.hu-dashboard-catalog-card[data-flipped][data-reduced]` → `.hu-dashboard-flip`（perspective 800px）→ `.hu-dashboard-flip-inner`（`preserve-3d`，`transition: transform var(--motion-move) var(--ease-out)`，仅在非减少动效时设置）→ 两个 `.hu-card.hu-dashboard-flip-face`（背面另有 `.hu-dashboard-flip-back`）。触发器 `button.hu-dashboard-flip-trigger`（文字“参数”，`aria-label="查看 {标题} 的参数"`，`aria-pressed`）与添加/恢复按钮同在 `footer.hu-dashboard-catalog-actions`，位于两个面之外：焦点位置不随翻转变化，两面的生产操作始终可达。隐藏面 `inert` + `aria-hidden="true"`。背面：来源、推荐尺寸、可用性（不可用时带原因）。减少动效：`transform: none`，隐藏面 `visibility: hidden`，不旋转。连按即从当前角度反向（CSS transition 自带）。

## 4. 已运行的定向单测（每次一个文件，均经 `flock …/verify.lock`）

| 文件 | 结果 |
| --- | --- |
| `packages/ui/test/sortable-list.test.tsx` | 13/13 通过 |
| `packages/workbench/test/dashboard-grid-sort.test.tsx` | 4/4 通过 |
| `packages/workbench/test/dashboard-catalog.test.tsx` | 7/7 通过 |
| `packages/workbench/test/dashboard-draft.test.tsx` | 4/4 通过 |
| `packages/workbench/test/dashboard-layout.test.ts` | 6/6 通过 |

覆盖：280ms 前后拾起边界；按住期间滑动取消并释放捕获；轻微抖动不取消；鼠标阈值；上/下拖让位与释放顺序；Esc、pointercancel、lostpointercapture 回位且迟到的 pointerup 无写入；第二指针忽略；方向键（Shift 不触发、端点不动）；按钮与端点禁用、焦点转移；500ms 后播报；减少动效无过渡/无 FLIP；正常动效 FLIP 关键帧；禁用/拖动中被禁用；首页单列：RGL 容器内卡片节点保持同一个、键盘/按钮/指针同序、Esc 不写草稿、宽屏与未编辑不接管；目录翻卡、焦点稳定、aria/inert、快速连按、插件不可用仍可读、翻面后添加/恢复可达、减少动效；草稿取消恢复、保存失败保留草稿并提示、重试沿用同一次写入标识、改动后重试只提交当前草稿、成功后重开按实例 ID 读回同序、无法确认保存结果时不重复提交。

另外做了范围较小的静态检查（均只含本次文件或只读扫描，一次一项，经同一把锁）：`tsc --noEmit` 分别跑了 `packages/ui` 与 `packages/workbench` 两个包（均无错误，没有跑全仓）；对本次改动的 11 个文件跑 `oxlint`（无输出）；`stylelint` 跑 `sortable.css`、`dashboard.css`（无输出）；`check-ui-colors`、`check-css-layers`、`check-css-classes`、`check-css-ownership`、`check-css-duplicates` 均通过（`check-css-classes` 首次发现 `hu-dashboard-flip-trigger` 未定义，补样式后通过）。如果这不符合“实施者不得运行类型检查/lint”的口径，请以 Lead 重跑为准。

## 5. 未运行的验证

- **E2E（只写未跑）**：`tests/e2e/workflows/dashboard-appearance-package.spec.ts` → 用例 `候选看板：卡片目录翻卡与单列长按排序、取消、保存失败重试和重开读回`。需 `HUHU_DASHBOARD_APPEARANCE_ACCEPTANCE=1`，建议 `pnpm e2e tests/e2e/workflows/dashboard-appearance-package.spec.ts -g '卡片目录翻卡与单列长按排序'`。该用例覆盖：键盘翻卡与 Space/Enter、连按反向、背面文案、减少动效下 `transform: none`；窗口 800px + 缩放 1.5 进入单列；键盘与按钮调序；鼠标拖动及 Esc 回位；CDP 触摸：100ms 内滑动取消、长按后 touchCancel 回位、长按拖动；取消编辑恢复；首次保存失败（草稿保留、不写文件）、重试成功且两次提交的顺序相同；重载后与再次进入编辑顺序一致。已知不确定处：CDP 触摸坐标在 Electron 页面缩放下的表现、拖动落点依赖各卡片实际高度（断言写成相对顺序以降低脆弱性），首次运行可能需要调整。
- 已有用例可能受影响，建议 Lead 在验收时顺带跑：`tests/e2e/workflows/acceptance.spec.ts` 的 `首页看板：窄屏调整顺序时保留草稿，保存后在宽屏重开使用同一布局`（依赖卡片 DOM 节点不变与播报文案）；`tests/e2e/workflows/workbench-baseline.spec.ts` 中打开“添加卡片”目录的用例（依赖 `推荐尺寸 3 × 2` 与按钮名）；`tests/e2e/workflows/dashboard-appearance-package.spec.ts` 原有用例。
- 未运行：全量 vitest、全仓 typecheck/lint、`pnpm knip`、构建/打包/安装包检查、视觉截图取证与 `visual:compare`、性能 trace、真实触屏设备/操作系统读屏、Windows 与 macOS 三平台验证（发布仍需 CI 三平台）。

## 6. 复用来源（供复用台账）

首页行为参考已确认的 v2 原型 `prototype/dashboard.js` 的 `initBoard / bindGrip / moveWidget` 与 `views.css` 的 `.flip / .face`（同仓库，无外部固定提交需登记）。让位、FLIP、Esc、焦点与播报细则按下方 Modern Web Guidance 的 `drag-and-drop`、`dynamic-sort` 指南。

### Modern Web Guidance

- **`drag-and-drop`**: 我只让手柄接受拖动并设置 `touch-action: none`，捕获指针且只跟随最初的 `pointerId`，落点用布局矩形的中线而不是 `event.target` 计算，`Esc` 回位，拖动中靠边自动滚动，键盘同时提供方向键与可见的上/下移按钮（"Scope `touch-action: none` to the handle only"、"Find the destination from layout, not `event.target`"）。未采用 `moveBefore()`：真实顺序由 React 的 key 重排，卡片节点保持同一个（单测断言）；按指南的回退，移动后显式把焦点放回原控件，位置播报延后 500ms（"It blurs focused descendants. Explicitly call `.focus()`"）。
- **`dynamic-sort`**: 重排只移动已有节点，不重建；位置变化只用一个视觉隐藏的 `aria-live` 区域（或首页自己的状态区）播报一次，而不是把 `aria-live` 放在列表上（"DO NOT put `aria-live` on the list"）。动画用 FLIP 而非 View Transition，避免 Firefox/Safari 的元素级转场缺口，也不阻塞整页指针事件；减少动效下直接终态。
- **`motion`**: 让位与 FLIP 只动 `translate`（合成器属性），翻卡只动 `transform`（"Prefer to animate `opacity` and `transform` (including individual transform properties, e.g. `translate`"）。减少动效没有改用全局 `animation-duration: 0.01ms`，而是按 Huhu 已有的 `useMotionPolicy`（系统偏好优先于工作台设置）逐处关闭翻转与让位，终态与焦点不变（"Keep the final state"）。
- 检索了 `interactive-content-in-3d-scenes`，其内容是需项目显式开启的 volatile 特性（canvas-html），与本票的 CSS `preserve-3d` 翻卡无关，未应用。
- 版本说明：`search` 提示有新版 SKILL（2026_11_26-0b45137d），本次按仓库内的 2026_11_16-268fb9ea 执行。Electron 捆绑 Chromium 152，上述全部特性均为 Baseline Widely available 或 Chromium 已支持；独立 Web 端的 `translate`、`inert`、`backface-visibility`、指针事件同样在 Baseline 内。


---
## Lead 阶段核验（2026-12-02 13:39）
- 清单决定：`task01.md` 阶段实施验收通过（`30fdb57e`，5 个单测文件 34 通过、CSS 规则核验通过），待阶段一整合候选实机跑通 E2E 与截图验收后再回填 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/05-home.md`。
- 后续安排：继续在同一终端 `t25x` 派发 `task02.md`（`mo07` 邮箱三步接入与 `StepFlow` 原语）。
