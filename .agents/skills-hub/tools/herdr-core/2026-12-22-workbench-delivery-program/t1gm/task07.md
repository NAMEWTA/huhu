# task07.md A06 独立只读审查（`feat/a06-notes-inline-find`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task07.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task07.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report07.md`
- 工作目录 — `D:\Document\code\huhu`（只读审查，严禁改写任何工作树文件）

## 审查对象与参考契约

- 实施者：`t1gp`（`wt-slot-2`，分支 `feat/a06-notes-inline-find`）
- 差异范围：`ad6545586804da4573b07026d15b124c1a3150c2..19c186ac780898761d322068baa7f9eec00c31ad`（34 文件，+1360 / -287）
- 实施任务与回执：`t1gp/task07.md`、`t1gp/report07.md`
- 权威业务契约：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\06-notes-inline-find-plaintext-and-editor-fixes.md`、同目录 `spec.md`、`plugin-experience-blueprint.md`（B6/B7 与第二节第 1–2 条 M04/F29）与根 `AGENTS.md`。

## 独立审查维度（仅审本范围真实 diff，不得修改任何源码）

1. **规格与红线轴**：
   - **上游与会话红线**：确认 `packages/editor/src/vendor/open-knowledge/` 零修改；确认 `DocumentSession` 同步接纳所有编辑事务（绝未对会话真值加 300ms 延迟），且 `DocumentSession.syncPoll` 断流冲突检测补偿完好保留；核查 IME 组合中自动写盘拦截与结算恢复是否有竞态或漏保存。
   - **B6 三视图统一内联查找栏**：核对 `InlineFind.tsx`、`inline-find.ts`、`editor-marks.ts`、`RichMarkdownEditor.tsx`、`NoteDocument.tsx`：实时预览 / 阅读 / 源码 / 只读资料库下 `Mod+F` 原地打开不跳源码、旧强制跳源码查找模态已零兼容删除；核对跨行、CRLF、大小写/全词、IME 组合、Esc 回焦、替换写回与独立撤销栈、阅读/只读禁用替换、跨非文本块或表格边界防破坏、标注与查找两层装饰零冲突且仅已保存精确匹配传入标注；核查文档切换/快速换页/卸载/非笔记页按 `Ctrl+F` 等边界。
   - **B7 纯文本视图与目录权限**：核对 `TextFileView.tsx` / `EncodingConversion.tsx` 清晰区分不支持编码（如 GB18030）与混合换行（CRLF+LF）、`Mod+S` 仅限可写脏稿、未确认写回执恢复横幅与冲突入口完整保留；`NoteExplorer.tsx` 按 `canCreate` 禁用新建文件夹；`PlainTextEditor.tsx` 通过 CodeMirror `Compartment` 热切换只读与行分隔符保留撤销栈。
   - **编辑器稳定性与单例清理**：核对 `OkRoot.tsx` 切标签白帧、`Boundary` 自动重置与重试、`at-reference.ts` 局部更新（无整树 `replaceChildren()`）与 `aria-activedescendant`、`remembered-passages.ts` 状态切换去重注册、`comments.ts` 按文档过滤、`host-lifetime.ts` / `MermaidBlock.tsx` 全局 `hashchange` / `readOnlyOwners` / `mermaid.initialize` 生命周期清理、`KnowledgeWiki.tsx`（WikiArticle）同页刷新滚动位置与 `exportMarkdown` URL 释放竞争、`HtmlPreview.tsx` 迟到授权撤销与旧 iframe 卸载。
2. **规范与测试质量轴**：
   - 核查改动严格在授权范围、未提前拆解 A19 巨石文件、样式类在 `.ok-root` 内且无冲突/无兼容别名/无新增 `any` / TODO；核查单测与 E2E 用例改动断言真实有效（特别注意 `packages/editor/src/rich/inline-find.test.tsx` 是否被根 Vitest 配置正常收录！）。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，区分 `Blocker` / `Major` / `Minor` 并精确附 `路径:行号` 与复现/反例逻辑。
- 原子发布 `t1gm/report07.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
