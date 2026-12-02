# Report 05：集中修复 mo01–mo05/mo07 独立审查全部缺陷（16 项）

## 1. 任务身份核对
- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端地址：`t25w`（`claude-mo-shell`）
- 派发单：`t25w/task05.md`（来源：`t25y/report01.md` 7 项、`t25y/report02.md` 8 项 + 2 条非阻塞建议）
- 代码工作目录：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`，分支 `feat/wave-motion`（基于 `05de2f9f`，含已合入的 `feat/wave-motion-b`）
- 提交：`6b584f1b`（单一干净 commit，40 个文件，+1485/−160，工作树无遗留改动；提交信息以 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` 结尾）
- 未派发子 Agent；未改 `.agents/dev/changes/`；未跑构建、打包、全仓 lint/typecheck/knip、任何 E2E、视觉截图。

## 2. 执行状态：16 项全部完成（代码 + 回归单测 + 静态检查 + 单包 typecheck）；E2E 只改不跑

不兼容原则：被替换的实现一并删除，没有保留旧入口。例如 Notes 的 `detailKey/tileKey/awaitImageArrival/announceImageArrival` 原在 `image-handoff.ts`，现整体搬到 `@huhu/ui`，旧文件里只剩图片缓存。

## 3. 逐项对照

### 1. [P1] 退出期间不能再提交（Dialog / SystemDeleteDialog / 收集记录弹窗）
- 修复：`packages/ui/src/components/Dialog.tsx` 退出路径在设 `data-closing` 的同时给 `<dialog>` 加 `inert`，打开与 `finish` 时移除，所以 144ms 退出期间 Enter 不再触发表单默认提交。`packages/workbench/src/resources/SystemDeleteDialog.tsx` 的 `submit` 在 `active` 或 `!open` 时直接返回。`plugins/inbox/src/ui/InboxModule.tsx` 的编辑弹窗保存与筛选弹窗提交在 `!open` 时返回。
- 新增单测：`dialog-motion.test.tsx`（Esc 后 Enter 无提交、`inert` 随退出/重开变化）、`system-delete-dialog.test.tsx`（Esc 后 Enter 零写请求）、`inbox-actions.test.tsx`（Esc 后 Enter 零 `inbox.*` 写请求）。

### 2. [P2] 慢 `inbox.list` 刷新时已删除的行不回弹
- 修复：`InboxModule.tsx` 把业务上的“已删除”状态（`removedIds`）与行收起的 DOM 生命周期（`gone`）分开。`removedIds` 在 `onRemoved` 回执时加入，`all` 始终过滤它，直到 `inbox.list` 不再返回该 id 才放手，所以计数不回跳、也不会被宽屏默认选中逻辑重新选中。
- 新增单测：`inbox-actions.test.tsx` 的“列表刷新慢”用例（`holdList` 让列表迟迟不更新，断言行不回来、计数不变、不重新自动选中）。

### 3. [P2] MasterDetailPane 跨断点焦点不丢
- 修复：`MasterDetailPane.tsx` 在 ResizeObserver 触发断点切换时先记下焦点在哪一层（`handoff`），`[layout]` 布局副作用里取消在途动画、清掉 `moving`，然后交接：变窄且焦点在列表行 → 详情焦点目标；变宽且焦点在返回按钮/详情 → `data-detail-focus` 或打开它的那一行。
- 新增单测：`master-detail-pane.test.tsx`（变窄、变宽两个方向的焦点去向，且不残留动画）。

### 4. [P2] 窄屏返回后重开同一条恢复阅读位置
- 修复：`InboxModule.tsx` 用 `readingScroll`（`{id, top}`）在详情 `onScroll` 里记录，`useLayoutEffect([reading, selected])` 恢复；`select()` 换成另一条时清空记忆并归零，所以不同记录从 0 开始。
- 新增单测：`inbox-navigation.test.tsx`（窄屏进入长记录、滚到 280、返回、重开同一条为 280；换另一条为 0）。

