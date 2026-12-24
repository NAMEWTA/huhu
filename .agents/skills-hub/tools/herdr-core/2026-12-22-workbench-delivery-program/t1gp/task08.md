# task08.md A06 审查返修（关闭 B1 Blocker、M1/M2 Major 与 m1/m2 Minor）

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task08.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task08.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report08.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（当前分支 `feat/a06-notes-inline-find`，父提交 `19c186ac780898761d322068baa7f9eec00c31ad`）
- 接续依据 — 承接独立审查报告 `t1gm/report07.md`（`REQUEST_CHANGES`）。

## 目标与修复清单（全部 5 项关闭并补回归测试）

请逐项阅读 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report07.md`，严守不改 `packages/editor/src/vendor/open-knowledge/**` 与不给 `DocumentSession` 真值加延迟红线，在 `feat/a06-notes-inline-find` 上追加干净提交完整修复：

1. **B1（Blocker）— 富文本跨行查找/替换禁止跨越图片、Mermaid、JSX 组件等任何非文本块**：
   - 修复 `packages/editor/src/rich/inline-find.ts` 与 `InlineFind.tsx`：遍历文档建立映射时，仅当两个文本块同父且**在父节点子节点序列中结构直接相邻**（中间没有任何被跳过的块，包括空的非原子块如 `jsxComponent` 图片/Mermaid/`<Card />`、分隔线、表格等）才拼接换行；遇任何非文本块立即断开边界；同时在应用单次/全部替换事务前再做受保护范围校验，非法跨块范围绝不生成写事务。
   - 在 `packages/editor/src/rich/inline-find.test.tsx` 使用真实 Open Knowledge `mdManager` 与真实 schema 补全回归测试：覆盖 `left\n\n![kitten](images/cat.png)\n\nright\n`、Mermaid 围栏块、`<Card title="Card" />` 三种阻断场景（单次与全部替换均不误删且不生成写事务），以及合法直接相邻段落跨行查找、替换、CRLF 与撤销正常通过。
2. **M1（Major，Lead 明确追加授权 `plugins/notes/src/ui/archives/ArchivesViews.tsx`）— 档案正文编辑器接入组合态防提前保存**：
   - 保留 `RichMarkdownEditor` 同步交付 Y.Text 的设计；在 `plugins/notes/src/ui/archives/ArchivesViews.tsx`（原 762–795 行 `BodyEditor`）将共享编辑器的组合状态端口作为 `attachDrainer` 第二参数接入并沿用解绑（如需在 `packages/editor/src/rich/compact.tsx` 透出端口，允许做最小同步调整）。
   - 补充档案入口集成回归单测：长 IME 组合期间（>850 ms）自动保存 0 次写入、组合取消回基线后 0 次写入、组合确认后仅写入最终提交值。
3. **M2（Major）— 查找栏快捷键完整让出原生 `<dialog>` 模态对话框**：
   - 修复 `packages/editor/src/rich/InlineFind.tsx` 捕获阶段 `keydown` 监听：除既有弹层标记外，检测原生打开的模态对话框（如顶层 `dialog[open]` 且非当前编辑器所在对话框，或焦点位于 `<dialog>` 内按钮/非输入元素），确保打开原生 `<Dialog>`（如冲突差异框）时 `Ctrl+F` 不触发背景查找、`Esc` 只关闭顶层对话框而不拦截关闭背景查找栏。
   - 补齐单测与 `tests/e2e/knowledge/editor-parity-closeout.spec.ts` 真实 `<Dialog>` 断言（E2E 仅写不跑）。
4. **m1（Minor）— 限定 `.editor-ref-path` 样式作用域**：
   - 在 `packages/editor/src/rich/at-reference.ts` 与 `packages/editor/src/editor.css` 中为引用菜单容器建立明确局部类作用域（如 `.editor-ref-menu .editor-ref-path`），验证挂载在工作台、body 或对话框下均保留截断样式，消除全局裸类匹配。
5. **m2（Minor）— 补强 Mermaid 临时容器清理断言**：
   - 在 `packages/editor/test/host-lifetime.test.tsx` 中捕获 `mermaid.render` 的第三个 `container` 参数，分别在渲染成功、渲染拒绝、卸载后迟到完成三种路径断言 `container.isConnected === false`。

## 读写范围与产物

- 可写范围 — `wt-slot-2` 内 `task07.md` 原授权范围 + Lead 本轮追加授权的 `plugins/notes/src/ui/archives/ArchivesViews.tsx`（及必要的 `packages/editor/src/rich/compact.tsx` 最小端口透出）。**严禁修改 `packages/editor/src/vendor/open-knowledge/**`**、严禁改 `pnpm-lock.yaml` 或 `.agents/skills-hub/dev/changes/**`。
- 预期产物 — 在 `feat/a06-notes-inline-find` 追加干净提交（以 `19c186ac780898761d322068baa7f9eec00c31ad` 为父提交，`git status --short` 为空），原子发布 `t1gp/report08.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。

## 验收与验证

- 经互斥锁逐文件串行运行全部受影响单测（含 `packages/editor/src/rich/inline-find.test.tsx`、`packages/editor/test/host-lifetime.test.tsx`、`packages/editor/test/compact-agent-highlight.test.tsx`、`plugins/notes/test/document-session.test.ts` 与新增/受影响档案单测）、本次改动 TS/TSX 文件的定向 Oxlint、`check-css-classes.mjs` 与 `check-css-duplicates.mjs`。
