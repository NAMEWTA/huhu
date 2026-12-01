# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity
- terminal_address — t24g
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24g/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24g/report01.md
- 业务验收报告 — 由 Lead 整合验收后统一更新 #18 各票与 U03
- 执行结果 — blocked。主要界面重构已提交，可进入整合验收。已有记忆逐条手动加入核心受到现有写入合同限制，详见「阻碍与接续」。

## 成果与运行指针

- 提交 — `56ba9a21f0767fc1ae0d00443572bf66d5f66489`，分支 `wave2/knowledge`，基线 `aae880c1`。提交后工作树干净。
- 对照来源 — #18 已确认原型 `9779354c`，指纹 `a6d49fdd799b6f52ae6e5ebfcbd456c99830b9ce77d8377ffb90d84b483a327a`，以及 U03 K1–K4。查阅派工单列出的 11 张参考截图。
- 知识库 — 下划线图标页签和 Wiki、审核计数。整理计划状态、立即整理和模型设置移到同一顶栏。文件资源管理器在 Wiki 和记忆视图继续显示。
- Wiki — 状态摘要、分组目录、首页 KPI、最近尝试与最后成功分列。构建页读取真实流水线阶段、manifest、模型用量及自动化发生，支持取消、重试及完整重建。页面按 Current picture、生成内容、人工覆盖和人工段落组织，来源带准确修订，更新预览展示三方差异。新增桌面只读 `wiki.activity`，`wiki.pages` 增加冲突和缺口计数。
- 记忆 — 图标页签、紧凑筛选、36 px 表格、空态和响应式详情。详情含概览、来源原句、双时态时间线和更正流程。审核包括三步详情、批量操作、冲突裁决和吸底操作栏。检索、来源、核心 L0、Skills 草案、Agent 接入与遗忘流程对接既有能力。
- 全部资料 — 核对文件分类、系统回收站、正文上方属性与 YAML 标签入口。普通笔记支持「记住所选」和唯一原句定位。附件可打开同一来源检查器。原句失效或无法唯一定位时提示查阅绑定修订。
- 写入范围 — `plugins/notes/` 和 `tests/e2e/knowledge/`。业务验收由 Lead 签收。

### 改动文件

- `plugins/notes/src/ui/` — `KnowledgeAgent.tsx`、`KnowledgeControls.tsx`、`KnowledgeJobs.tsx`、`KnowledgeLifecycle.tsx`、`KnowledgeMemory.tsx`、`KnowledgeSearch.tsx`、`KnowledgeSkills.tsx`、`KnowledgeSources.tsx`、`KnowledgeVaultPurposes.tsx`、`KnowledgeWiki.tsx`、`NoteDocument.tsx`、`NoteInspector.tsx`、`NotesModule.tsx`、`SourceMemories.tsx`、`documents/useFlushedMode.ts`、`notes.css`
- `plugins/notes/src/engine/` — `knowledge/forget.ts`、`knowledge/jobs.ts`、`knowledge/package.ts`、`wiki/capabilities.ts`、`wiki/compiler.ts`、`wiki/pipeline.ts`、`wiki/read.ts`、`wiki/restore.ts`、`wiki/store.ts`、`wiki/sync-policy.ts`
- `plugins/notes/src/shared/wiki.ts` 与 `plugins/notes/test/knowledge-wiki.engine.test.ts`
- `tests/e2e/knowledge/` — `knowledge-combined.spec.ts`、`knowledge-plans.spec.ts`、`memory-lifecycle.spec.ts`、`remembered-passages.spec.ts`、`unified-recall.spec.ts`、`wiki-first-build.spec.ts`、`wiki-maintenance.spec.ts`

### 定向验证