### 5. [P2] 已知只读 Vault：详情删除与空列表捕获禁用
- 修复：`InboxModule.tsx` 详情“删除收集记录”`disabled={readOnly}`，空列表“捕获新想法”禁用，`openDialog` 对只读下的删除与新建直接返回，不会发出 `inbox.delete` / `inbox.capture`。
- 新增单测：`inbox-actions.test.tsx`（只读下两个入口禁用、点击与提交均无请求）。

### 6. [P2] SwipeActionRow：`touchcancel` 不触发
- 修复：`SwipeActionRow.tsx` 记录发起手势的触点 identifier，`touchend`/`touchcancel` 只认这一个触点；`touchcancel` 永不调用 `onTrigger`；触发后一次性上锁，直到滚动位置回到静止才解锁（卸载时清理定时器）。
- 新增单测：`swipe-action-row.test.tsx`（取消不触发、其他触点结束不触发、锁在回到静止前不二次触发）。

### 7. [P2] SwipeCategoryBar：打断滑行后在栏外松开不停在半路
- 修复：`SwipeCategoryBar.tsx` 在按下时给 document 挂 `pointerup/pointercancel`，并处理 `lostpointercapture`，统一走 `finishDrag(pointerId, cancelled)`；卸载时 `dispose`。
- 新增单测：`swipe-category-bar.test.tsx`（按住打断、在栏外松开、丢失捕获三种路径都落到最近一格）。

### 8. [P2] SlideDrawer 同时最多一个原生模态
- 修复：`SlideDrawer.tsx` 用模块级 `nativeOpen` 集合登记已 `showModal()` 的抽屉；打开第二个时，若第一个 `busy` 则拒绝（调用其 `onClose`），否则 `closeNow()` 立即关闭第一个。`finish` 幂等，取消动画并从集合移除，卸载同样移除。
- 新增单测：`slide-drawer.test.tsx`（三条：非忙则立即让位、忙则拒绝第二个、卸载后可再开）。

### 9. [可选] CommandPalette 键盘移动滚入视野、client 变化立即清空插件命令
- 修复：`CommandPalette.tsx` 在 ↑/↓/Home/End 时标记 `keyboardMove`，选中项变化后对 `#listId-option-N` 调 `scrollIntoView({ block: "nearest" })`；`useLayoutEffect(() => setPluginCommands([]), [client])`。
- 新增单测：`command-palette-search.test.tsx`（四个按键各自滚入视野；换 client 的同一次提交里旧插件命令已消失）。

### 10. [P1] 从收集记录打开图片：共享过渡 + 返回原记录并恢复焦点
- 设计：来源由来源模块提供，目标模块不需要认识它。
  - `packages/workbench/src/state/open-request.ts`：新增 `OpenOrigin { vaultId, backLabel, restore(): Promise<HTMLImageElement | null> }`，`requestOpenPath(target, literal, origin?)` 把它放进 path 请求（文件夹请求不带）。
  - `packages/ui/src/components/shared-element.ts`：把“到达”交接（`awaitImageArrival` / `announceImageArrival` / 新增 `imageArrivalKey(scene, vaultId, path)` / `isImageArrivalPending`）从 Notes 搬进 `@huhu/ui`，Inbox 与 Notes 用同一把键约定“哪个界面里的哪张图”。
  - `InboxModule.tsx`：`openFromRecord` 对图片路径构造 `OpenOrigin`（`backLabel: "返回收集记录"`，`restore` 登记 `record` 到达、发 `requestOpenCapture(engine, id, path)` 并 `onNavigate("inbox")`），再用 `runSharedImageTransition` 以记录里对应的 `<img>`（按 src/alt 文件名匹配，仅一张时取它）为源、Notes 详情头图为目标。非图片路径保持原来的普通请求。`open-capture.ts` 的请求带可选的 `image`；返回时 Inbox 选中同一条记录、等那张图出现（`MutationObserver`，最长 2s）、向过渡报到并把焦点放在它（或其外层 a/button），等不到则焦点停在详情标题且过渡照常结束。
  - `NotesModule.tsx`：`take()` 把 `r.origin` 记为 `imageOrigin`（只对紧接着打开的那个标签有效，切换标签或用过即丢），传给 `FileViewer`/`UnindexedFileViewer` → `ImageView`。
  - `ImageAndUnknown.tsx`：有来源（且 Vault 一致）时返回按钮用来源的名称并走 `from.restore()` 的共享过渡；没有来源仍是“返回图片目录”并回到同目录目录（原行为不变）。详情头图还在读取时先交出焦点，图到了再向等待者报到，使 Inbox → Notes 的共享过渡有真正的目标图。
