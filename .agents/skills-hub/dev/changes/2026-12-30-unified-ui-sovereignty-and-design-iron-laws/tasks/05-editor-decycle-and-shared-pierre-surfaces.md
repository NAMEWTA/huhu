# 05 消除 `packages/editor` ↔ `@huhu/ui` 反向边（含 3 份编辑器测试）、收口 `vendor.ok-properties` 与交付共享 Pierre 表面

- **规格**：[spec.md](../spec.md) S1、S2、S4、S9（AC01、AC02、AC03、AC04、AC07、AC11 [守住 `RichMarkdownEditor.tsx` ≤ 774 LF 不增长]、AC12、AC14、AC15）；[decisions.md](../decisions.md) D04、D06、D17；[architecture.md](../architecture.md) §1、§3、§5
- **交付**：
  1. 彻底消除 `packages/editor` 对 `@huhu/ui` 的全部 **5 条产品边与 3 份编辑器测试反引**（`document-modal-focus.test.tsx`、`ok-blob-motion.dom.test.tsx`、`page-list-indexes.test.tsx`，同步维护 `comments-panel-ownership.test.ts`、`packages/editor/tsconfig{,.host}.json` 与 `packages/editor/build/typecheck-projects.test.mjs`，**绝不改 `devDependencies` 造回边**，解决 R3 B3），Lead 同批从 `packages/editor/package.json` 删除 `@huhu/ui`、给 `packages/ui/package.json` 加入 `@huhu/editor` 并刷新 `pnpm-lock.yaml`；将 Huhu 查找条、语言提示、属性与批注外壳移入 `packages/ui/src/surfaces/editor-chrome/`（由消费域按插槽注入）；
  2. 接管 `packages/editor/build/ok-scope-plugin.mjs`（将生成层 `properties.huhu-ok` 迁入有序子层 **`vendor.ok-properties`**，不创建第 10 个顶层）、清理 `packages/editor/src/{editor,math/katex,reading/compact-view,rich/codemirror-tokens,rich/token-map}.css` 旧 `@layer` 头并将 Huhu 编辑器外壳样式迁至 `surfaces/editor-chrome/`，并修复经票 02 干跑定位的 `packages/editor/src/{host,rich,reading}/**` 自有静态样式与 effect 问题（守住 `RichMarkdownEditor.tsx` ≤ 774 LF 不增长）；
  3. 完整交付共享 **`packages/ui/src/surfaces/pierre/`**（含 `FileTree` 清除 Shadow DOM `row.title`、`FileTreeSurface` 清 `style` 透传、`ReviewDiff`、`CommitGraph`、`CommitGraphTable` 改用票 03 虚拟化原语与 `foundation/observeResize`、`DirectoryFileTree`、`ChangeFileTree` + `@layer surfaces` CSS，承接原 `theme.test.ts` 树样式断言与 `commit-graph-fixture`/`review-line-spy` 辅助件），并在 `packages/client-runtime/{src,test}/domains/versioning/` 交付 2 个真实纯模型导出（`review-diff-model`、`commit-graph-model`，Lead 登记导出）。
- **直接依赖**：
  - [04](04-layered-layout-bindings-and-multiwindow.md)：`packages/ui/src/{foundation,primitives,layout,bindings}/`
- **边界**：
  - 唯一写入范围：`packages/editor/{package.json,tsconfig.json,tsconfig.host.json,src/**,build/{ok-scope-plugin.mjs,typecheck-projects.test.mjs},test/{document-modal-focus.test.tsx,ok-blob-motion.dom.test.tsx,page-list-indexes.test.tsx,comments-panel-ownership.test.ts}}`（严禁改动 `packages/editor/src/vendor/open-knowledge/` 上游快照）、`packages/ui/src/surfaces/{editor-chrome,pierre}/**`、`packages/ui/test/surfaces/{editor-chrome,pierre}/**`、`packages/client-runtime/{src,test}/domains/versioning/{review-diff-model,commit-graph-model}*`、Lead 同步写 `packages/ui/package.json`、`packages/client-runtime/package.json`（登记本票 2 个真实模型子路径及 `review-diff-model.ts` 消费的 `diff@9.0.0`）与 `pnpm-lock.yaml`。
  - **阶段无环口径**：本票验收 `packages/editor`（生产 + 测试 + mock + 类型 + 读源码路径）对 `@huhu/ui` 边为 **0** 且已交付新目标子图无环；全仓最终无环在票 12 删除全部旧插件 UI 依赖后签发。
  - 注：`packages/editor/build/{editor-catalog-keyspace,check-host-endpoints}.mjs` 随删 `plugins/notes/src/ui/` 在票 12 同步切换。全部新增文件 `<= 450/500/400 LF`。
