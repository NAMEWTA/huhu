# Report 03：mo04 — 知识库图片共享元素展开（02）与折叠头图（16）

## 1. 任务身份核对

| 项 | 值 |
| --- | --- |
| 共享根 | `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program` |
| 终端地址 | `t25x`（`claude-mo-home`） |
| 派发单 | `task03.md`（承接 `task02.md` / `9f6eb650`） |
| 回执 | `t25x/report03.md` |
| 工作目录 | `/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-b` |
| 分支 | `feat/wave-motion-b` |
| 最终 commit | `323f7cb0e846a2c641094d36f37cf2e40bfc45a1`（单个提交，工作树干净） |

## 2. 执行状态：`done`

代码、单测、E2E spec 均已提交；E2E 只写未跑，其余未运行项见第 5 节。没有修改 `motion.tsx`、`Dialog.tsx`、`tokens.css`、`overlays.css`、`packages/workbench/*`、`plugins/inbox/*`、`plugins/tasks/*`、`.agents/dev/changes/`，也没有派发子 Agent。

### 改动清单

- 新增 `packages/ui/src/components/CollapsibleHeader.tsx`、`packages/ui/src/components/shared-element.ts`、`packages/ui/src/styles/components/collapsible-header.css`；`index.ts` 追加两行导出（`CollapsibleHeader`、`shared-element`），`styles/index.css` 追加一行导入。
- `plugins/notes/src/ui/viewers/`：重写 `ImageAndUnknown.tsx` 的 `ImageView`；新增 `ImageCatalog.tsx`（同目录图片目录）、`image-handoff.ts`（过渡交接与最近图缓存）；`FileViewer.tsx` 把 `size/mtimeMs/onOpenFile` 传给图片查看器；`strings.ts`、`viewers.css` 增补文案与样式。
- `plugins/notes/src/ui/NotesModule.tsx`：两处 `FileViewer` / `UnindexedFileViewer` 增传 `onOpenFile={openLinked}`（共两行）。
- 测试：`packages/ui/test/collapsible-header.test.tsx`（6）、`shared-element.test.ts`（14）、`plugins/notes/test/image-view.test.tsx`（15）、`file-viewer-routing.test.tsx`（7）。
- E2E：`tests/e2e/workflows/viewers.spec.ts` 新增一例，`tests/e2e/knowledge/attachments.spec.ts` 新增一例。

### 与派发单不同或需 Lead 知悉的决定

1. **Notes 里原本没有任何图片缩略图入口**（图片只能从文件树打开成一个文件标签，直接显示大图）。设计资料也写明“目录中的卡片呈现属于拟新增体验”。所以我新增了「同目录图片」目录作为 02 的入口：图片详情的返回按钮回到该目录，目录里的缩略图点开回到详情。入口只在 Notes 的图片查看器里；从文件树直接打开仍然直接进入详情，没有过渡。
2. **收件记录里的图片入口没有接。** 它在 `plugins/inbox/*`，被硬约束禁止修改；`CollapsibleHeader` 与 `runSharedImageTransition` 是通用导出，Inbox 以后可以直接调用。
3. **点同目录的另一张图是“打开新的文件标签”**，不在本标签内替换内容（否则标签名与内容不一致）。过渡由 `image-handoff.ts` 的 `awaitImageArrival / announceImageArrival` 衔接：发起方等待新查看器挂载后报到，超时（600ms）就当作没有对应图，退化为普通切换。没有使用 `flushSync`，因为 `react-dom` 不是 Notes 的运行时依赖。
4. **过渡回调允许返回 Promise。** `startViewTransition` 会等它完成再截取新状态，所以 React 异步提交也能对上目标图；无 API 的直接切换路径同步执行 `update` 一次。
5. **“最近图缓存”**（最多 6 张，键为 Vault + 路径 + 大小 + 修改时间）只用于让详情头图立刻有一张已解码的同一文件图作为共享过渡目标；详情仍然重新 `vault.readBinary` 读取，读取结果为准，读失败或权限变化会显示错误。
6. **没有 object URL。** 图继续以 `data:` 地址交给 `<img>`，所以没有需要释放的句柄；防串图靠结果上带的“Vault + 路径”键，键不符的旧结果直接丢弃。
7. **超限图（> 10 MiB）**：目录里显示“超过 10 MiB，不在应用内预览”，`aria-disabled`，不读取、不可打开；从文件树直接打开仍是原来的 `UnknownView`（未改动）。缩略图只读 ≤ 2 MiB 的文件，更大的显示“无缩略图”；读失败显示“无法读取”但仍可点开，详情给出可读错误并保留返回按钮。目录最多读取前 60 张缩略图。
8. 正文最小高度取 `100dvh`，保证内容很短时也有足够的滚动距离把头图收完。
9. 现有 E2E 里 `data-testid="file-image"`（`acceptance.spec.ts`）保留在头图 `<img>` 上；`file-unknown` 保留给超限与未知文件。这些现有用例我没有运行。

