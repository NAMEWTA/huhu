# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d7
- task — task03.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\task03.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\report03.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\04-notes.md（交回前未见该文件，由 Lead 维护）
- 执行结果 — done（U04 实施交回，待 Lead 验收和 W04 联调）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。已核对 HC_TERMINAL_ID、topic.md 和 manifest.tsv。
- 任务基准 — dec2140225f694db4b942df912fc0a4daed8f47b。共享分支在实施期间有其他提交，实际父提交为 87ed3cc2ee29d974e273f64a8e03b1d2355b677a。
- U04 提交 — 479bf6dc1821db2e2e7ae5099c1ff0d04dcbe37b。使用 git -c core.symlinks=false commit --only -- 逐一列名。仅涉及下列 25 个文件。未改后端、生成契约、全局样式及业务验收报告，未合并、推送、再派发或清理。
- 观察方式 — 从本终端交回源码与提交信息，无附件。依据主树 04-notes、设计、J05、J18–J20、M03/M04 及 P7 场景源码，包含主页快捷操作、资料树各分类、三种编辑模式、各新建和菜单、查看器、Wiki、记忆、档案与子目录。按主树 zh-modern-web-guidance 先 search 再 retrieve，涉及搜索、输入法、对话框归焦、面包屑、键盘和响应式布局。未运行原型或产品。
- 笔记入口 — 注册 notes.new，经工作台导航守卫进入知识库，复用 NewNoteDialog 选择目录、模板和正文。首次挂载等待宿主能力与可写状态。工作台标题新建沿用导航路径。
- 资料与会话 — 五项切换、路径和标签筛选、显式全文查找、编辑会话内按行查找并定位源码。复用会话保存、冲突和编辑器接口。全文从 vault.search 前 200 条中按当前分类筛选，文内最多显示前 100 个匹配行。
- 档案 — 档案内调整字段定义，正文与 Markdown 共用 index.md 会话。根目录使用 archives.read，子目录用 vault.list 分页，支持逐级进入、四种写入、返回、改名和移除。每条记录分别保留路径。
- 知识 — 对 Wiki 和记忆分别展示命中、修订、覆盖缺口和分页。知识查询只有明确选中原文才检索原文，缺口不触发原文回查。受邀 Web 不进入候选审核，桌面端按权限提供审核和资料库全文索引重建入口。

### 提交文件

- packages/workbench-app/src/workbench.tsx
- packages/workbench-app/test/settings-pages.test.ts
- packages/workbench-app/test/workbench-plugin-filter.test.tsx
- plugins/notes/src/ui/KnowledgeAgent.tsx
- plugins/notes/src/ui/KnowledgeMemory.tsx
- plugins/notes/src/ui/KnowledgeSearch.tsx
- plugins/notes/src/ui/NoteContextMenu.tsx
- plugins/notes/src/ui/NoteDialogs.tsx
- plugins/notes/src/ui/NoteDocument.tsx
- plugins/notes/src/ui/NoteExplorer.tsx
- plugins/notes/src/ui/NotesModule.tsx
- plugins/notes/src/ui/SourceMemories.tsx
- plugins/notes/src/ui/VaultTextIndex.tsx
- plugins/notes/src/ui/archives/ArchiveBrowser.tsx
- plugins/notes/src/ui/archives/ArchiveShelf.tsx
- plugins/notes/src/ui/archives/ArchivesSidebar.tsx
- plugins/notes/src/ui/archives/ArchivesViews.tsx
- plugins/notes/src/ui/archives/directory.ts
- plugins/notes/src/ui/i18n.ts
- plugins/notes/src/ui/index.tsx
- plugins/notes/src/ui/notes.css
- plugins/notes/test/archive-browser.test.tsx
- plugins/notes/test/archive-directory.test.ts
- plugins/notes/test/knowledge-detail-pane.test.tsx
- tests/e2e/workflows/u04-notes.spec.ts