- 新增单测：
  - `plugins/inbox/test/inbox-image-origin.test.tsx`（4 条，新文件）：图片带来源（vault、返回标签）打开 Notes；非图片不带来源；返回时回到同一条记录（即使中途切到别的记录）、到达的图就是记录里的图且焦点在它上面；图一直不出现时焦点落在标题、过渡仍结束（假定时器）。
  - `plugins/notes/test/image-view.test.tsx`（新增 5 条）：来源随真实 `requestOpenPath`/`takeOpenRequest` 往返（文件夹丢弃）；返回按钮改名并走共享过渡、不进目录；无 View Transition API 时也恰好返回一次；其他 Vault 的来源被忽略；从别的模块进入时头图向等待者报到并取得焦点。
  - `open-capture.test.ts`、`shared-element.test.ts`（到达键、超时、被新等待取代）。
  - 说明：跨模块往返由上面两个文件各覆盖一端（Inbox 一端用 mock 的编辑器，Notes 一端用真实 `requestOpenPath`），没有把两个插件拼进同一个 jsdom 测试。

### 11. [P1] shared-element：`await update()` 后再检查是否已结束
- 修复：`shared-element.ts` 在 `target = next ?? null` 之后、`tag(target, name)` 之前加 `if (settled) return`；被 `skip()` 或被下一次过渡取代后，迟到的目标节点不再被命名。
- 新增单测：`shared-element.test.ts`（2 条：`skip()` 之后迟到的目标不留 `view-transition-name`/`view-transition-class`/`data-shared-image`；下一次过渡在同一节点上接管后只保留后者的名称）。

### 12. [P2] SortableList 手柄：早滑交还纵向滚动
- 修复：`sortable.css` 把 `[data-sortable-handle]` 的 `touch-action` 由 `none` 改为 `pan-y`（拾起前保留原生纵向滚动）；`SortableList.tsx` 在 `begin` 时给容器挂原生非被动 `touchmove`，只有真正拾起后才 `preventDefault`，`finish` 时移除。首页宽屏 RGL 的 `.hu-dashboard-drag` 等 `touch-action: none` 属于另一条宽屏路径，未改。
- 新增单测：`sortable-list.test.tsx`（CSS 里是 `pan-y`；拾起前 `touchmove` 不被取消，拾起后被取消）。
- E2E（只改不跑）：`tests/e2e/workflows/dashboard-appearance-package.spec.ts` 的早滑步骤增加 `touchAction === "pan-y"` 断言、`scrolled()` 辅助与 5 次 12px 的 touchMove；若看板可滚动，则断言滚动位置真的变化。

### 13. [P2] StepFlow：换步后当前步顶部与焦点在视口内
- 修复：`StepFlow.tsx`/`step-flow.css`。离场与未到达的面板改为 `position: absolute` 脱离文档流（仍在原位置做 transform/opacity 动画，视口 `overflow: clip` + `overflow-clip-margin: 4px` 裁掉多出的部分），所以容器高度等于当前一步，长的第一步不再撑高第二步。换步时先 `focus({ preventScroll: true })`，再对 `.hu-step-flow` 根节点 `scrollIntoView({ block: "start" })`（步骤条和新一步的开头进入视口），最后对焦点控件 `scrollIntoView({ block: "nearest" })`。挂载时不滚动。
- 行为变化（有意）：旧注释“切换时弹窗不改变大小”不再成立，弹窗高度现在跟随当前一步。
- 新增单测：`step-flow.test.tsx`（2 条：换步后依次对根节点 `start` 与焦点控件 `nearest` 调 `scrollIntoView`，挂载时不调；CSS 里非当前面板 `position: absolute`、视口 `position: relative` + `overflow: clip`）。jsdom 没有布局，真实的“窄窗长第一步”滚动位置未做浏览器实测。