## 3. 导出的 TypeScript 签名与样式类名

### `packages/ui/src/components/CollapsibleHeader.tsx`（经 `@huhu/ui` 导出）

```ts
export interface CollapsibleHeaderProps {
  cover: ReactNode; // 顶部大图封面（通常是 <img>）
  title: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
  backLabel: string; // 返回按钮的无障碍名称
  onBack(): void;
  actions?: ReactNode; // 标题栏右侧操作，如「查看原图」
  children: ReactNode; // 正文
  ariaLabel: string; // 独立滚动区域的名称
  scrollerRef?: Ref<HTMLDivElement>;
  className?: string;
}

export function supportsScrollTimeline(): boolean;
export function CollapsibleHeader(props: CollapsibleHeaderProps): JSX.Element;
```

行为约定：滚动区域是 `role="region"`、`tabIndex=0` 的元素，键盘滚动同样触发；封面 `sticky` 并以 `clip-path` 从底部收起，进度 0..1。浏览器支持 `(animation-timeline: scroll()) and (animation-range: 0% 100%)` 时由 `@supports` 里的 CSS 动画直接驱动（脚本不参与，根元素带 `data-native`）；否则 `requestAnimationFrame` 合并的滚动监听把进度写到根元素的 `--hu-fold`。`useMotionPolicy().reduced` 为真：根元素带 `data-reduced`，封面不粘住、不裁剪，标题固定紧凑字号，不写 `--hu-fold`，只保留吸顶标题栏与返回按钮。

### `packages/ui/src/components/shared-element.ts`（经 `@huhu/ui` 导出）

```ts
export interface SharedImageTransitionOptions {
  source: HTMLImageElement | null | undefined; // 入口里被选中的那张 <img>
  update(): MaybePromise<HTMLImageElement | null | undefined | void>; // 更新界面并返回新界面里同一文件的 <img>
  reduced: boolean;
}

export interface SharedImageTransitionHandle {
  readonly played: boolean; // false = 已直接切换
  readonly finished: Promise<void>; // 永不拒绝
  skip(): void;
}

export function runSharedImageTransition(options: SharedImageTransitionOptions): SharedImageTransitionHandle;
export function skipSharedImageTransition(): void; // 跳过当前正在播放的那一次
export function canRunSharedImageTransition(source: HTMLImageElement | null | undefined, reduced: boolean): source is HTMLImageElement;
```

行为约定：`update` 无论是否播放都恰好执行一次。仅在有 `document.startViewTransition`、非 `reduced`、源图已连接且 `complete && naturalWidth > 0` 且尺寸 ≥ 1px 时播放；否则同步直接 `update()`。播放时只给选中的那张图写唯一的 `view-transition-name`（`hu-shared-image-<n>`）和 `view-transition-class: hu-shared-image`，在回调里把名称从旧图移到新图，过渡结束、被跳过或被下一次打断后清除。`startViewTransition` 抛错时直接 `update`。

### Notes 内部（不对外导出）

