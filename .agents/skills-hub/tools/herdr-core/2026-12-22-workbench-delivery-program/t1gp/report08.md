# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task08.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task08.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report08.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\06-notes-inline-find-plaintext-and-editor-fixes.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

Windows，`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，`feat/a06-notes-inline-find`。针对 `t1gm/report07.md` 的五项意见已完成返修，待独立复审。

- 直接父提交 `19c186ac780898761d322068baa7f9eec00c31ad`，追加提交 `aaecedcc5496e06d3443f347777de06e5bb4e2ab`。核对暂存清单、提交树和父提交，共 10 个文件，提交后 `git status --short` 为空，`git diff HEAD^ HEAD --check` 通过。
- 两端 `packages/editor/src/vendor/open-knowledge` Git 树均为 `c53f16c2787bfe50c7c77ed3e076bfce5e8b6199`。未改上游、锁文件、业务 Change 或其他插件。未改变 Y.Text 同步交付、DocumentSession 真值、自动保存机制或断流冲突补偿。
- 先按 Modern Web Guidance 完成 search 与 retrieve，核对原生模态对话框的焦点和关闭、组合输入、文本范围与单行省略。沿用现有 Markdown 解析器、ProseMirror 事务、宿主 Dialog 与编辑器组合端口。

### 返修与回归证据

| 审查项 | 改动和验证 |
| --- | --- |
| B1 | `packages/editor/src/rich/inline-find.ts` 只在文本块同父且子节点序号直接相邻时拼接换行。遍历到非文本块立即断开。替换前逐项校验边界、顺序和实际文档切片，有一项非法即拒绝整个批次。确认安全后才创建事务、分隔撤销记录。`InlineFind.tsx` 在拒绝时不推进命中。真实 OK mdManager、schema 与 EditorState 覆盖图片、Mermaid 围栏、空 Card、分隔线、表格。非法单次及批量范围均未读取 tr、未 dispatch、序列化原文不变。混合文档中保留受保护内容并一次替换另外两处。相邻段落、CRLF 和单步撤销通过。 |
| M1 | `plugins/notes/src/ui/archives/ArchivesViews.tsx` 的 BodyEditor 将同一 editor 作为 attachDrainer 第二参数，沿用原解绑。compact.tsx 已透传，无需改动。测试挂载真实 ArchiveView、BodyEditor 与 DocumentSession，用可控紧凑编辑器端口和内存引擎记录写入。组合输入和最终候选各停留 1000 ms，期间会话同步、写入 0 次。取消回基线后写入 0 次，确认后恰好一次条件写入，正文为 base你，原 YAML 与空行保留。 |
| M2 | `packages/editor/src/rich/InlineFind.tsx` 在捕获阶段先检查原生 dialog 归属，背景编辑器让出按键。覆盖对话框按钮、非输入目标、window 事件及编辑器本身位于另一个对话框的情况，背景查询、命中与焦点规则保留。新增 Playwright 用例使用真实新建笔记 Dialog，检查原生模态状态、Ctrl/Mod+F、Esc 和第二处命中保留。 |
| m1 | `rich/at-reference.ts` 使用菜单容器类限定挂载范围，`editor.css` 将路径省略限定到 `.editor-ref-menu .editor-ref-path`。分别在工作台、body、dialog 挂载真实菜单，验证完整路径提示、计算样式及菜单外同名节点未受影响。 |
| m2 | `packages/editor/test/host-lifetime.test.tsx` 直接取 Mermaid render 的第三个参数。在成功、拒绝、卸载后迟到完成三条路径均断言容器 isConnected 为 false。迟到用例另确认挂起期间容器确实已连接。 |

### 定向验证

在上述提交对应的工作区差异上，经互斥槽逐文件串行验证。启动前检查 Windows 可用物理内存和 C、D 卷，复验约 33 GiB 可用物理内存，C 卷余约 43 GiB，D 卷余约 249 GiB。NTFS 无 inode 用量。下表每一行的测试文件单独代入命令。Oxlint 覆盖本次全部 9 个 TS/TSX 文件。

```powershell
$env:Path='D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin;'+$env:Path
$env:TEMP='D:\Document\code\huhu\temp\win-tmp'
$env:TMP=$env:TEMP
$env:GIT_CEILING_DIRECTORIES='D:\Document\code\huhu\temp'
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <单个测试文件>
$ts = @(git diff --name-only HEAD^ HEAD | Where-Object { $_ -match '\.tsx?$' })
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxlint -c oxlint.json @ts
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- node scripts/check-css-classes.mjs
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- node scripts/check-css-duplicates.mjs
```

| 测试文件 | 最终结果 |
| --- | ---: |
| `packages/editor/src/rich/inline-find.test.tsx` | 16/16 |
| `plugins/notes/test/archive-browser.test.tsx` | 16/16 |
| `packages/editor/test/host-lifetime.test.tsx` | 5/5 |
| `packages/editor/test/compact-agent-highlight.test.tsx` | 6/6 |
| `plugins/notes/test/document-session.test.ts` | 123/123 |
| 合计 | 166/166 |

- 首次在旧实现运行新增查找回归，15 例中 6 例失败。五类越界范围可触发写事务，按钮上的 Ctrl+F 被背景拦截。修复后通过，再增加同文档混合替换与对话框内编辑器覆盖，最终 16/16。
- 档案入口首次 15 例通过、1 例失败。预编辑 1000 ms 已写出带 base-ni 的整份档案。接入组合态后一并验证延迟结算通知，最终 16/16。
- 引用菜单测试首次 3 例通过、3 例失败，Vitest 的 CSS ?raw 导入未提供可匹配的样式。改为直接读取 editor.css，提取原规则供 jsdom 验证，最终 6/6。
- 最终失败 0、跳过 0、运行中 0。定向 Oxlint、CSS 类名与重复检查均通过，历史重复仍为 27 条。非失败提示包括 Node DEP0190、Vitest workspace 配置弃用、jsdom 下冻结表头容器和 Wiki 链接 /api/pages 预热提示。

## 阻碍与接续

无实施阻碍。按派发要求 E2E 仅编写，未运行构建、打包、全仓检查、knip、视觉截图或系统输入法验收。以上组合态证据来自合成事件与可控端口，真实宿主由 Lead 串行验收。

| Playwright spec | 用例名 |
| --- | --- |
| `tests/e2e/knowledge/editor-parity-closeout.spec.ts`，新增 | 原生新建笔记对话框独占查找快捷键，Esc 关闭对话框并保留背景查找 |
| 同上，已有 | 查找替换快捷键打开查找栏、定位下一个匹配并一次替换保存 |
| 同上，已有 | 阅读与源码共用内联查找，跨行命中、组合输入与撤销保留 CRLF |
| 同上，已有 | 设置页 Ctrl+F 不打开隐藏笔记的查找栏 |
| 同上，已有 | 查找替换仅在相关快捷键查询浮层，浮层仍优先处理按键 |
| `tests/e2e/workflows/archives-tabs.spec.ts`，已有 | E04 在途 Markdown 保存完成后，档案字段与正文都落盘并可重开 |
| 同上，已有 | E05 档案附件使用统一查看器，笔记 @ 引用与档案反链使用真实相对路径 |

## Lead 验收

- 清单决定：`done`（独立复审 `t1gm/report08.md` 结论 `APPROVE`；已双亲合入整合分支 `feat/workbench-delivery-integration` `c4f3040f7`，`wt-slot-2` 回收复用至下一票 A08）。