### 14. [P2] 首页卡片目录：点击卡片本体（正/反面）翻面
- 修复：`DashboardCatalog.tsx` 在 `.hu-dashboard-flip` 上加点击处理，两面都会翻；有选中文本时不翻面；`dashboard.css` 加 `cursor: pointer`。“参数”按钮仍是键盘通道（Enter/Space 为原生按钮），“添加/恢复”按钮在翻转区之外，互不触发；两面的 `inert`/`aria-hidden`、`aria-pressed` 沿用原有互斥语义。没有给两面加额外 tab 停靠点。
- 新增单测：`dashboard-catalog.test.tsx`（2 条：点正面段落翻、点背面段落翻回，恢复/不可用添加按钮不触发翻面，触发器只翻一次，其他卡片不动；选中文本时点击不翻面）。

### 15. [P2] ImageCatalog：超过 60 张不永久“读取中”；损坏图片的 `onError`
- 修复：`ImageCatalog.tsx` 用 `index >= THUMBNAIL_COUNT || size > THUMBNAIL_LIMIT || size > IMAGE_LIMIT` 判定“不会被读取”的图，显示“无缩略图”；缩略图 `<img onError>` 改记为失败，显示“无法读取”，点击仍可打开详情。`ImageAndUnknown.tsx` 的头图 `<img onError>` 记下 `{path, src}`，据此显示可读错误终态（`file-image-error`，`strings.ts` 新增 `imageDecodeFailed`）、禁用“查看原图”、保留返回按钮；换图或读到不同数据后自然失效；原图弹窗里的 `<img>` 同样处理。
- 新增单测：`image-view.test.tsx`（3 条：61 张小图只读前 60 张且其余显示“无缩略图”、整个目录不含“正在读取”；缩略图解码失败变为“无法读取”且仍可打开；详情解码失败显示错误、禁用查看原图、返回可用，再打开另一张图恢复正常）。

### 16. [P2] SortableList：减少动效中途开启立即结束在途 FLIP
- 修复：`SortableList.tsx` 用 `flips` 集合登记在途 FLIP 动画（完成时移除），`useLayoutEffect([reduced])` 在 `reduced` 变为真时对它们 `finish()` 直达终态。
- 新增单测：`sortable-list.test.tsx`（动画播放中切到 reduced，动画立即 finish，且层级被清理）。

## 4. 运行结果

### 4.1 定向单测（每次 1 个文件，均持 `flock /home/wta/projects/huhu/temp/dev/verify.lock`；提交前的最后一轮，在 oxfmt/oxlint 修改之后）
| 文件 | 结果 |
|---|---|
| packages/ui/test/dialog-motion.test.tsx | 12 passed |
| packages/ui/test/master-detail-pane.test.tsx | 17 passed |
| packages/ui/test/swipe-action-row.test.tsx | 17 passed |
| packages/ui/test/swipe-category-bar.test.tsx | 15 passed |
| packages/ui/test/slide-drawer.test.tsx | 12 passed |
| packages/ui/test/shared-element.test.ts | 18 passed |
| packages/ui/test/sortable-list.test.tsx | 16 passed |
| packages/ui/test/step-flow.test.tsx | 10 passed |
| packages/workbench/test/system-delete-dialog.test.tsx | 11 passed |
| packages/workbench/test/command-palette-search.test.tsx | 10 passed |
| packages/workbench/test/dashboard-catalog.test.tsx | 9 passed |
| plugins/inbox/test/inbox-actions.test.tsx | 13 passed |
| plugins/inbox/test/inbox-navigation.test.tsx | 12 passed |
| plugins/inbox/test/inbox-image-origin.test.tsx（新） | 4 passed |
| plugins/inbox/test/open-capture.test.ts | 2 passed |
| plugins/notes/test/image-view.test.tsx | 23 passed |
| plugins/notes/test/file-viewer-routing.test.tsx（受影响的相邻文件） | 7 passed |
| plugins/mail/test/account-dialog.test.tsx（使用 StepFlow 的相邻文件） | 19 passed |

