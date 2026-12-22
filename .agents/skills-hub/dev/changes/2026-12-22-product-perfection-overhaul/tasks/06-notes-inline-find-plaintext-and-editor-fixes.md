# 06 知识库三视图统一内联查找、纯文本视图补齐与编辑器稳定性修复

规格：[spec.md](../spec.md) 第一节知识与编辑、[plugin-experience-blueprint.md](../plugin-experience-blueprint.md) 第一节 B6/B7 与第二节第 1–2 条（M04/F29）。
共享上下文：[plan.md](../plan.md) 共享上下文（保留 OK 上游基线 `44a2e0a` 与 `.ok-root` 作用域）。
影响关系：彻底解决阅读模式与只读库无法使用内建查找、旧搜索模态强制跳源码、纯文本编码与混合换行提示混用及编辑器多处内存/单例泄漏；为 `19` 的 Notes 性能精修与巨石拆解打牢内核不变量。
交付：实时预览 / 阅读 / 源码三模式统一内联查找栏（阅读与只读模式禁用替换仅开查找，移除强制跳源码旧模态）；纯文本视图明确区分不支持编码与混合换行，补齐本地 `Mod+S`、未确认写回执恢复横幅与目录按钮 `canCreate` 只读禁用；修复 `OkRoot` 切标签白帧、`Boundary` 自动重置、`@` 菜单无障碍与局部高亮更新、`PlainTextEditor` `Compartment` 热切换只读、`DocumentSession` 同步接纳事务+延迟派生大纲、`remembered-passages` 状态切换去重注册、`comments.ts` 按文档过滤与全局单例泄漏，及 `WikiArticle` 滚动位置、`exportMarkdown` URL 竞争。
直接依赖：无（独立聚焦于 `packages/editor/**` 与 `plugins/notes/**` 对应文件，可与 Wave 1 其他切片并行）。
边界：唯一写入者覆盖 `packages/editor/src/**`、`packages/editor/test/**` 与 `plugins/notes/src/ui/{NoteDocument,TextFileView,HtmlPreview,EncodingConversion,NoteExplorer,WikiArticle}.tsx`、`plugins/notes/src/ui/documents/DocumentSession.ts`、`plugins/notes/test/**`；**严禁**修改 `packages/editor/src/vendor/open-knowledge/` 上游源码或对 `DocumentSession` 会话真值加 300ms 延迟；本票不拆解 Notes 5 个 >950 LF 文件（归 `19`）。
体验依据（UI 交互参考）：离线原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`（`views-core.js` `renderNotesView`、`app.js` `notes-*`）。
当前代码指针：`packages/editor/src/RichMarkdownEditor.tsx:656`、`FindReplaceController.tsx:214-229,313`、`remembered-passages.ts:31-95`、`comments.ts:168`、`plugins/notes/src/ui/NoteDocument.tsx:88-90,123-169,364,386-399`、`TextFileView.tsx:71,96-100,167-170,186,197-200`、`NoteExplorer.tsx:225-228`、`HtmlPreview.tsx:50`、`DocumentSession.ts:1162-1180`；实施前复核行号。

## 实施要点
- `DocumentSession` 必须**同步接纳所有编辑事务**，仅对大纲、属性面板等派生计算做延迟；保留 `DocumentSession.ts:1162-1180` 的断流冲突检测补偿，严禁删除。
- 内联查找必须完整验收中文 IME 组合态、跨行与 CRLF 定位、Esc 回焦编辑器、以及与批注高亮零冲突；`NoteDocument.tsx:88-90` 仅在已保存且精确匹配时传入标注，确保脏稿态与撤销后高亮准确不残留。
- `PlainTextEditor` 切换只读状态采用 CodeMirror `Compartment` 保留撤销栈。

## 验收
- [ ] 在实时预览、阅读、源码三视图与只读资料库中打开内联查找（`Mod+F`），均可精确高亮并上下跳转（含 CRLF 与多行）；阅读与只读态替换控件禁用，可写态替换正常写回；旧强制跳源码搜索模态已移除；由 `packages/editor` 与 `plugins/notes` 单测及拟新增 E2E spec 验证。
- [ ] 纯文本视图遇到不支持编码（如 GB18030）与混合换行（CRLF+LF）展示截然不同的明确提示与修复操作，支持 `Mod+S` 与未确认写回执恢复横幅；只读库下新建文件夹按钮按 `canCreate` 禁用；由单测验证。
- [ ] `DocumentSession` 编辑事务同步生效、撤回与断流冲突检测回归全绿；`@` 引用菜单方向键切换不整树 `replaceChildren()` 且具备 `aria-activedescendant`；`comments.ts` 与全局 `hashchange`/`readOnlyOwners`/`mermaid.initialize` 单例清理有回归单测通过。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run packages/editor/test/<文件>` 与 `pnpm exec vitest run plugins/notes/test/<文件>`；记录 E2E spec 交 Lead 串行执行。
