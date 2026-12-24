# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task07.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task07.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report07.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\06-notes-inline-find-plaintext-and-editor-fixes.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

- Windows，工作目录 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，分支 `feat/a06-notes-inline-find`。
- 接票时整合基线及直接父提交 `ad6545586804da4573b07026d15b124c1a3150c2`。本次提交 `19c186ac780898761d322068baa7f9eec00c31ad`，共 34 个文件。核对暂存清单与树对象，提交前后差异检查通过，`git status --short` 为空。
- 依据 A06 原票、规格、蓝图 B6/B7、M04/F29 及原型 `32a9bf4d` 的 `renderNotesView` 和 `notes-*` 行为。实现前按 Modern Web Guidance 完成 search 与 retrieve，核查组合输入、键盘、焦点、文本范围和 DOM 更新。
- Open Knowledge 上游目录保持 `44a2e0a` 基线，查找样式在 `.ok-root` 内。锁文件、其他插件及业务 Change 均未改动，未拆分 A19 文件。未合并或推送。

### 行为与代码位置

1. `packages/editor/src/rich/InlineFind.tsx`、`inline-find.ts`、`editor-marks.ts` 和 `RichMarkdownEditor.tsx` 共用一套查找栏。工具栏和 Mod+F 原地打开，保留当前视图。支持跨行、大小写、全词、前后跳转、IME 与 Esc 回焦。源码用 CodeMirror 坐标，富文本按可见文本映射，阻止跨非文本块或表格单元格替换。阅读和只读库禁用替换。可写替换走编辑器事务并隔离撤销。已删除 `NoteDocument.tsx` 旧查找模态及跳源码路径。
2. 标注和查找各自持有装饰层。仅向编辑器传入已保存、无待核实写入且原文精确匹配的标注。编辑清除、撤销恢复时复用原插件。Y.Text 事务同步交给会话，300 ms 仅用于派生信息。组合中自动写盘等待结算，显式保存和退出仍按原协议。保留 `DocumentSession.syncPoll` 断流补偿。
3. 纯文本与 HTML 源码共用 `TextFileView`。不支持编码时先预览再明确转码，混合换行时允许显式统一 LF 或 CRLF，保留 BOM 并遵循自动保存设置。Mod+S 限本地可写脏稿，待核实期间调用 `verifyPendingWrite`，保留冲突差异入口。目录新建受 `canCreate` 控制。CodeMirror 通过 Compartment 热切权限和行分隔符。
4. 已激活语言的 OkRoot 直接渲染，Boundary 随文档、内容或模式恢复且可重试。@ 菜单按键只更新新旧两项及 aria-activedescendant。批注重新定位仅查目标文档。hashchange、只读持有者、Mermaid 配置与临时容器按生命周期管理。OkExplorer 在完整目录刷新时清理失效路径。
5. WikiArticle 实际位于 `plugins/notes/src/ui/KnowledgeWiki.tsx`。同页状态刷新保留阅读位置，重新校验正文可见性。Markdown 下载 URL 延迟 30 秒释放。HTML 预览按请求区分授权，旧框架先卸载，迟到授权单独撤销。

### 定向验证

