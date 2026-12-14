# Report 01：mo01 — 工作台外壳转场、抽屉、搜索与 packages/ui 核心原语

## 1. 任务身份核对
- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端地址：`t25w`（`claude-mo-shell`）　派发单：`task01.md`
- 工作目录：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`　分支：`feat/wave-motion`
- 最终 commit：`786366ba7918b529f87545d211657540b20a0b3f`（`feat(shell): 工作台外壳交叉渐变、图标展开、导航抽屉与顶栏展开搜索`，基于 `af60d6a8`，一个干净提交，提交后工作区无改动）
- 未派发子 Agent；本任务没有留下进程、worktree 或终端（验证均经 `flock …/verify.lock`，每次一个测试文件）。

## 2. 执行状态
**done**（代码与单测完成并提交）。E2E 只写未跑；真实窗口里的几何、层叠与动效观感**尚未目测**，见第 5 节。

## 3. 导出的 `packages/ui` 原语（均从 `@huhu/ui` 导出）

### 令牌
```css
--motion-peer: 200ms;            /* packages/ui/src/styles/tokens.css */
```
```ts
MOTION_TOKENS.peer === 200       /* packages/ui/src/components/motion.tsx */
```

### `CrossfadeSwitch`（`components/CrossfadeSwitch.tsx`，03 同级切换 + 04 图标展开）
```ts
export type CrossfadeMode = "peer" | "zoom" | "instant";
/** 视口（client）坐标，触发器中心。原语自己换算成相对工作区的坐标。 */
export interface CrossfadeOrigin { x: number; y: number }
export interface CrossfadePane { key: string; node: React.ReactNode }