## 阻碍与接续

- 提交无阻碍。只读核对 alignment-wiki 至 831d9cc2e，knowledge-read.ts 仍为 contractVersion 1，没有 reviewOnly。现行 recall.ts 的 auto 可能在 Wiki 未命中时查原文。U04 使用显式 wiki 与 memory 两路真实查询，各自排序和翻页。待 W04 提供联合召回后核对统一排序、去重、分页、覆盖与权限拒绝，再接单次联合路由。合入时注意 W01 在 KnowledgeAgent.tsx、KnowledgeSearch.tsx 的向量相关调整。
- 审核候选沿用现有所有者记忆查询并在当前页过滤，分页时不把首屏数量当总数。待 W04 接入服务端分页前 reviewOnly 过滤、候选计数、来源修订与鉴权联调。vault.reindex 只重建资料库全文索引。
- 普通文件沿用 notes.attach，支持非空 txt、csv、tsv、json、xml、yaml、yml。子目录附件按既有白名单和 25 MiB 上限，根目录使用 archives.addFile 的 50 MiB 上限。前端拦截当前页同名项，非当前页或并发外改仍由服务决定冲突或改名，按实际返回路径反馈。请 Lead 补验跨页重名、外改和受限路径。

### 未运行的验证

按 task03 的同机额度约定，未运行单测、Playwright、类型检查、lint、构建、安装、打包或视觉取证。没有运行通过结论。待 Lead 复核实际桌面和受邀 Web 的身份边界、慢保存与冲突、外改、删除恢复、跨工作区、输入法与选区、键盘归焦、窄屏长路径、主题字号密度、触摸与减少动效，并逐项对照 P7。

### 待 Lead 串行执行

在整合检出核对资源门槛与同机唯一验证名额后执行，每次一项。U04 新增 Playwright 用例如下。

- U04 快捷操作打开笔记表单，取消归焦、保存一次，标题新建只导航
- U04 五项分类键盘漫游，同名路径筛选、文内查找和全文回读
- U04 张三改字段和正文，校样目录四种写入、重名与返回不串档案

以下命令使用本批次约定的临时目录和缓存。

    $env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
    $env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
    pnpm exec vitest run packages/workbench-app/test/settings-pages.test.ts
    pnpm exec vitest run packages/workbench-app/test/workbench-plugin-filter.test.tsx
    pnpm exec vitest run plugins/notes/test/archive-browser.test.tsx
    pnpm exec vitest run plugins/notes/test/knowledge-detail-pane.test.tsx
    pnpm exec vitest run plugins/notes/test/archive-directory.test.ts
    pnpm exec vitest run plugins/notes/test/archive-type-editor.test.tsx
    pnpm exec vitest run plugins/notes/test/shell-state.test.ts
    pnpm exec vitest run plugins/notes/test/document-session.test.ts
    pnpm exec vitest run plugins/notes/test/explorer-deps.test.ts
    pnpm exec vitest run plugins/notes/test/attach.test.ts
    pnpm e2e tests/e2e/workflows/u04-notes.spec.ts --workers=1
    pnpm e2e tests/e2e/knowledge/session-archives.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/workbench-knowledge.spec.ts -g 'UX0[1-4]' --workers=1
    pnpm e2e tests/e2e/workflows/archives-tabs.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/viewers.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/ui09-professional-content.spec.ts -g 'AC4 OK' --workers=1
    pnpm e2e tests/e2e/knowledge/editor-s3-toolbar.spec.ts --workers=1
    pnpm e2e tests/e2e/knowledge/remembered-passages.spec.ts --workers=1

W04 合入后再按更新的契约和样例核对有记忆无 Wiki、过期、拒绝、受邀账户与原文请求边界。

    pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts --workers=1
    pnpm e2e tests/e2e/knowledge/knowledge-combined.spec.ts --workers=1

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/04-notes.md)。