```ts
// plugins/notes/src/ui/viewers/ImageAndUnknown.tsx
export function ImageView(props: { path: string; ext: string; size: number; mtimeMs: number; onOpenFile?: (path: string) => void }): JSX.Element;
// plugins/notes/src/ui/viewers/ImageCatalog.tsx
export const THUMBNAIL_LIMIT: number; // 2 MiB
export function ImageCatalog(props: { dir: string; currentPath: string; focusPath?: string | undefined; onFocused(): void; onOpen(entry: { path: string; size: number; mtimeMs: number }, image: HTMLImageElement | null): void }): JSX.Element;
// plugins/notes/src/ui/viewers/image-handoff.ts
export function awaitImageArrival(key: string, timeoutMs?: number): Promise<HTMLImageElement | null>;
export function announceImageArrival(key: string, image: HTMLImageElement | null): boolean;
export function rememberImage(vaultId: string, path: string, size: number, mtimeMs: number, src: string): void;
export function recallImage(vaultId: string, path: string, size: number, mtimeMs: number): string | undefined;
```

### 样式类名

- `collapsible-header.css`：`hu-collapsible-header`（`data-reduced` / `data-native`）、`hu-collapsible-header-cover`、`hu-collapsible-header-bar`、`hu-collapsible-header-title`、`hu-collapsible-header-actions`、`hu-collapsible-header-body`；动画 `hu-collapsible-cover`、`hu-collapsible-title`；`::view-transition-group/old/new(*.hu-shared-image)`。
- `viewers.css`（`@layer modules`）：`notes-image-pane`、`notes-image-cover-empty`、`notes-image-original`、`notes-image-catalog`、`notes-image-catalog-title`、`notes-image-grid`、`notes-image-tile`、`notes-image-placeholder`、`notes-image-caption`。
- 数据属性：`data-image-cover`、`data-image-tile`、`data-image-path`、`data-shared-image`（过渡期间的临时标记）、`data-collapsible-back`。

## 4. 已运行的验证

