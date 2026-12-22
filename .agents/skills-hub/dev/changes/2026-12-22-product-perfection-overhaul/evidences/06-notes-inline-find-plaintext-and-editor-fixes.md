# A06 知识库三视图统一内联查找、纯文本视图补齐与编辑器稳定性修复验收报告

- **原票**：[06-notes-inline-find-plaintext-and-editor-fixes.md](../tasks/06-notes-inline-find-plaintext-and-editor-fixes.md)
- **分支与提交链**：
  - 实施分支 `feat/a06-notes-inline-find`（父分支 `feat/workbench-delivery-integration` 基线 `ad6545586804da4573b07026d15b124c1a3150c2`）：`19c186ac780898761d322068baa7f9eec00c31ad`（首版交付）→ 终提交 `aaecedcc5496e06d3443f347777de06e5bb4e2ab`（首审 5 项全闭环）
  - 整合双亲合并提交：`c4f3040f76515a12c131f716e2ea93d6b859e9b7`（`parents = de53933bd aaecedcc5`，验证树 `064ed2309fb8ae420f01d2c4e2fc7e266625ad19`）
- **实施与独立审查回执**：
  - 实施（`t1gp` / `gpt-6.3-astra` `xhigh`）：[report07.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report07.md) · [report08.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report08.md)
  - 独立审查（`t1gm` / `gpt-6.3-astra` `high`）：首审 [report07.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report07.md)（`REQUEST_CHANGES`：B1 跨空非原子 `jsxComponent` 块替换误删图片/Mermaid、M1 档案正文未接组合态端口、M2 查找栏截获原生 `<dialog>` 快捷键、m1 `.editor-ref-path` 作用域、m2 Mermaid 容器断言）→ 复审 [report08.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report08.md)（**`APPROVE`**，5 项全闭环，0 新问题，上游源码零改动）
- **平台与环境**：Windows 11 x64，Node `v24.21.0`，pnpm `12.10.1`，Vitest `3.2.7`，空闲 RAM `33.0+ GiB`。

## 交付与实测结果

1. **红线零突破**：
   - `packages/editor/src/vendor/open-knowledge/` Git 树前后完全一致（`c53f16c2787bfe50c7c77ed3e076bfce5e8b6199`），零修改；
   - `DocumentSession` 保持同步接纳 Y.Text 与全部编辑事务（300 ms 仅延迟派生信息），完整保留 `DocumentSession.syncPoll` 断流冲突检测补偿；普通笔记与档案正文（`plugins/notes/src/ui/archives/ArchivesViews.tsx`）均接入组合态端口，IME 组合期不提前自动落盘、取消回基线零写入、结算后单次条件写入。
2. **B6 三视图统一内联查找栏（零兼容移除旧跳源码模态）**：
   - `packages/editor/src/rich/{InlineFind.tsx,inline-find.ts,editor-marks.ts,RichMarkdownEditor.tsx}` 落地实时预览 / 阅读 / 源码 / 只读资料库统一内联查找栏（`Mod+F` 原地打开，支持跨行、CRLF、大小写、全词、IME 与 Esc 回焦；阅读/只读禁替换；删除 `NoteDocument.tsx` 旧强制跳源码模态）。
   - 仅当两文本块同父且子节点序号直接相邻时才跨行拼接，遇图片、Mermaid、`<Card />` 等空非原子 `jsxComponent`、分隔线或表格立即断开，并在替换前逐项复核边界与实际切片，非法批次整批拒写不发事务（独立审查 30 组非法范围探针全拒）。
   - 查找栏捕获阶段检测原生 `dialog[open]` 模态归属，打开宿主原生 `<Dialog>` 时 `Ctrl+F`/`Esc` 完整让出给顶层对话框。
   - 标注与查找分属两层装饰，仅在已保存、无脏稿、无待核实写入且原文精确匹配时传入标注（编辑清除、撤销恢复复用原插件）。
3. **B7 纯文本视图、目录权限与编辑器稳定性修复**：
   - `TextFileView.tsx` / `EncodingConversion.tsx` 清晰区分不支持编码（预览+显式转码）与混合换行（显式统一 LF/CRLF 保留 BOM），补齐可写脏稿 `Mod+S`、待核实写入回执恢复横幅与冲突差异入口；`NoteExplorer.tsx` 按 `canCreate` 禁用只读库新建文件夹；`PlainTextEditor.tsx` 经 CodeMirror `Compartment` 热切换只读与行分隔符保留撤销栈。
   - `OkRoot` 已激活语言直接渲染防切标签白帧、`Boundary` 自动重置并可重试；`at-reference.ts` 局部更新新旧两项与 `aria-activedescendant` 并限定 `.editor-ref-menu .editor-ref-path` 作用域；`remembered-passages.ts` 去重注册；`comments.ts` 按文档过滤；`host-lifetime.ts` 与 `MermaidBlock.tsx` 按生命周期清理 `hashchange`、`readOnlyOwners`、Mermaid 配置与临时容器；`KnowledgeWiki.tsx`（WikiArticle）同页刷新保持滚动位置、`NoteDocument.tsx` 延迟 30s 释放 Markdown 下载 URL、`HtmlPreview.tsx` 先卸旧框架并按 nonce 撤销迟到授权。
4. **验证结果与待办边界**：
   - 实施者定向单测累计：首版 9 文件 **191/191 通过** + 33 文件定向 Oxlint 0 诊断；返修 5 文件 **166/166 通过** + 9 文件定向 Oxlint 0 诊断（0 失败，0 跳过；根 Vitest 配置确认自动收录 `packages/editor/src/rich/inline-find.test.tsx`）。
   - Lead 整合树 `wt-integration` @ `c4f3040f7` 实跑核验：`check-lint-rules.mjs`（91/91 + 规则删除反证）、`check-css-classes.mjs` 与 `check-css-duplicates.mjs` 均通过。
   - 留待 Lead 在 Wave 1 组级门禁与 A24 串行执行的 Playwright E2E 与真实宿主检查：
     - `tests/e2e/knowledge/editor-parity-closeout.spec.ts`（含新增原生新建笔记对话框独占快捷键、三视图/跨行/IME/CRLF 查找替换与设置页隔离共 5 用例）
     - `tests/e2e/knowledge/comments-s4.spec.ts`（D02 只读库批注与查找共存）
     - `tests/e2e/workflows/u04-notes.spec.ts`（U04）、`tests/e2e/workflows/viewers.spec.ts`（F01/F02/F04/F10）、`tests/e2e/workflows/archives-tabs.spec.ts`（E04/E05）、`tests/e2e/knowledge/editor-s3-parity.spec.ts`（B07）、`tests/e2e/knowledge/session-flush.spec.ts`（C06）
     - 共享编辑器样式变更发版前须经 Lead `pnpm build` + `pnpm check:ok-css` 校验。

## 结论

A06 全部交付与两轮独立审查闭环（复审 `APPROVE`，上游 `open-knowledge` 零修改），已双亲合入 `feat/workbench-delivery-integration`（`c4f3040f7`），**验收通过**。