### 4.2 静态检查（串行、持锁）
- `oxfmt --check`：40 个文件全部符合格式。
- `npx oxlint -c oxlint.json`（全部改动的 ts/tsx）：0 问题（中途发现 `SortableList.tsx` 一处 `no-useless-spread` 并已修）。
- `stylelint`（`sortable.css`、`step-flow.css`、`dashboard.css`）：通过。
- `scripts/check-ui-colors|check-css-layers|check-css-classes|check-css-ownership|check-css-duplicates.mjs`：全部通过。
- 单包 typecheck：`@huhu/ui`、`@huhu/workbench` 退出码 0、无错误；`plugins/inbox`、`plugins/notes` 只剩 vendor（cordis/cosmokit/dis）里已有的 105 条错误，改动文件路径下 0 条。

## 5. 未运行的验证（不记为通过）
- 所有 E2E，包括本次改过的 `tests/e2e/workflows/dashboard-appearance-package.spec.ts`（早滑的 `pan-y` 与滚动位置断言）。请 Lead 按 spec 路径运行，建议用 `-g` 缩到触屏早滑用例。
- 真实浏览器/Electron 中的：View Transition 实际画面（Inbox → Notes 图片详情的共享过渡与返回）、触屏手柄早滑滚动、StepFlow 窄窗长第一步换步后的滚动位置、SlideDrawer 原生模态互斥。以上均只有 jsdom 单测。
- #10 的已知假设：Inbox 记录里的 `<img>` 如何匹配是按 src/alt 文件名与“仅一张图”的启发式，jsdom 里用 mock 编辑器验证；真实 OK 编辑器渲染出的 DOM（src 形式、外层是否是 a/button）未实测，匹配不到时退化为无过渡的普通切换，返回后焦点落在记录标题，不会报错。
- 未跑构建、打包、安装包检查、全仓 lint/typecheck、knip、视觉截图（按任务约束）。

### Modern Web Guidance
- 本任务内为 #13/#14/#15 检索了 `animate display none transition`、`scroll focused element into view`、`flip card 3d`、`handle image load error`，并获取了 `animate-element-entry-exit` 与 `scroll-completion-effects`。顺序上，#13 的代码是在检索之后写的；#1–#12、#16 的修复在同一表面的更早任务（task01–04）已按指南实现过，本任务里对这些条目没有再单独检索。
- **`animate-element-entry-exit`**：我没有照搬“离场用 `display` 离散过渡”的方案，因为指南同时指出“Unsupported in: Firefox”（`transition-behavior: allow-discrete` 可解析但不会过渡 `display`，("Firefox 129+ parses `transition-behavior: allow-discrete` … without actually transitioning the `display` property")），而 Web 端要在浏览器里独立运行；所以 StepFlow 改为离场面板 `position: absolute` 立刻脱离文档流，既能让高度等于当前一步，又不依赖 `display` 的离散过渡，且减少动效下的 `transition: none` 保持不变。
- **`scroll-completion-effects`**：指南强调不要在滚动完成前触发焦点等后续效果；StepFlow 换步用的是同步的 `scrollIntoView`（无平滑滚动），所以焦点与滚动之间没有“滚动未完成”的窗口，没有引入 `scrollend`/定时器。
- #14（翻卡）与 #15（图片加载失败）的搜索没有匹配到相关指南（返回的是 3D 场景、卡片布局、表单校验等不相关条目），因此没有获取，实现按项目现有模式（原生 `<img onError>`、既有 `inert` 翻面）完成。


---
## Lead 阶段核验（2026-12-02 15:34）
- 清单决定：`task05.md` 16 项修复全部核验通过（`6b584f1b`，18 个定向单测文件全绿、静态检查全绿）。
- 后续安排：继续在 `t25w` 派发简短 `task06.md` 补修 `t25y/report03.md` 中的 `mo06` 2 项 P2，完成后即把完整 `mo01`–`mo07` 合入 `main`。
