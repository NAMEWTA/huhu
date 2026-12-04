# Report 03：mo03 — 收件箱操作（05/07/13）：居中弹窗动效、删除确认与 SwipeActionRow

## 1. 任务身份核对
- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端地址：`t25w`（`claude-mo-shell`）
- 派发单：`t25w/task03.md`（承接 `task02.md` / `7308c2ae`）
- 代码工作目录：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`，分支 `feat/wave-motion`
- 提交：`48e3c8452f7237d9c5482eaa2c878433f4aa7056`（`48e3c845`，父提交 `7308c2ae`，单一干净 commit，工作树无遗留改动）
- 未派发任何子 Agent；只改了 `packages/ui`（`Dialog.tsx`、`overlays.css`、新增 `SwipeActionRow.tsx`/`swipe-row.css`、`index.ts`、`styles/index.css`）、`packages/workbench/src/resources/SystemDeleteDialog.tsx`（及其单测）、`plugins/inbox`、两个指定 E2E spec；未碰 `SortableList`/`StepFlow`/`CollapsibleHeader`、`plugins/mail|notes|tasks/*`、`.agents/dev/changes/`。

## 2. 执行状态：已完成（代码 + 定向单测 + 静态检查 + E2E spec 已写，E2E 未跑）
- **共享 Dialog / FormDialog（05）**：居中原生 `<dialog>`。进入 `scale(.96)+opacity .5 → none/1`，180ms `--ease-out`；退出 `scale(.98)+opacity .1`，144ms `--ease-in-out`，`fill: forwards`，动画结束后才 `dialog.close()`、移除 `data-closing`、还原触发元素焦点，最后调用 `onClosed`。遮罩（`::backdrop`）同步淡入淡出，退出期间 `pointer-events: none`。`busy` 时 Esc / 关闭按钮 / 遮罩 / 重复请求全部忽略；退出中的再次关闭请求被忽略；退出中重新打开会取消退出动画。减少动效（含播放途中偏好翻转）直达终态，卸载时同步关闭原生 dialog 并还原焦点。`FormDialog` 不改一行，继承同样行为。
- **SystemDeleteDialog（07，B2）**：调用接口没有变化。经 Dialog 获得居中动画；内部 `open` 状态 + `onClosed`，所以取消/成功都先播退出再通知调用方。初始焦点在「取消」，遮罩不关闭，Esc/取消保留记录且不写入；`confirm-permanent` 后提示「此操作无法撤销」并把焦点放回「取消」，用户再点「永久删除」才带令牌写入；逐条按实际 `removed` 回执调 `onRemoved`；失败保留对象、显示可读错误并可重试，按实际版本拒绝。这些行为原本大部分已存在，本票补了单测证明。
- **SwipeActionRow（13）**：新原语，签名与类名见 §3。触屏/粗指针左滑只露出红色「删除 <名称>」按钮，从不自行删除，滑回关闭；鼠标拖动不触发；纵向滚动优先（浏览器原生 scroll-snap + `touch-action: pan-x pan-y`）；滑动之后的 click 被吞掉；同一文档同时只有一行展开；所有设备都有可见、键盘可达的「…」入口（`aria-expanded`），键盘展开后焦点交给删除按钮；可选右滑 `swipeRight`（Q4 方案 A）只在触屏，超过阈值松手触发一次并回弹；`collapsing` 回执后行高缓动到 0 再回调 `onCollapsed`，减少动效立即回调。
- **收件箱接入**：
  - 「新建」与「筛选」都是居中 Dialog/FormDialog（宽窄屏相同），初始焦点在首个字段。
  - 新建草稿（标题/来源/正文）在关闭、Esc、遮罩时保留，重开恢复；空标题显示「请输入标题」并聚焦标题、不写入；写入失败保留草稿与错误并可重试；成功后草稿清空、新增一条、计数更新；只读 Vault 禁用新建、快速捕获、行删除。
  - 筛选只在「应用筛选」后生效，取消/Esc 丢弃；有来源筛选时列表头出现可清除的芯片，无匹配显示「没有匹配的内容」并保留「筛选」入口与「清除筛选」。
  - 每行用 `SwipeActionRow` + `SystemDeleteDialog`（`inbox.delete`，带 `expectedVersion`）；只有收到实际 `removed` 回执的行才折叠，计数与详情随即更新（被删的选中项清除选择）；拒收 → 二次确认 → 确认后才折叠；失败/取消行保持不动；折叠结束后焦点落同组相邻行（不落到 body）。
- 按「不做兼容」处理：收件箱原先的内联来源 `Select`、直接 `setDialog` 打开路径被替换为 `openDialog`/筛选弹窗；没有旧入口的残留。

### 设计取舍（请 Lead 知悉）
1. **退出动画要求宿主保持挂载。** 条件挂载的调用方（SystemDeleteDialog）自带 `open` + `onClosed`；收件箱的新建/筛选用 `useRetainedValue` 保留到退出结束。收件箱里的「转换」「撤销」对话框仍是条件挂载，只有进入动画、没有退出动画（本票范围外，未改）。
2. **左滑用原生 scroll-snap 而不是指针事件手势**：与原型已确认的做法一致，纵向滚动、惯性和无障碍交给浏览器；「…」按钮与滑动共用同一滚动位置，所以状态不会分叉。粗指针（`any-pointer: coarse`）才开启横向滚动，鼠标不会拖动。
3. 右滑区域宽度 = round(threshold × 1.4)，初始 `scrollLeft` 等于该宽度；在 `touchend`/`touchcancel` 判断是否越过阈值（`touchend` 才触发，不在滚动途中触发）。
4. 新建弹窗的遮罩点击会关闭（保留草稿）；编辑弹窗与删除弹窗遮罩不关闭，避免误丢改动。
5. `.hu-knowledge-root .hu-resource-head .hu-icon-btn[data-active]` 是筛选激活时的 accent 样式，放在 `plugins/inbox/src/ui/inbox.css`（`@layer modules`）。

## 3. 契约与签名

### Dialog 增量契约（`packages/ui/src/components/Dialog.tsx`，其余既有 props 不变、向后兼容）
```ts
export interface DialogProps {
  // …既有 props 全部保留…
  /** 提交/写入进行中：Esc、关闭按钮、遮罩、重复关闭请求一律忽略；关闭按钮 disabled，dialog 带 aria-busy="true"。 */
  busy?: boolean;
  /** 退出动画结束、原生 dialog 已 close() 且焦点已还原之后调用一次。条件挂载的调用方应在这里卸载。 */
  onClosed?(): void;
}
```
- 进入：`[{opacity:.5, transform:"scale(0.96)"}, {opacity:1, transform:"none"}]`，`MOTION_TOKENS.enter`(180ms)、`easeOut`；遮罩 `pseudoElement:"::backdrop"`，`[{opacity:0},{opacity:1}]`。
- 退出：`[{opacity:1, transform:"none"}, {opacity:.1, transform:"scale(0.98)"}]`，`MOTION_TOKENS.exit`(144ms)、`easeInOut`、`fill:"forwards"`；退出期间根节点带 `data-closing`（`overlays.css`: `dialog.hu-modal[data-closing]{pointer-events:none}`）。
- `overlays.css` 另加 `overscroll-behavior: contain`（`::backdrop` 与 `:modal`）。
- 初始焦点：`initialFocusRef` 优先，否则 `.hu-modal-body` 里第一个可聚焦字段。

### SystemDeleteDialog 核对结果
- Props（`capability`、`entries`、`onClose`、`beforeDelete`、`onRemoved`、`description`、`testId`、`confirmTestId`）一字未改；内部新增 `open` 状态并把 `onClose` 接到 `Dialog.onClosed`（退出动画后才通知调用方）。
- 单测 9 项全部通过，覆盖：按钮顺序、初始焦点取消、对象与路径可见、遮罩不关闭/Esc 与取消不写入、取消在退出动画后才通知、忙碌时全部入口不重入且回执后只关闭一次并逐条 `removed`、失败可读错误+重试、拒收后焦点回取消并按令牌二次确认、拒收后取消不回报 `removed`。

### SwipeActionRow（`packages/ui/src/components/SwipeActionRow.tsx`，从 `@huhu/ui` 导出）
```ts
export interface SwipeRightAction {
  /** 右滑面板上显示的文字，例如「完成」。 */
  label: string;
  /** 面板要被拉出多少 px 才算越过阈值，默认 90。 */
  threshold?: number;
  /** 越过阈值松手时触发一次，行自行回弹。 */
  onTrigger(): void;
}

