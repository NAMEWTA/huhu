# task07.md A06 知识库三视图统一内联查找、纯文本视图补齐与编辑器稳定性修复

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task07.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task07.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report07.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\06-notes-inline-find-plaintext-and-editor-fixes.md`（验收报告由 Lead 维护）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a06-notes-inline-find`，直接父分支 `feat/workbench-delivery-integration`）
- 接续依据 — 新票 A06（A04 已合入整合分支，`wt-slot-2` 回收复用至新分支）。

## 目标与输入

按 A06 原票（`06-notes-inline-find-plaintext-and-editor-fixes.md`）、`spec.md`、`plugin-experience-blueprint.md`（B6/B7 与第二节第 1–2 条 M04/F29）与离线原型 `32a9bf4d`（`views-core.js` `renderNotesView`、`app.js` `notes-*`）完整交付：

1. **前置现代 Web 规范核查**：涉及编辑器弹层、无障碍键盘导航、IME 组合态、焦点恢复与 HTML/DOM 操作前，先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 `search` 与 `retrieve`。
2. **B6 三模式统一内联查找栏（零兼容移除强制跳源码旧搜索模态）**：
   - 在实时预览、阅读模式、源码模式及只读资料库下统一支持 `Mod+F` 内联查找栏，精确高亮并上下跳转（完整支持中文 IME 组合态、跨行与 CRLF 定位、Esc 精确回焦编辑器、与批注高亮零冲突）。
   - 阅读模式与只读模式下禁用替换控件、仅开放查找；可写态下替换正常写回并保持撤销栈；彻底删除旧强制跳源码搜索模态及无用代码/样式/测试（零兼容直替）。
   - `NoteDocument.tsx` 仅在已保存且内容精确匹配时传入标注高亮，确保脏稿态与撤销后高亮准确不残留。
3. **B7 纯文本视图补齐**：
   - `TextFileView.tsx` / `EncodingConversion.tsx` 明确区分“不支持编码（如 GB18030）”与“混合换行（CRLF+LF）”，展示截然不同的清晰提示与修复操作。
   - 补齐本地 `Mod+S` 保存、未确认写回执恢复横幅（遵循 K06 / 既有会话回执协议）。
   - `NoteExplorer.tsx` 新建文件夹按钮按 `canCreate` 在只读库下禁用。
4. **编辑器稳定性、性能与单例泄漏修复（严守边界）**：
   - **绝对红线**：**严禁修改 `packages/editor/src/vendor/open-knowledge/` 上游源码**（保持 OK 基线 `44a2e0a` 与 `.ok-root` 作用域）；**严禁对 `DocumentSession` 会话真值加 300ms 延迟**——`DocumentSession` 必须**同步接纳所有编辑事务**，仅对大纲、属性面板等派生计算做延迟；**必须保留 `DocumentSession.ts` 的断流冲突检测补偿**（原 1162–1180 行附近，严禁删除）。
   - 修复 `OkRoot` 切标签白帧、`Boundary` 切文档/变更自动重置；
   - 修复 `@` 引用菜单：方向键切换局部更新高亮（不得整树 `replaceChildren()`）并补齐 `aria-activedescendant` 无障碍语义；
   - `PlainTextEditor` 使用 CodeMirror `Compartment` 热切换只读状态，保留完整撤销栈；
   - `remembered-passages.ts` 状态切换去重注册防泄漏；
   - `comments.ts` 按文档过滤并清理全局单例泄漏（以及全局 `hashchange`、`readOnlyOwners`、`mermaid.initialize` 单例/监听清理）；
   - 修复 `WikiArticle.tsx` 滚动位置保持与 `exportMarkdown`（及 `HtmlPreview.tsx`）URL 释放竞争。
5. **单测与 E2E spec**：
   - 补全 `packages/editor/test/**` 与 `plugins/notes/test/**` 回归单测（涵盖三模式/只读/CRLF/IME 内联查找、纯文本编码 vs 混合换行与 `Mod+S`/`canCreate`、`DocumentSession` 同步事务与断流冲突、`PlainTextEditor` 撤销栈、`@` 菜单局部更新与 `aria-activedescendant`、`comments.ts`/全局单例清理）；
   - 补充/扩展对应 Playwright E2E spec（仅编写不运行，在回执中列名供 Lead 串行执行）。

## 读写范围与产物

- 可写范围 — 仅限 `wt-slot-2` 内的 `packages/editor/src/**`（严禁 `packages/editor/src/vendor/open-knowledge/**`）、`packages/editor/test/**`、`plugins/notes/src/ui/{NoteDocument,TextFileView,HtmlPreview,EncodingConversion,NoteExplorer,WikiArticle}.tsx`（及本票在 `plugins/notes/src/ui/` 或 `viewers/` 中实际落点的对应组件与样式）、`plugins/notes/src/ui/documents/DocumentSession.ts`、`plugins/notes/test/**` 与对应 E2E spec 文件。
- 禁止改动 —
  - **严禁**修改 `packages/editor/src/vendor/open-knowledge/**`；
  - 暂不拆解 Notes 5 个 `>950 LF` 巨石文件（归 A19）；
  - 严禁修改 `pnpm-lock.yaml`、`.agents/skills-hub/dev/changes/**`、其他插件目录；
  - 严禁运行 `pnpm build`/`typecheck`/`lint`/`knip`/`e2e` 或多文件全量 `vitest`、严禁派发子 Agent。
- 预期产物 — 在 `feat/a06-notes-inline-find` 分支形成干净提交（`git status --short` 为空），原子发布 `t1gp/report07.md`（留空 `## Lead 验收`），列出需由 Lead 执行的 E2E spec 与用例名。

## 验收与验证

- 所有定向单测经互斥锁逐文件串行执行（临时目录指向 `D:\Document\code\huhu\temp\win-tmp` 并设 `GIT_CEILING_DIRECTORIES='D:\Document\code\huhu\temp'`）：
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <单个测试文件>`
- 对本次改动的 TS/TSX 文件跑定向 Oxlint；如改动 CSS 类名，同时跑 `check-css-classes.mjs` 与 `check-css-duplicates.mjs`。
