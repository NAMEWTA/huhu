# 07 收回 Notes 前端与 Orca PDF 表面至 `packages/ui`

- **规格**：[spec.md](../spec.md) S1、S2、S3、S4、S5、S6、S8、S9（AC01、AC02、AC03、AC04、AC05、AC07、AC08、AC09、AC11、AC14、AC15、AC16）；[decisions.md](../decisions.md) D01、D04、D14、D16、D17
- **交付**：将 `plugins/notes/src/ui/`（138 TS/TSX [24,206 LF]、16 CSS [2,322 LF]）、`plugins/notes/src/vendor/orca/pdf/`（13 文件保持 SHA-256，落点规范根 `packages/ui/src/vendor/orca/pdf/*`）及全部 **51 个**测试（含 5 个 Orca PDF 测试 + 拆分全部 **5 个** Notes 后端值混合测试，新增纳入 `explorer-pagination-identity.test.ts`）完整收回至 `packages/ui/src/features/notes/`、`packages/ui/src/surfaces/pdf/`、`packages/ui/src/vendor/orca/pdf/`、`packages/client-runtime/{src,test}/domains/notes/`、`packages/ui/test/features/notes/` 与 `tests/integration/notes/`；实现 `DocumentSessionConnection` 会话桥、拆解 **8 个**超限文件、升级 `notes-feature-ownership.test.ts` 并同步 7 个 Notes E2E spec；Lead 串行接入 `pdfjs-dist@6.3.289`（`ui`）与 `node-diff3@^3.2.1` + `./domains/notes`（`client-runtime`）。
- **直接依赖**：
  - [05](05-editor-decycle-and-shared-pierre-surfaces.md)：无环 `@huhu/editor`、`surfaces/editor-chrome/`（由本票 Notes 组装注入编辑器插槽）与共享 `surfaces/pierre/`（`NoteReviewDiff` 延迟边、`KnowledgeSkills` 消费）
- **边界**：
  - 唯一写入范围：`packages/ui/src/features/notes/**`、`packages/ui/src/surfaces/pdf/**`、`packages/ui/src/vendor/orca/pdf/**`、`packages/client-runtime/{src,test}/domains/notes/**`、`packages/ui/test/{features/notes/**,notes-feature-ownership.test.ts}`、`tests/integration/notes/**`、原 `plugins/notes/test/**`（5 个后端值混合测试拆分留纯引擎断言，其余迁出至 `packages/ui/test/features/notes/` 后同票清理旧副本，绝不为测试给插件反加 UI 依赖）、7 个 Notes E2E spec：`tests/e2e/{knowledge/theme-ok-tokens,knowledge/explorer-first-listing,workflows/notes-archive-css-retry,workflows/notes-knowledge-css-retry,workflows/notes-math-style-first-use,workflows/notes-knowledge-view-first-use,workflows/archives-tabs}.spec.ts`；**Lead 串行依赖锁**（解决 R3 B2）：Lead 串行向 `packages/ui/package.json` 登记 `pdfjs-dist@6.3.289`、向 `packages/client-runtime/package.json` 登记 `node-diff3@^3.2.1` 与 `./domains/notes` 导出并刷新根锁文件；阶段验证消费 `@huhu/plugin-notes/{shared,manifest}` 使用独立阶段目标依赖清单与真实源码解析环境（只验已交付子图，含转导与动态边，严禁修改生产别名或提前造 `ui → 旧插件` 环）。
  - 本票**不删** `plugins/notes/src/ui/` 与旧 `vendor/orca/pdf/`（留待票 12 同步切换删除）。全部自有文件 `<= 450/500/400 LF`。
- **当前代码指针**（观察于 `baee3560`，含 **8** 个超限文件与 **5** 个后端值混合测试）：
  - 超限 8 件：`documents/DocumentSession.ts (809)`、`NotesModule.tsx (805)`、`KnowledgeMemory.tsx (796)`、`KnowledgeWiki.tsx (773)`、`NoteDocument.tsx (594)`、`KnowledgeSkills.tsx (564)`、`KnowledgeSources.tsx (535)`、`KnowledgeSearch.tsx (463)`
  - 关键源码：`documents/useDocumentSession.ts:336–345`、`KnowledgeControls.tsx:132–160`、`viewers/HtmlPreview.tsx:183–187`、`viewers/FileViewer.tsx:91,105`、`viewers/pdf.css:1–2`（撤旧 7 层头，保留 `@import "pdfjs-dist/web/pdf_viewer.css" layer(vendor)`）、`comments/commentAdapter.ts:35`、`WikiArticleView.tsx:109`、`documents/NoteReviewDiff.tsx:1–3`
  - **5 个后端值混合测试**：`plugins/notes/test/{domain-exposure.engine.test.ts:22–30, attach.test.ts:4–14,65–86, document-events.engine.test.ts:7–8, document-session.test.ts:1–13, explorer-pagination-identity.test.ts:2,14–17,76–120,206–233}`（最后一项用真实 `listDir` 与临时文件树驱动 UI 列表，须保留真实后端+前端集成反例至 `tests/integration/notes/`）