| 命令 | 最终结果 |
| --- | --- |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts` | 6/6 通过。新增断言核对模型用量、构建阶段、冲突与缺口、带引用的生成区。 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/notes/test/knowledge-jobs.engine.test.ts` | 3/3 通过。首次有一个提取用例碰到「该计划已有正在运行的发生」，原命令复跑通过。 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/notes/test/knowledge-source-passages.engine.test.ts` | 2/2 通过。核对原句持久化、位置变化和来源撤权。 |
| `git diff --cached --check` | 通过。 |

Wiki 单测有一次进程收到 SIGTERM，另一次发现恢复模块仍使用移位前的生成区读取入口。修正导入并复跑，6 项均通过。

### Lead 串行 E2E

路径均在 `tests/e2e/knowledge/` 下。

| 文件 | 用例 |
| --- | --- |
| `wiki-first-build.spec.ts` | M09a Wiki 构建可查看准确来源并保留并发编辑草稿 |
| `wiki-maintenance.spec.ts` | M9b Wiki 从版本面板恢复受权修订并保留人工段落 |
| `unified-recall.spec.ts` | M04 知识库保存记忆并在审核队列拒绝候选 |
| `remembered-passages.spec.ts` | M11 已记住原句在重开后高亮，来源侧栏可反查记忆并提示选区失效 |
| `knowledge-plans.spec.ts` | M07a 暂停的知识整理从知识库运行一次并在自动化中心删除 |
| `memory-lifecycle.spec.ts` | M8 Linux 系统回收站还原不会复活已遗忘的记忆，无关笔记仍可还原 |
| `knowledge-combined.spec.ts` | M11 组合 2 同名双机历史撤权后，MCP 与 CLI 仍按同一准确版本读取 Wiki。M11 组合 3 系统回收站还原后墓碑继续约束查询、Wiki 与导出。 |
| `skill-review.spec.ts` | M10 工作台审核固定技能 hash，修改工作副本与撤证有可见状态 |
| `vault-purpose.spec.ts` | M11 目录用途继承和撤回同时约束桌面、邀请 Web、CLI 与 MCP |
| `system-deletion.spec.ts` | U03 Linux 笔记和文件夹进入系统回收站，系统外部还原后重新出现在文件树 |
| `editor-s3-properties.spec.ts` | U03 标签仅来自 YAML，受管属性在富文本中只读 |

### Lead 视觉验收

- 1280×800 对照 `j2-1`、`j2-2`、`j3-1`、`j4-1`、`j4-3`、`j4-5`、`j5-1` 和 `j12-1` 至 `j12-3`。检查顶栏密度、空列表、选中行、证据原句、日期弹层、审核吸底操作、构建部分覆盖和版本对比。
- 800×600 核对文件树仍可用，页签横向可达，记忆详情可关闭，关闭后焦点返回列表。检查右侧来源栏短视口滚动及日历弹层的两次 Esc。
- 1920×1080 对照 `all-1920-knowledge.png`。检查属性和正文间距、文档与附件来源侧栏及来源精确定位。再对照只读邀请 Web 及浅色、深色主题。

### Modern Web Guidance

执行了 `search` 和 `retrieve`，覆盖 `dialog`、`viewport-aware-dropdowns`、`forms`、`responsive-table`、`css-layout`、`tabs`、`accessibility`。桌面依赖 Electron 44.9.1，对应 Chromium 152.0.7977.167。共享界面采用 Baseline 能力及现有组件回退。

- `dialog` — 我复用了以原生 `showModal()` 打开的 `Dialog` 和 `FormDialog`，保留命名、Esc 和焦点返回（“DO use `dialog.showModal()` when opening from script”）。
- `viewport-aware-dropdowns` — 我复用了带碰撞检测的 `Popover`，用其可用宽高限制筛选弹层（“To prevent the panel from being cut off at the edge of the screen”）。
- `forms` — 我沿用 `Field` 的可见标签、`htmlFor` 和共享日期输入，提交按钮通过表单 ID 关联固定底栏（“always associate `<label>` with its input using `for` and `id`”）。
- `responsive-table` — 我用 `DataTable` 保留原生表头和键盘可达的滚动区，空列表直接呈现空态（“Use standard `<table>` elements with `<thead>`, `<tbody>`, and `<th>` elements”）。
- `css-layout` — 我按实际内容宽度切换 Wiki 分栏和记忆抽屉，给 Grid 轨道指定收缩下限（“Set `min-inline-size: 0` ... on flex items that contain long unbreakable content”）。
- `tabs` — 我复用共享的漫游焦点与手动激活，窄窗保留单行滚动，避免方向键经过时反复查询（“Keep tabs on a single row”）。
- `accessibility` — 我让关闭按钮含可读名称，给页签、详情、滚动表格标明语义（“Use the correct landmark”）。

### 未运行

- Playwright E2E、实际界面截图对照、键盘与输入法实测、邀请 Web 实机、Windows/macOS。
- 构建、打包、类型检查、全仓 lint、stylelint、knip 和全量单测。按派工单由 Lead 在整合候选上运行所需检查。

## 阻碍与接续

- 已有记忆的逐条「加入核心」缺现有写入能力。界面提供新建时加入、从已有核心移出及通过整理计划评估晋升。给已有条目添加逐条手动晋升需要放开派工单的引擎写入合同限制。
- 审核展示真实候选争议与证据待核状态。引擎在候选写入前过滤不安全内容，审核列表没有独立的隔离记录可展示。候选数来自当前授权查询页，超过返回上限时完整待审计数待补。
- 三方预览显示真实 base、人工和新生成文本。原型中直接选择生成块版本并裁决的模拟操作缺少现有写入合同，暂由编辑器与既有版本恢复流程处理。
- 模型用量来自当前进程的真实构建计量。重启后的历史仍显示自动化发生和状态，历史费用及阶段没有可用的持久化明细。

## Lead 验收

- 2026-12-01 Lead 核对写入范围（35 文件均位于 `plugins/notes/` 与 `tests/e2e/knowledge/`，提交 `56ba9a21`），定向单测通过（wiki 6/6、jobs 3/3、source-passages 2/2）。
- 已通过 `git merge --no-ff wave2/knowledge` 合并至 `main`（合并提交 `bf55f8f1`），并已回收终端 `t24g`、worktree `wave2-knowledge` 及分支 `wave2/knowledge`。
- 接下来由 Lead 在整合后的 `main` 上执行全量静态检查、串行 typecheck、构建、实机截图对照与 Linux 单测/E2E 验收。