- **当前代码指针**（观察于 `baee3560`）：
  - 5 条产品边：`E/host/editor-language-notice.tsx:1`、`E/rich/{InlineFind.tsx:1,RichMarkdownEditor.tsx:36,at-reference.ts:5,codemirror-view.ts:1}`、`packages/editor/package.json:71`
  - 4 份编辑器测试（解决 R3 B3）：`packages/editor/test/{document-modal-focus.test.tsx:2,73–84,117, ok-blob-motion.dom.test.tsx:3,31–36,65–70,100–104,119–124, page-list-indexes.test.tsx:16,23–25,319,343–344, comments-panel-ownership.test.ts:10,17,45}` 及 `packages/editor/{tsconfig.json,tsconfig.host.json,build/typecheck-projects.test.mjs}`
  - 生成层与旧层头：`packages/editor/build/ok-scope-plugin.mjs:78–90`、`E/{editor.css:1–2,57,258, math/katex.css:1, reading/compact-view.css:1, rich/codemirror-tokens.css:1, rich/token-map.css:1}`
  - Pierre 完整源码：`U/components/{FileTree.tsx:1–4,185–196,275, FileTreeSurface.tsx:1–6, ReviewDiff.tsx:1,15, CommitGraph.tsx, CommitGraphTable.tsx:12–14,117–122,168, DirectoryFileTree.tsx:2,70, ChangeFileTree.tsx:3,125, commit-graph-model.ts:1, review-diff-model.ts:1}`、`U/styles/components/review.css`

## 实施要点

1. **消除 `packages/editor → @huhu/ui`（含 5 条产品边 + 3 份编辑器测试 + `comments-panel-ownership` 拆分，解决 R3 B3）**：
   - 在 `packages/editor` 定义宿主无关插槽契约（查找条、语言提示、引用补全锚点、反馈端口、动效偏好注入与 CodeMirror 样式回调），移除全部 5 条产品边；在 `packages/ui/src/surfaces/editor-chrome/` 实现 Huhu 控件外壳供消费域（票 07 Notes、票 08 Tasks）注入；
   - **重构 3 份编辑器测试**：`document-modal-focus.test.tsx`、`ok-blob-motion.dom.test.tsx`、`page-list-indexes.test.tsx` 改用 editor 自身宿主槽/反馈端口/动效注入测试编辑器自身（彻底消除 `@huhu/ui` 导入与 `vi.mock`），并将必须验证真实 Huhu `Dialog`/`MotionProvider`/资源菜单交互的断言迁入 `packages/ui/test/surfaces/editor-chrome/`；同步核对 `packages/editor/tsconfig.json`、`tsconfig.host.json` 与 `packages/editor/build/typecheck-projects.test.mjs`；
   - **拆分 `comments-panel-ownership.test.ts`**：票 05 只验证 editor 自身槽契约，不读取未来尚未迁入的 Notes 路径；Notes/editor-chrome 最终接线校验分别在票 07/12 闭合；验证撤掉新槽接线必使对应断言失败；
   - 修复经票 02 干跑确认的 `packages/editor/src/{host,rich,reading}/**` 静态内联样式与未说明 `useEffect`，不改 `vendor/open-knowledge/`，守住 `RichMarkdownEditor.tsx` ≤ 774 LF；Lead 同批撤 `editor → ui`、加 `ui → editor` 并更新锁文件。
2. **`ok-scope-plugin.mjs` 收口至 `vendor.ok-properties` 与旧层头清零**：
   - 将 `ok-scope-plugin.mjs:78–90` 的 `properties.huhu-ok` 改为 9 层内的 **`vendor.ok-properties`**，核对属性默认值覆盖次序不退化；
   - 清理 `editor.css`、`katex.css`、`compact-view.css`、`codemirror-tokens.css`、`token-map.css` 旧层头，Huhu 宿主样式迁 `surfaces/editor-chrome/`（`@layer surfaces`），`.ok-root` 映射留 `vendor.*`。
3. **完整交付 `packages/ui/src/surfaces/pierre/` 与 2 个真实纯模型导出**：
   - 接收 `FileTree`（清 Shadow `row.title`）、`FileTreeSurface`（清 `style` 透传）、`DirectoryFileTree`、`ChangeFileTree`、`ReviewDiff`（消费 `bindings/` 剪贴板适配器与纯 `review-diff-model`）、`CommitGraph` 与 `CommitGraphTable`（消费票 03 虚拟化原语，清 2 处裸 `ResizeObserver`），样式归 `@layer surfaces`（前缀 `surf-pierre-`，消费 `diff-*` 主题变量，承接原 `theme.test.ts` 树样式断言与 `commit-graph-fixture`/`review-line-spy`）；
   - 将纯 `review-diff-model.ts`、`commit-graph-model.ts` 落入 `packages/client-runtime/{src,test}/domains/versioning/` 并由 Lead 登记为真实子路径导出。

## 验收

- [ ] `scripts/check-import-graph.mjs <本票目标路径>` 验证 `packages/editor`（含生产、测试、`vi.mock`、类型与读源码路径）对 `@huhu/ui` 边为 **0**、`@huhu/editor/link-preview-main` 闭包零 React、`@pierre/*` 仅限 `surfaces/pierre/`、零直引 `@tanstack/react-virtual`。
- [ ] `packages/editor` 定向 `typecheck`（含 `node --test packages/editor/build/typecheck-projects.test.mjs`）、重构后的 4 份编辑器测试、`packages/ui/test/surfaces/{editor-chrome,pierre}/`（含撤槽接线必败反证）与 `packages/client-runtime/test/domains/versioning/{review-diff-model,commit-graph-model}.test.ts` 全绿。
- [ ] `packages/ui/src/surfaces/{editor-chrome,pierre}/**` 与 `packages/editor/src/{host,rich,reading}/**` 通过阶段 `oxlint` 与 `check-css-governance.mjs <本票目标路径>`（无表外 `properties` 顶层、0 暗色分支、0 裸 RO、0 Shadow `row.title`）。
- [ ] 全部新增文件 `<= 450/500/400 LF`，`RichMarkdownEditor.tsx` ≤ 774 LF 未增长。