## 实施要点

1. **纯逻辑下沉与 `DocumentSessionConnection` 会话桥**：
   - 将 809 行 `DocumentSession.ts`（`node-diff3`）按职责拆至 `packages/client-runtime/src/domains/notes/`（`<= 500 LF`），连同附件预检/编码、`pending-memories`、档案与 Wiki 投影；配纯 Node 测试 `packages/client-runtime/test/domains/notes/**`；
   - 实现 `features/notes/runtime.ts`（`DocumentSessionConnection` 挂于 `SessionScope`），确保未进 Notes 即挂载且 `useDocumentSession` 每会话只注册一次。
2. **8 件超限拆解、编辑器插槽组装与业务不变量**：
   - 7 个超大 TSX 拆至 `<= 450 LF`；在 `features/notes/` 将票 05 的 `surfaces/editor-chrome/` 注入 `@huhu/editor`；
   - `NotesModule`/`ImageView` 清 `matchMedia`/`innerWidth` 改 `InspectorHost`/`MasterDetailPane`；`WikiArticleView` 清裸 `ResizeObserver`；`FileViewer` 清静态内联视觉样式；`KnowledgeControls` 改 `usePortalContainer()` 同时保双表单隔离；保留 `HtmlPreview` `iframe title` 与 Notes 批注单击删除（无假撤销）；16 原 CSS 收敛为纯结构 `.layout.css`；路径/标签走 BiDi 原语，原生 `title=` 迁 `SharedTooltip`。
3. **Orca PDF 迁入、增强版所有权测试与 5 个后端值混合测试拆分（解决 R3 B2/M1/M3）**：
   - 原样拷贝 13 件 `vendor/orca/pdf/`（13/13 SHA-256 零变更，保留其内部原始 `pdfjs-dist`/React/相邻文件出边）至规范根 `packages/ui/src/vendor/orca/pdf/`；由 `surfaces/pdf/PdfViewerSurface.tsx` 按相对路径 `../../vendor/orca/pdf/*` 接入并封装 `pdfjs-dist`（`pdf.css` 撤旧 7 层头，保留 `@import "pdfjs-dist/web/pdf_viewer.css" layer(vendor)` 与 `pdfjs-dist/web/pdf_viewer.mjs`、`pdfjs-dist/build/pdf.worker.min.mjs?url`）；
   - 升级 `packages/ui/test/notes-feature-ownership.test.ts` 解析包内自引用、转导、CSS 副作用与动态边（核 `NoteReviewDiff` 延迟边与主图隔离，普通笔记不静态拉入 Wiki/Memory/Archive/`DataTable`/`DateFields`/`surfaces/pierre`/`surfaces/pdf`）；
   - 迁移全部 51 项测试（含 5 件 Orca PDF），将全部 **5 个**后端值混合测试（含 `explorer-pagination-identity.test.ts`：保留真实 `listDir` + 临时文件树游标序列、目录替换、截断与缓存身份反例）拆为纯引擎测试（保留真实落盘、操作记录与事件流，留 `plugins/notes/test/`）、纯域测试（`client-runtime/test/domains/notes/`）与跨包集成测试（`tests/integration/notes/`，绝不为测试给 `plugins/notes` 留 UI 依赖）；迁入其余 UI 测试后清理原 `plugins/notes/test/` 对应旧文件，同步更新 7 个 Notes E2E spec。

## 验收

- [ ] `packages/ui/src/{features/notes,surfaces/pdf}/**` 与 `packages/client-runtime/src/domains/notes/**` 通过阶段 `oxlint`、`check-import-graph.mjs <本票目标路径>`（含 Orca 13/13 SHA-256、业务唯一入边 `surfaces/pdf/` 与零 `@huhu/vault*`，在独立阶段解析环境下验净 `@huhu/plugin-notes/{shared,manifest}`）与 `check-css-governance.mjs <本票目标路径>`（0 错误）。
- [ ] `packages/ui/test/notes-feature-ownership.test.ts`、迁入的 51 项测试（含 `tests/integration/notes/` 跨包集成与 `explorer-pagination-identity`）、纯 Node `domains/notes` 测试与拆分后的 5 个 Notes 后端测试全部通过。
- [ ] 8 个超限文件均已拆解，全部自有新文件 `<= 450/500/400 LF`。
