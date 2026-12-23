REQUEST_CHANGES

# A06 独立只读审查

Windows · t1gm / task07.md · t1gp / wt-slot-2 · `feat/a06-notes-inline-find`
审查范围为 `ad6545586804da4573b07026d15b124c1a3150c2..19c186ac780898761d322068baa7f9eec00c31ad`。下列行号均指后者。共 1 个 Blocker、2 个 Major、2 个 Minor。建议先修复跨块误删、档案预编辑写入与模态快捷键，再复验。

## Blocker

### B1 富文本跨行替换会删除两段之间的图片、Mermaid 图或空组件

- `packages/editor/src/rich/inline-find.ts:14-22,38-49,60-71`、`packages/editor/src/rich/InlineFind.tsx:92-96`。遍历只在非文本块为 atom 时清空 lastParent。空的非原子容器没有后代文本，前后两段仍是同一父节点，因而被拼成一个换行。实际替换区间却包含整个容器。单次和全部替换共用这一逻辑。
- 实际模型见 `packages/editor/src/vendor/open-knowledge/core/src/extensions/jsx-component.ts:16-23`，jsxComponent 是允许空内容的非原子块。使用项目 `server-bridge/md-manager.ts:1-9` 的 mdManager 和 schema 解析 `left\n\n![kitten](images/cat.png)\n\nright\n`，创建真实 EditorState，查询 `findRanges(doc, "left\nright", false, false)`。实测返回 `[{from:1,to:14}]`，以 `joined` 替换并应用事务，序列化只剩 `"joined\n"`。图片引用已丢失，未操作图片文件。中间换为 Mermaid 围栏图或 `<Card title="Card" />` 结果相同。换成分隔线或有内容的表格则没有命中。
- `packages/editor/src/rich/inline-find.test.tsx:132-141` 只造了叶子 rule，无法检出此例。建议在 Huhu 映射层确认文本块同父且结构上直接相邻，遇到被跳过的块即断开，应用前拒绝跨受保护节点的范围。用实际 schema 覆盖单次、全部、合法相邻段落、CRLF 和撤销，断言受保护块原样保留，只有非法命中时不生成写入。无需变更上游。

## Major

### M1 档案正文未传递组合状态，自动保存可写入随后取消的输入

- `packages/editor/src/rich/RichMarkdownEditor.tsx:232-267,291-295,607-615` 改为组合期间也同步交付 Y.Text。新的写入保护依赖 `plugins/notes/src/ui/documents/DocumentSession.ts:11,529-574,1045-1065` 的组合端口。普通笔记在 `plugins/notes/src/ui/NoteDocument.tsx:194` 传入了它。
- `plugins/notes/src/ui/archives/ArchiveRecordView.tsx:13-17` 默认开启自动保存。`plugins/notes/src/ui/archives/ArchivesViews.tsx:762-795` 的 BodyEditor 经 `packages/editor/src/rich/compact.tsx:73-86` 复用同一编辑器，在第 770 行仅注册 flush，随后将正文写回整份档案会话。原来编辑器会推迟组合期交付，本次移除该保护后，此入口无法判断组合仍在进行。
- 内存复现使用实际 DocumentSession 和记录 notes.save 入参的模拟引擎。基线 `base`，模拟组合中交付 `base-ni`，停留 850 ms，取消回 `base`，再等 850 ms。按档案接法在取消前已收到一次 `base-ni`，取消后又收到 `base`。注册组合端口并通知结算的对照组两阶段均为零次。此为会话层复现，未操作系统输入法或真实档案。
- 保留同步交付，档案应将同一 editor 作为 attachDrainer 第二参数，并沿用解绑。该调用点在本票列出的可写范围外，需由 Lead 协调最小修复范围。`plugins/notes/test/document-session.test.ts:1554-1584` 已显式提供端口，需补档案入口集成用例，长组合期间零写入，取消回基线零写入，确认后只写最终值。

### M2 查找栏可截获原生模态对话框的快捷键