在上述提交对应的工作区差异上，按派发锁逐文件串行执行。启动前检查可用物理内存与 C、D 卷，复验约 33 GiB 可用内存，C 卷余 43 GiB、D 卷余 249 GiB，NTFS 无 inode 用量。下表每个文件单独执行一次命令，修复后对受影响文件复验。Oxlint 覆盖提交中全部 33 个 TS、TSX 文件。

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
git diff HEAD^ HEAD --check
```

| 测试文件 | 最终通过 | 覆盖内容 |
| --- | ---: | --- |
| `packages/editor/test/plain-text.test.tsx` | 19/19 | 只读热切换保留视图、选区与撤销，删至单行后仍能撤回 CRLF，BOM、JSON |
| `packages/editor/test/comment-routes.test.ts` | 17/17 | 批注创建、版本、选区路径、同 ID 异文档拒绝及定位 |
| `packages/editor/src/rich/remembered-passages.test.ts` | 2/2 | 跨格式和段落标注、歧义及改写拒绝 |
| `packages/editor/src/rich/inline-find.test.tsx` | 9/9 | 三模式及只读库、组合输入、跨行、CRLF、上下跳转、回焦、单次及全部替换撤销、标注重叠、插件复用、异常重试 |
| `packages/editor/test/compact-agent-highlight.test.tsx` | 3/3 | 正文与评论的 @ 菜单节点复用、活动项语义、撤权和代理高亮 |
| `packages/editor/test/host-lifetime.test.tsx` | 3/3 | 单个 hash 监听及释放、只读持有者幂等释放、同主题 Mermaid 初始化及容器清理 |
| `plugins/notes/test/document-session.test.ts` | 123/123 | 同步事务、撤销回基线、IME 提交与取消、断流冲突、条件保存、草稿及回执 |
| `plugins/notes/test/text-file-view.test.tsx` | 5/5 | 编码预览、混合换行、只读、Mod+S、待核实与差异入口、目录权限、迟到的 HTML 授权 |
| `plugins/notes/test/crossfade-views.test.tsx` | 10/10 | 详情和检索切换、晚到结果、HTML 预览与源码切换及焦点 |
| 合计 | 191/191 | 最终失败 0，跳过 0，运行中 0 |

- 首次 CSS 类检查发现两个高亮类前缀不符，改用 `editor-find-match` 和 `editor-find-match-active`，同步更改选择器与断言。类名与重复检查均已通过，历史重复仍为 27 条。定向 Oxlint 退出码 0。
- 增补 IME 自动保存测试时，首次 121 例通过、2 例失败。组合尚未结算即读到磁盘正文“原稿ni”。在自动写入队列执行前核对组合状态，结算后恢复脏稿保存，复验 123/123。同步接收事务和断流补偿均保留。
- 非失败提示包括 Node DEP0190、Vitest workspace 弃用、jsdom 对 search 元素的提示、上游冻结表头未找到滚动容器与 Wiki 链接预热无法解析相对 /api/pages。定向测试使用合成事件，未作真实输入法或桌面视觉验收。

## 阻碍与接续

无实施阻碍。按派发要求未运行 E2E、构建、打包、全仓类型检查、全仓 lint、knip 或截图。请 Lead 在整合版本按单 worker 串行执行以下 Playwright 用例。

| Spec | 用例名 |
| --- | --- |
| `tests/e2e/knowledge/editor-parity-closeout.spec.ts` | 查找替换快捷键打开查找栏、定位下一个匹配并一次替换保存 |
| 同上 | 阅读与源码共用内联查找，跨行命中、组合输入与撤销保留 CRLF |
| 同上 | 设置页 Ctrl+F 不打开隐藏笔记的查找栏 |
| 同上 | 查找替换仅在相关快捷键查询浮层，浮层仍优先处理按键 |
| `tests/e2e/knowledge/comments-s4.spec.ts` | D02 只读 Vault 内可查看和定位已有线程，评论操作与磁盘写入均被拒绝 |
| `tests/e2e/workflows/u04-notes.spec.ts` | U04 五项分类键盘漫游，同名路径筛选、文内查找和全文回读 |
| `tests/e2e/workflows/viewers.spec.ts` | F01 / F02：TXT / JSON 编辑写回原文件；无效 JSON 不被清空；格式化是显式动作；BOM / CRLF 保真；非 UTF-8 只读 |
| 同上，已有用例 | F04 / F10：关闭旧 HTML 后迟到签发被撤销，新页的 iframe 与内容保持 |
| `tests/e2e/knowledge/editor-s3-parity.spec.ts`，已有用例 | B07：IME 组合输入（CDP 合成，非真实输入法）——组合中不提交、提交后落盘、取消不留残余 |
| `tests/e2e/knowledge/session-flush.spec.ts`，已有用例 | C06 停放恢复读盘在途时保留富文本组合输入，条件保存仍保护磁盘新版 |
| 同上 | C06 停放恢复读盘遇到组合输入时，磁盘回退也只自动保存提交后的文字 |

另请在真实宿主核对切标签首帧、Wiki 同页刷新后的滚动位置与 Markdown 下载完成。发版前由 Lead 执行包含编辑器样式冲突检查的构建。

## Lead 验收

- 清单决定：已核对提交 `19c186ac7` 与独立审查报告 [t1gm/report07.md](../t1gm/report07.md)（`REQUEST_CHANGES`：B1 Blocker + M1/M2 Major + m1/m2 Minor）。暂不合入整合分支，现派发 `t1gp/task08.md` 逐项返修并追加授权 `plugins/notes/src/ui/archives/ArchivesViews.tsx` 最小接线后复审。