均通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 串行，每次一个文件。

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/ui/test/collapsible-header.test.tsx` | 6 / 6 通过 |
| `pnpm exec vitest run packages/ui/test/shared-element.test.ts` | 14 / 14 通过 |
| `pnpm exec vitest run plugins/notes/test/image-view.test.tsx` | 15 / 15 通过 |
| `pnpm exec vitest run plugins/notes/test/file-viewer-routing.test.tsx` | 7 / 7 通过 |
| `pnpm exec vitest run plugins/notes/test/viewer-dispatch.test.ts`（既有，受影响） | 5 / 5 通过 |
| `tsc --noEmit -p tsconfig.json`，在 `packages/ui` 与 `plugins/notes` | 我改动的文件无错误（输出只过滤掉 `vendor/cordis` 的既有报错） |
| `oxlint -c oxlint.json` 针对新增/修改的 ts、tsx 与两个 E2E spec | 无告警 |
| `stylelint` 针对 `collapsible-header.css`、`viewers.css` | 无告警 |
| `check-lint-rules`、`check-ui-colors`、`check-css-layers`、`check-css-classes`、`check-css-ownership`、`check-css-duplicates` | 全部通过 |

单测覆盖：

- **CollapsibleHeader**：命名且可聚焦的滚动区域、返回按钮与操作区、折叠进度随滚动变化并夹取在 0..1 且下拉恢复、同一帧内多次滚动只应用一次、reduced-motion 不折叠但保留吸顶栏与返回、原生滚动驱动时脚本不介入、卸载清理监听与自定义属性。
- **shared-element**：唯一名称与类名只落在选中的那张图、名称在回调中从旧图移到新图并在结束后清除、两次过渡不共用名称且后者打断前者、缺 API / 未解码 / 零尺寸 / 源图已消失 / 无源图 / reduced 时直接切换且 `update` 恰好一次、播放中偏好变为 reduced 时跳过、`startViewTransition` 抛错回退、无对应图不留名称、被浏览器跳过（拒绝）仍清理、异步 `update` 的目标正确接棒。
- **ImageView**：读图与标签/标题、两张图快速轮流打开且无论哪张先返回都不串图、切库后旧库结果丢弃、标签关闭后迟到结果不报错也不渲染、读失败的可读错误与返回/查看原图状态、查看原图对话框与焦点归还、目录只含同目录图片（排除非图片、目录、受保护项）并按名称排序、返回后焦点落在自己的缩略图、超限/无缩略图/读失败的稳定终态且不读超限图、目录列出失败的错误、点自己回到详情并聚焦标题、点别的图交给标签入口、缓存图在真实读取未完成时作为头图、有视图过渡时的名称交接与清理和焦点、reduced-motion 不发起视图过渡、无 API 时同样可用。
- **FileViewer 路由**：图片进入新的查看器并保留大小页脚、超限图仍为 `file-unknown` 且不读取、文本/HTML/PDF/未知文件各走原路径、标签从一张图换到另一张只显示新图、目录点击另一张图交给 `onOpenFile`、`UnindexedFileViewer` 找到与找不到文件。

## 5. 未运行的验证

- **E2E 未运行（按约定只写不跑）。** 请 Lead 执行：
  - `pnpm e2e tests/e2e/workflows/viewers.spec.ts -g '图片查看器：折叠头图'`（新增用例；在 390 × 700 视口下滚到底验证返回仍在视口内、键盘 Home、查看原图、返回目录焦点、两图轮流、超限说明、reduced-motion）
  - `pnpm e2e tests/e2e/knowledge/attachments.spec.ts -g '附件图片从文件树打开为折叠头图详情'`（新增用例）
  - 建议同时抽跑既有的 `tests/e2e/workflows/acceptance.spec.ts` 中检查 `file-image` 的用例，以及 `viewers.spec.ts` 的 “F06：树、标签、引用、搜索与详情使用同一组本地图形”。
- 没有在真实 Chromium / Electron 中目测共享图片的延展与回落、折叠头图的原生滚动驱动路径与脚本回退路径、聚焦环与 `clip-path` 表现；jsdom 不执行视图过渡和滚动驱动动画，单测验证的是名称交接、DOM/属性、焦点与清理。
- 未覆盖的路径：读失败、切库、关标签的真实桌面端到端复现只在单测里用桩引擎覆盖；Inbox 收件记录里的图片入口（受硬约束，未实现）；独立 Web 入口没有单独运行（走同一 `useEngine` 与 `vault.readBinary` 路径）。
- 未运行：全量 typecheck、全量 lint、构建、打包、`pnpm knip`、全量单测、视觉截图取证。未用 prettier 检查格式（仓库未安装）。

### Modern Web Guidance

按仓库自带的 `zh-modern-web-guidance`（`2026_11_16-268fb9ea`）先 search 再 retrieve；search 提示有更新版本的 SKILL，本次仍使用仓库内版本。

- **`same-document-transitions`**: 我只给被点中的那一张图临时赋予唯一的 `view-transition-name`，回调中把名称从旧图移到新图，结束或被打断后立即清除，并在无 API 时直接更新，避免同名冲突和遗留名称影响后续过渡；焦点在更新后移交给标题或缩略图。("**DO** remove temporary `view-transition-name` values after the transition finishes to avoid side effects on future transitions.")
- **`shrinking-header-on-scroll`**: 支持时用 `@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%))` 包裹原生滚动驱动动画，不支持时回退到 `requestAnimationFrame` 合并的滚动监听；吸顶标题栏配 `scroll-padding-block-start`，避免键盘聚焦的控件被吸顶栏盖住。("The `(animation-range: 0% 100%)` check **MUST** be included here, to filter out browsers with only partial support.")
- **`motion`**: 封面收起用 `clip-path`、标题用字号，范围很小且不引起布局抖动；减少动效通过 `useMotionPolicy().reduced`（同时涵盖系统偏好与工作台设置）切换成无折叠、不过渡的静态布局，视图过渡在 reduced 时不发起，播放中变为 reduced 立即 `skipTransition()`；CSS 里另加 `prefers-reduced-motion` 兜底关闭共享图片的伪元素动画。("Always respect reduced motion preferences.")


---
## Lead 阶段核验（2026-12-02 14:23）
- 清单决定：`task03.md` 阶段实施验收通过（`323f7cb0`，5 个单测文件 47 通过、静态检查全绿），待阶段一整合候选实机跑通 E2E 与截图验收后再回填 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/04-photo.md`。
- 后续安排：`feat/wave-motion-b`（`mo05` + `mo07` + `mo04`）全部实施完毕；回收临时终端 `t25x`，转入独立 Codex Diff 审查及后续合并回 `main`；记录 Inbox 关联图片共享过渡在整合时检查衔接。