- `packages/editor/src/rich/InlineFind.tsx:108-130` 在 window 捕获阶段拦截按键。外部目标仅排除部分输入节点和显式角色，`packages/editor/src/vendor/open-knowledge/app/src/lib/overlay-layers.ts:1-17` 依赖 data-state 等标记。宿主 `packages/ui/src/components/Dialog.tsx:152-156,251-273` 用原生 dialog.showModal()，隐式角色不会匹配属性选择器，浏览器对背景的隐式惰性也不会给编辑器祖先添加 inert 属性。
- 静态反例见 `plugins/notes/src/ui/NoteDocument.tsx:387-389,423-448`。打开冲突差异对话框，焦点落在“关闭”按钮，背景编辑器仍挂载且占有布局。Ctrl+F 可触发背景查找。若原已展开查找栏，Esc 会先被该监听器取消并关闭背景栏。未在浏览器实跑。
- 建议按宿主模态归属让出按键，覆盖原生 dialog 内的按钮和非输入目标。`tests/e2e/knowledge/editor-parity-closeout.spec.ts:172-185` 人工创建带 data-state 的菜单，需补真实 Dialog 断言，确保 Esc 只关顶层、背景查找状态不变。

## Minor

### m1 引用菜单新增路径样式未限定作用域

`packages/editor/src/editor.css:81-124,153-158` 的查找样式有 .ok-root 限定，新增 .editor-ref-path 全局匹配。`packages/editor/src/rich/at-reference.ts:61-63,126-139` 经 `packages/ui/src/components/host-ui.ts:9-19` 把菜单挂到工作台、body 或对话框。单独给选择器加祖先前缀可能使实际菜单失去截断效果。建议在弹层建立局部作用域并验证两种宿主，至少将规则限定到该菜单并说明例外。未发现当前同名冲突。

### m2 Mermaid 测试不能识别临时容器泄漏

`packages/editor/test/host-lifetime.test.tsx:7,50-61` 的 mock 只返回 SVG 字符串，卸载后仅查 body 中的 svg。即使删掉 `packages/editor/src/MermaidBlock.tsx:41-50` 的 container.remove()，空 div 仍可通过断言。实现当前有 finally 清理。建议捕获 render 的第三个参数，分别在成功、拒绝和卸载后迟到完成时检查容器已经断开连接。

## 其余契约与测试核对