export interface CrossfadeSwitchProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  activeKey: string | null;
  /** 当前希望挂载的窗格。不是 activeKey 的窗格保持挂载但 hidden + inert（编辑器等有状态窗格靠它存活）；
   *  从列表里移除的窗格在离场期间保留最后一次的 node，动画结束后卸载。 */
  panes: readonly CrossfadePane[];
  mode?: CrossfadeMode;                 // 默认 "peer"
  origin?: CrossfadeOrigin | null;      // zoom 用；缺失、非有限数或工作区无尺寸时回退 peer
  paneClassName?: string;
}
export function CrossfadeSwitch(props: CrossfadeSwitchProps): JSX.Element;
```
- 渲染 `div.hu-crossfade`（透传 `className/role/aria-*`），每个窗格是 `div.hu-crossfade-pane[data-pane][data-layer="active|leaving|hidden"]`；过渡期间根上有 `data-transition="peer|zoom"`。
- peer：新旧层同一 200ms、`linear`、opacity 同时进出。zoom：新层 `scale(.055)/opacity .12 → 1`，220ms `--ease-out`，`transform-origin` = 触发器中心 − 工作区左上角；旧层同时淡出。
- 新层在触发那次 render 就已提交并可交互（B5：不等待懒加载代码）；离场层同次 render 起 `inert` + `aria-hidden="true"`。
- 连续切换：旧动画立即 `cancel()`，最多一个离场层，只有最新意图；完成回调按 token 只清理自己。
- `useMotionPolicy().reduced`（含播放途中翻转）：取消动画，直达终态；`mode="instant"`、无 `Element.animate` 的环境同样直达终态。

### `SlideDrawer`（`components/SlideDrawer.tsx`，06；SSH 侧栏抽屉与通知中心复用）
```ts
export interface SlideDrawerProps {
  open: boolean;
  /** Esc、遮罩、关闭按钮，或另一个抽屉要占屏时的关闭请求；由所有者把 open 设为 false。 */
  onClose(): void;
  /** 滑出结束且原生 dialog 已关闭后调用一次；要把焦点交给目的地时在这里做。 */
  onClosed?(): void;
  title: string;
  description?: string;
  side?: "left" | "right";                       // 默认 "left"
  children: ReactNode;
  footer?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>; // 缺省：[data-autofocus]，再缺省为浏览器默认（关闭按钮）
  returnFocusRef?: RefObject<HTMLElement | null>;  // 缺省：打开时的 activeElement
  busy?: boolean;                                  // true 时 Esc/遮罩/关闭按钮全部忽略
  className?: string;
  testId?: string;
  closeLabel?: string;                             // 默认 "关闭"
}
export function SlideDrawer(props: SlideDrawerProps): JSX.Element | null;
```
- 原生 `<dialog>` + `showModal()`：背景惰性、焦点陷阱由浏览器提供；Esc 走 `cancel` 事件 → `onClose`（输入法合成中的 Esc 不处理）；遮罩需 pointerdown+pointerup 都落在抽屉矩形外才关闭。
- 进入 `translateX(∓100%)→none`，`--motion-enter` 180ms `--ease-out`；离开反向，`--motion-exit` 144ms `--ease-in-out`，动画结束才 `close()`；遮罩另有 CSS 淡入/淡出，仅在无减少动效偏好时启用。
- 减少动效（含滑出途中翻转）：立刻 `finish()`，直达终态。滑出途中再次 `open`：取消离场，不触发 `onClosed`。
- **同屏互斥由原语内的模块级注册表保证**：一个抽屉打开时，对其余已打开的抽屉调用其 `onClose`（忙碌的除外）。
- CSS 类：`.hu-slide-drawer`（`[data-side]`、`[data-closing]`）、`-head/-body/-footer`，在 `overlays.css`。

### 外壳侧新增的公共面（供后续票调用）
```ts
// @huhu/workbench
interface AppShellProps { …; search?: ReactNode; onOpenTour?(): void }   // onOpenTour 提供后抽屉底部才出现「工作台导览」（data-testid="drawer-tour"）
interface NavigationOrigin { x: number; y: number }
interface UiState { navigationOrigin: NavigationOrigin | null; … }
openModule(id, request?: { onOpen?(): void; origin?: NavigationOrigin; isCurrent?(): boolean; guardCurrent?: boolean })
// 只带 origin（无 onOpen）再点当前模块，仍是切换侧栏；带 origin 且真正切换时写入 navigationOrigin，其余入口（标签、命令、深链、closeTabs）写 null。
```

## 4. 已运行的定向单测（每次一个文件，均经 `flock /home/wta/projects/huhu/temp/dev/verify.lock`）
| 文件 | 结果 |
| --- | --- |
| `packages/ui/test/crossfade-switch.test.tsx` | 9/9 通过：03 双层 200ms linear 与 inert/aria-hidden、连续三次只留最后意图并取消旧动画、减少动效直达终态、播放中偏好翻转、instant、04 原点换算（220ms ease-out）与无来源回退 peer、保留窗格状态不丢 |
| `packages/ui/test/slide-drawer.test.tsx` | 9/9 通过：左右进入动画、初始焦点、Esc→onClose→滑出→关闭→焦点恢复→onClosed、遮罩/关闭按钮/busy、IME Esc、减少动效、滑出中翻转、滑出中重开、同屏互斥 |
| `packages/workbench/test/ui-store.test.ts` | 10/10 通过（新增 04 来源只随真实切换落库、仅带坐标再点当前模块仍切侧栏、守卫拒绝/异步放行） |
| `packages/workbench/test/command-palette-search.test.tsx` | 8/8 通过：放大镜原位展开并聚焦、Mod+K 开合与焦点恢复、模态/编辑器链接快捷键下忽略、IME 回车与 Esc、↑↓ Enter 打开、外部点击/失焦清理、旧查询与旧 Vault 响应被丢弃（含 abort）、关闭后迟到响应不出现、命中项交给 onOpenResult |
| `packages/workbench/test/app-shell-motion.test.tsx` | 9/9 通过：03 标签同级切换、连续三次、04 图标原点各不相同、键盘激活取按钮中心、无来源回 peer、守卫拒绝无转场、Notes 挂载保留、06 抽屉列表/aria-current/Esc 焦点恢复、选择目的地后焦点落到目标标签、导览入口、导航打开时收起搜索 |
| `packages/workbench/test/shortcuts.test.ts` | 2/2 通过（它读取 CommandPalette 源码核对 Mod+K 实现） |

类型检查（各一个包）：`@huhu/ui`、`@huhu/workbench` 均通过。`@huhu/desktop` 的 `tsc` 在 `vendor/*` 报错（未先 `build:types`，与本改动无关），`src`/`packages`/`plugins` 路径下零错误。`oxfmt` 已格式化改动文件；`oxlint` 仅对改动文件运行，无告警。

## 5. 未运行的验证项
- **E2E 全部未跑**（只写）。需 Lead 运行：
  - `tests/e2e/shell.spec.ts`
    - `08 展开搜索：放大镜在原位向左展开并聚焦，Esc 与外部点击干净收起，输入法合成保护回车和退出，窄窗不溢出`
    - `08 Notes 编辑态：选区内 Mod+K 编辑链接，编辑器外与源码里打开顶栏搜索，Esc 后文档与保存内容不变`
    - `03/04 转场：标签 200ms 双层交叉渐变，功能图标从各自实际中心展开，连续切换只留最后意图，减少动效直达终态`
    - `06 工作台导航抽屉：左缘进入并标记当前页，Esc 与遮罩收起并恢复焦点，选择目的地后焦点交给目标模块，原生菜单独立存在`
    - 既有 `命令面板：Ctrl+K 打开，搜索并跳转模块，Esc 关闭；内容搜索命中笔记`（`command-palette`/`palette-item` 测试 id 与输入框标签保持不变，预期仍通过）
  - `tests/e2e/workflows/web-share.spec.ts`：把原「搜索与命令」对话框断言换成展开搜索 + Mod+K 开合 + 抽屉（Web 无 `app-menu-button`）；沿用其所在的大用例，用例名未变。
- **未目测**：展开搜索几何（右缘对齐放大镜、`cqi` 宽度、不越过原生窗控、`-webkit-app-region` 命中）、标题栏 `z-index` 提升后与其他浮层的层叠、`.hu-crossfade-pane` 多一层包裹后各模块的布局、抽屉与遮罩观感。以上只有 CSS/几何假设，没有真实 Electron/浏览器截图或帧时间证据。
- 未运行：构建、打包、全仓 typecheck/lint、`pnpm knip`、`check-css-*` 脚本（新增类 `hu-crossfade*`、`hu-slide-drawer*` 定义在 ui 并只被 ui 使用；`shell-search*`、`shell-drawer-*` 定义并只被 workbench 使用）、视觉截图、性能协议（P95/长任务）。
- **预计会被本改动打破、但在本票硬性范围之外的既有 spec（我没有改，需 Lead 处理）**：
  - `tests/e2e/window-chrome.spec.ts` 约 135–138、416–417 行：按 `getByRole("dialog", { name: "命令面板" })` 断言；`nativeHits` 的 `drag/appMenu/…` 命中数也可能因顶栏新增导航按钮而变化。
  - `tests/e2e/workflows/workbench-baseline.spec.ts` F22（约 765–810 行）：期望命令面板是 `:modal` 且有「关闭」按钮。
  - `tests/e2e/knowledge/editor-link-shortcut.spec.ts`：多处 `getByRole("dialog", { name: "命令面板" })`。
  - `tests/e2e/a11y.spec.ts` 约 48–53 行（axe 面板上下文）与 `visual-audit/screenshots` 中打开搜索的状态截图。
  - 其余用 `getByTestId("command-palette")` + `getByRole("combobox")` / `palette-item` 的 spec（acceptance、viewers、knowledge/*、mail 等）预期不受影响。

## 6. 决策与偏差（供验收）
1. **范围外一处改动**：`apps/desktop/src/renderer/workbench.tsx` 把 `CommandPalette`/`WorkbenchCommandPalette` 从壳外挂载改为通过 `AppShell` 的 `search` 槽放入顶栏（不改则无法在 `EngineProvider` 内渲染顶栏搜索）。旧的壳外居中弹窗挂载已删除，没有兼容分支。
2. **旧弹窗直接替换**：`CommandPalette` 不再用 `Dialog`；仍由 `ui.paletteOpen` 持有展开状态，故「功能标签 +」、应用菜单 `palette`、网关按钮等调用 `setPaletteOpen(true)` 的入口无需改动。展开后根为 `role="search"`、`data-testid="command-palette"`。
3. **Mod+K**：存在任意 `dialog[open]`（含导航抽屉）时忽略，避免打开一个被惰性遮住的搜索；其余编辑器链接快捷键保护、IME 保护沿用。Esc/再点放大镜/Mod+K 收起时焦点回放大镜；点外部或失焦收起不抢焦点；执行命令后若无人接手焦点，回放大镜。
4. **抽屉选择目的地**：先收起抽屉，`onClosed` 里才 `openModule`（并 `focusOpenedModule`），与原型 `dismiss → go` 一致，也避开 `focusOpenedModule` 对 `dialog[open]` 的早退。打开抽屉会先收起展开中的搜索。「工作台导览」只在传入 `onOpenTour` 时渲染（避免一个没有动作的按钮）；mo06 传入回调即可。
5. **离场模块多挂载 ≤200ms**：非保留窗格在退场期间使用最后一次的 node 渲染（props 为旧值），动画后卸载；Notes 仍按原规则在首页/设置后保留挂载（改为 hidden 窗格，不再用 `display: contents/none` 包裹）。CSS 选择器 `.shell-page-surface > .hu-module-layout / .knowledge-container` 已改为经 `.hu-crossfade-pane`。
6. `navigationOrigin` 在被守卫拒绝的导航后保持上一次的值——只有 `activeKey` 真正变化时才被读取，所以无副作用；成功的非图标导航都会清为 null。
7. 标题栏 `.shell-window-titlebar` 增加 `position: relative; z-index: var(--z-palette)`，使展开的结果浮层不被模块区压住（见第 5 节未目测）。
8. 滑出抽屉的遮罩淡入淡出用 CSS，位移用 WAAPI（需要可取消/可 `finish()` 以处理偏好中途翻转）；未实现拖动手势（06 规格只要求遮罩、关闭按钮、Esc）。

### Modern Web Guidance
- **`dialog`**: 我让 `SlideDrawer` 用原生 `<dialog>` + `showModal()`，不自写 `role="dialog"`、焦点陷阱或 `inert` 切换；Esc 只经 `cancel` 转给所有者的 `open` 状态，并给抽屉与 `::backdrop` 都加了 `overscroll-behavior: contain` ("`::backdrop` is not a scroll container by default, so it would ignore overscroll-behavior")。
- **`navigation-drawer`**: 抽屉只作抽屉，所以选了 `<dialog>` 而非 popover 方案 ("**Only ever a drawer**: use a `<dialog>` element opened with `showModal()`")；本票没有要求滑动手势，故未采用 scroll-snap/IntersectionObserver 的拖拽实现，位移由 WAAPI 完成。
- **`animate-to-from-top-layer`**: 遮罩淡入淡出按 "Animating the Backdrop" 用 `::backdrop` 上的 CSS，并只放在 `prefers-reduced-motion: no-preference`（及非 `data-motion="reduced"`）里；抽屉位移没有用 `@starting-style`，因为需要在偏好中途翻转时 `finish()`，并保证滑出结束后才 `close()`，避免顶层元素被提前摘除 ("**MANDATORY**: Respect user preferences for reduced motion by applying transforms only inside `@media (prefers-reduced-motion: no-preference)`")。
- **`motion`**: 转场只动画 `opacity` 与 `transform`；展开搜索的 `clip-path` 只在无减少动效时播放，且焦点环画在不被裁剪的稳态元素上（动画结束即移除裁剪）；减少动效时所有原语直达终态 ("**Keep the final state**: When you turn off an animation, make sure the element still ends in its final state")。
- **`ime-safe-enter-submit`**: 搜索框的 Enter/Esc 处理先判 `isComposing`，并保留 `keyCode === 229` 作为 Safari 事件顺序问题的回退；抽屉的 Esc 同样让位于输入法 ("check the native `isComposing` property of the `KeyboardEvent` before submitting the content")。


---
## Lead 阶段核验（2026-12-02 13:32）
- 清单决定：`task01.md` 阶段实施验收通过（`786366ba`），待阶段一整合候选在 Linux 实机运行 E2E 与截图并排验收后再回填 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/01-shell.md`。
- 后续安排：已记录第 5 节指出的 4 处旧命令面板 E2E 断言调整清单，整合时统一更新；继续在同一终端 `t25w` 派发 `task02.md`（`mo02`）。