export interface SwipeActionRowProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children" | "onSubmit"> {
  /** 行内容（主控件放这里；滑动时被推开的就是它）。 */
  children: React.ReactNode;
  /** 对象名称：露出的按钮读作「删除 <label>」，「…」按钮读作「<label>的操作」。 */
  label: string;
  /** 用户按下露出的删除按钮：只请求确认，行绝不自己删除。invoker 是被按下的按钮，用于对话框焦点回落。 */
  onDelete(invoker: HTMLElement): void;
  /** 删除不可用（只读 Vault / 缺权限）：按钮仍可见但不可按。 */
  disabled?: boolean;
  disabledReason?: string;
  /** 可选右滑（仅触屏/粗指针）；缺省则关闭。 */
  swipeRight?: SwipeRightAction;
  /** 仅在删除回执为 removed 之后置 true：行高缓动到 0，然后调用一次 onCollapsed。 */
  collapsing?: boolean;
  onCollapsed?(): void;
  testId?: string;
}
export function SwipeActionRow(props: SwipeActionRowProps): JSX.Element;
```
- 调用约定：被删除的行在 `removed` 回执后才设 `collapsing`，并在 `onCollapsed` 里把它真正从数据里移除；折叠期间调用方应让该行继续渲染（Inbox 用 `gone` 快照保持渲染并让计数立即排除）。折叠 150–220ms 范围用 exit 令牌（144ms，`--ease-in-out`，`fill: forwards`）。
- 同一时刻只有一行展开（模块级登记 + 文档 `pointerdown` 在行外关闭）。
- CSS 类名（`styles/components/swipe-row.css`，`@layer components`，已在 `styles/index.css` 导入）：
  - `.hu-swipe-row`（状态属性 `[data-open]`、`[data-collapsing]`）
  - `.hu-swipe-row-scroller`（CSS 变量 `--hu-swipe-lead`；`any-pointer: coarse` 时才 `overflow-x: auto`）
  - `.hu-swipe-row-face`（行面；`flex: 0 0 100%`）、`.hu-swipe-row-content`、`.hu-swipe-row-more`（「…」按钮，同时带 `.hu-icon-btn`）
  - `.hu-swipe-row-delete`（红色，`--danger`/`--danger-fg`，96px）、`.hu-swipe-row-delete-label`、`.hu-swipe-row-delete-name`
  - `.hu-swipe-row-lead`（仅 `swipeRight` 时渲染，`--success`/`--accent-fg`，`aria-hidden`）
- 业务样式只通过 `className` 挂自己的类，不要在插件 CSS 里选 `.hu-swipe-row*`。

## 4. 已运行的验证
所有命令均在 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 下串行运行，每次一个测试文件；运行前 `MemAvailable` ≈ 23 GiB，根卷 49%。

| 测试文件 | 结果 |
|---|---|
| `packages/ui/test/dialog-motion.test.tsx` | 11 通过 |
| `packages/ui/test/swipe-action-row.test.tsx` | 15 通过 |
| `packages/workbench/test/system-delete-dialog.test.tsx` | 9 通过 |
| `plugins/inbox/test/inbox-actions.test.tsx` | 10 通过 |
| `plugins/inbox/test/inbox-navigation.test.tsx` | 11 通过（mock 改为 `readOnly: false`） |

覆盖要点：Dialog 动画帧/时长/缓动、退出后才 close 与焦点还原、busy 与退出中防重入、减少动效与播放中翻转、卸载；SwipeActionRow 的「…」键盘入口、只露出不删除、禁用、滑动后点击被吞、单行展开、右滑阈值触发与回弹、折叠回调与减少动效；Inbox 的新建居中/焦点/空标题、三种关闭方式保留草稿、失败保留+重试仅一条、只读禁用、筛选应用/取消/Esc/空状态/清除、行删除取消保留、回执后计数与详情立即更新并折叠、折叠后卸载、减少动效立即消失且焦点不落 body。

静态检查 / 单包类型检查：
- `oxfmt`（packages/ui、plugins/inbox、workbench 相关文件、2 个 spec）已格式化；`oxlint -c oxlint.json`：0 警告 0 错误。
- `stylelint`（swipe-row.css、overlays.css、styles/index.css、inbox.css）：通过。
- `scripts/check-ui-colors|check-css-layers|check-css-classes|check-css-ownership|check-css-duplicates`：全部通过。
- `pnpm --filter @huhu/ui typecheck`：0 错误（中途修过一次测试里 `exactOptionalPropertyTypes` 的 `initialFocusRef`/`onClosed` 传值）。
- `pnpm --filter @huhu/workbench typecheck`：除既有 vendor 噪声外 0 错误。
- `pnpm --filter @huhu/plugin-inbox typecheck`：除既有 vendor（cordis/cosmokit）基线外，inbox 与 ui 范围内 0 错误。

## 5. 未运行的验证（不得记为通过）
- **Playwright E2E 一个都没跑**（按任务约束只写不跑），由 Lead 在整合候选上执行：
  - `tests/e2e/knowledge/system-deletion.spec.ts`
    - `MO03 收件箱行删除：初始焦点在取消，遮罩与 Esc 保留记录，回执后只有该行折叠，计数与列表一致`
    - `MO03 收件箱行删除：系统拒收后焦点回到取消，取消保留记录，二次确认永久删除后才折叠`（用 `shell.trashItem` 抛错模拟拒收，与 `vault-commit.spec.ts` F04 同法）
    - `MO03 收件箱行删除：对象版本已变化时保留对象与记录，显示可读错误`
  - `tests/e2e/knowledge/compact-inbox.spec.ts`
    - `MO03 收件箱新建弹窗（宽屏）：居中、焦点在标题，关闭保留草稿，空标题报错，写入后草稿清空`
    - `MO03 收件箱新建弹窗（窄屏）：同上`
    - `MO03 收件箱筛选弹窗：应用才生效，取消与 Esc 丢弃，无匹配时显示空状态并保留筛选入口`
    - `MO03 收件箱行的 … 入口在键盘上可达，Enter 展开并把焦点交给删除按钮，Esc 不触发删除`
  - 建议执行：`pnpm e2e tests/e2e/knowledge/system-deletion.spec.ts -g 'MO03'` 与 `pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'MO03'`。另请带跑 `tests/e2e/workflows/workbench-baseline.spec.ts`（快速捕获 Esc/焦点，约 218、255、785 行）与 `workbench-pages.spec.ts:167`（UX06 快速捕获），因为「快速捕获」弹窗现在有退出动画和草稿保留。
- **触屏左滑 / 右滑的真机或触摸模拟验证没有做**：E2E 里只覆盖了「…」入口；真实触摸手势（滑动露出、纵向滚动优先、滑动后点击被吞、右滑触发）只有 jsdom 单测，需要 Lead 在触屏或 Chromium 触摸模拟下确认。
- 真实 Electron 里的视觉截图、动画观感、居中位置、折叠曲线：未做。
- 构建、打包、全仓 typecheck/lint、`pnpm knip`：未运行（任务禁止）。
- `scripts/css-duplicates-baseline.json` 的过期登记仍如 report02 所述，未改。
- `packages/workbench/test/system-delete-dialog.test.tsx` 引用了 `../../ui/test/fake-animate.js`（跨包测试辅助）；单包 typecheck 与 vitest 都通过，如 Lead 想避免跨包引用，可把 `fake-animate.ts` 移到共享测试目录。

### Modern Web Guidance
按 `zh-modern-web-guidance` 的 `search` → `retrieve` 流程检索并落地：
- **animate-to-from-top-layer / dialog**：保留原生 `<dialog>` + `showModal()`（焦点陷阱、Esc → `cancel` 事件、inert 背景由浏览器负责）；`overscroll-behavior: contain` 防止滚动穿透。指南推荐的 CSS `@starting-style` + `transition-behavior: allow-discrete` 在 Electron 当前 Chromium 可用，但本仓库的动效统一走 WAAPI + `MOTION_TOKENS` 并要求「动画结束后才 close()」和可测试的减少动效翻转，所以进入/退出用 `Element.animate`（含 `pseudoElement: "::backdrop"`），没有用 CSS 过渡。
- **animate-element-entry-exit**：退出用 `fill: forwards` 保持终态直到真正移除；动画取消/重开时清理；减少动效直达终态。
- **swipe-to-reveal**：行用 scroll-snap（`scroll-snap-type: x mandatory`，面与操作区分别 snap start/end），`touch-action: pan-x pan-y` 让纵向滚动优先；「…」触发按钮带 `aria-expanded`；收起时操作按钮 `tabindex=-1` + `aria-hidden`，展开后才进入 Tab 顺序；`scrollend` 判定落点，程序化滚动期间忽略。仅在 `@media (any-pointer: coarse)` 下开启横向滚动，鼠标拖动不触发。
- **swipe-to-remove**：滑动只露出破坏性按钮，删除永远是第二步的显式点击并走确认；折叠后再移除节点，避免列表瞬间跳动；减少动效立即移除。
- 颜色、间距沿用 token（`--danger`、`--danger-fg`、`--success`），`check-ui-colors` 通过。


---
## Lead 阶段核验（2026-12-02 14:35）
- 清单决定：`task03.md` 阶段实施验收通过（`48e3c845`，5 个单测文件 56 通过、静态检查全绿），待独立审查与阶段一整合候选实机跑通 E2E 与截图验收后再回填 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/03-inbox-actions.md`。
- 后续安排：派发独立 Codex 审查 `feat/wave-motion`（`t25y/task02.md`），同时在 `t25w` 继续派发 `task04.md`（`mo06` 初次使用导览）。