- 范围与红线。对照 A06 原票、spec、蓝图 B6/B7 和 M04/F29、实施任务及回执。34 个文件，新增 1360 行，删除 287 行。WikiArticle 实际在 KnowledgeWiki.tsx。未发现超范围实现、提前拆分 A19、兼容别名、新增 any 或 TODO。两端 `packages/editor/src/vendor/open-knowledge` 的 Git 树均为 `c53f16c2787bfe50c7c77ed3e076bfce5e8b6199`。
- 会话。`plugins/notes/src/ui/NoteDocument.tsx:265-271` 先同步 setText，300 ms 只延迟派生信息。`plugins/notes/src/ui/documents/DocumentSession.ts:1045-1065,1174-1192` 保留组合结算恢复和 syncPoll 断流补偿。普通笔记接线正确，M1 为共享编辑器另一入口。
- B6。`packages/editor/src/rich/RichMarkdownEditor.tsx:634-647` 和 `InlineFind.tsx:82-130` 按文档绑定，三视图原地打开，已移除旧跳源码模态。阅读及只读库禁替换。查询归一化 CRLF，大小写可选，全词沿用 ASCII \w 边界。组合键、229、Esc 回焦和替换前后切断撤销捕获均有路径。文档键更新、监听卸载及隐藏或 inert 检查可隔离普通换页，模态例外见 M2。跨块保护见 B1。
- 标注。`plugins/notes/src/ui/NoteDocument.tsx:87-95` 按已保存、无脏稿、无待核实写入及原文精确命中过滤。`packages/editor/src/rich/editor-marks.ts:15-72` 和 `remembered-passages.ts:27-45` 分离两层装饰、复用注册。重叠、编辑清除和撤销恢复见 `inline-find.test.tsx:143-202`。
- B7。`plugins/notes/src/ui/viewers/TextFileView.tsx:19-51,68-106,115-180,203-221` 与 `EncodingConversion.tsx:52-57` 分开处理编码预览与混合换行显式统一。Mod+S 经 loaded、可写、非待核实及 dirty 门控，error 映射为 dirty 供重试，保留原回执核实与冲突差异入口。`plugins/notes/src/ui/NoteExplorer.tsx:227` 按 canCreate 控制目录新建。`packages/editor/src/plain/PlainTextEditor.tsx:58-79,96-141` 用 Compartment 更新权限、行分隔符并保留视图和撤销历史。
- 稳定性。`packages/editor/src/rich/OkRoot.tsx:88-135` 已激活语言直接就绪，`RichMarkdownEditor.tsx:125-143,634` 提供边界重置及重试。`at-reference.ts:30-49,93-102,181-193` 导航只更新新旧项并维护 aria-activedescendant，候选重建仍用 replaceChildren。`packages/editor/src/host/routes/comments.ts:120-143,173-197` 按文档过滤。`packages/editor/src/rich/host-lifetime.ts:1-28`、`comments.tsx:44-51` 管理 hash 监听和只读持有者。Mermaid 串行渲染并按主题初始化。
- 阅读与预览。`plugins/notes/src/ui/KnowledgeWiki.tsx:341,625-665` 保留同页键、记录滚动并观察内容尺寸。`NoteDocument.tsx:288-297` 下载 URL 延后 30 秒释放。`viewers/HtmlPreview.tsx:72-111` 按请求身份先移除旧框架，桌面迟到授权按各自 nonce 撤销。Web 路径可确认中止请求，未验证服务端授权失效。
- **根 Vitest 会收录新增测试。** `vitest.workspace.ts:3` 包含 packages/*，`packages/editor/vitest.config.ts:5-9` 继承默认 include，`src/rich/inline-find.test.tsx` 匹配默认 test.tsx 模式，未落入 vendor、e2e 或 harness 排除范围。这是配置核对。实施者还单独报告该文件 9/9。现有用例对查找、替换、撤销有实际断言，但不能证明 B1 安全。E2E 已检查 `tests/e2e/knowledge/editor-parity-closeout.spec.ts:28-131,172-185`、`comments-s4.spec.ts:324`、`tests/e2e/workflows/u04-notes.spec.ts:289-307`、`viewers.spec.ts:41-112`，含原地查找、保存及文件回读断言，未执行。

## 验证边界

- 本审查在 Windows 以 git status、git diff --shortstat、git diff --check、git show 和 git rev-parse 核对指定提交、调用链、配置及测试。差异格式检查通过，目标检出干净。经 `with-verify-slot.mjs -- node -` 执行内存探针，B1 用项目解析与真实事务配合模拟视图，M1 用模拟组合通知和存储引擎。两个反例均复现，未写业务数据。
- `t1gp/report07.md` 记录实施者 9 文件最终 191/191、定向 Oxlint 和两项 CSS 检查通过。首轮组合用例失败 2 项，修正队列检查后通过。CSS 首次两个类名前缀失败，修正后通过。该结果未覆盖上述反例。
- 本人未运行 Vitest、Playwright、完整类型检查、构建、打包或桌面视觉及真实 IME 验收。没有运行中或中途跳过的验证。未改源码、未提交、未派发。返修后应先验证 B1、M1、M2 的真实入口，再由 Lead 串行核对相关 E2E。

## Lead 验收

- 清单决定：`done`（采纳全部 5 项审查意见：B1 Blocker + M1/M2 Major + m1/m2 Minor；已追加授权 `plugins/notes/src/ui/archives/ArchivesViews.tsx` 接入组合态端口并派发 `t1gp/task08.md` 逐项修复后复审）。
