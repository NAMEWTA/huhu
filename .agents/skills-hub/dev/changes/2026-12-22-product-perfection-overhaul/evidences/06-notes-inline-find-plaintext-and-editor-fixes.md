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

## 2026-12-23 补验

Windows 独立桌面，整合树 `a4a190e3e`，单 worker。`tests/e2e/knowledge/i18n-zh-hans.spec.ts -g 'H03：'` 首跑 2 过、1 失败：切换英文后批注面板实际显示无批注时的选文提示，而测试仍找 `Add comment`。核对 `CommentsPanel.tsx` 和中英文 `messages.po` 后，`e4ea3132a` 改验中文空态 → 英文空态 → 中文空态，保留编辑器实例、语言落盘、未保存文本和源文件检查。`-g 'H03：设置即时切换'` 复验 1/1 通过。另 `workflows/u02-shell.spec.ts -g 'U02 工作台侧栏'` 首跑 1/1 通过。见主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/w1-alignment-{01,02}/out.log`。档案引用跨票修正仍需排除类型模板，见 `t1gy/report03.md` F3。

## 原实施分支结论

A06 全部交付与两轮独立审查闭环（复审 `APPROVE`，上游 `open-knowledge` 零修改），已双亲合入 `feat/workbench-delivery-integration`（`c4f3040f7`），**验收通过**。

## 整合树档案引用复核

`7c5ec87fc` 限定可引用对象为记录目录及其内部内容。Windows resources.test.ts 隔离两个未用日期控件时，先复现模板误入（3 过、1 失败），后 4 过。隔离已经撤回。详见 t1h1/report03，待独立复审、原环境复测、重建后 E05 实测。
- t1gy/report06 静态通过。另列同名嵌套附件、延迟候选与 Wiki 建议路径的验证边界，未作运行结论。

- Lead 确认 `6bbeae09f`、`7c5ec87fc` 的共享候选、单测和 E05 修正归 A06/A10 跨票整合，整合索引单写入，未与实施分支并写。Windows 12:18 实跑 `pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/resources.test.ts` 4/4，失败、跳过均为 0，未隔离 UI 依赖。整合树 `7c5ec87fc`，仅另有 A05 四文件在修及未提交文档，见主检出 A 临时目录 `w1-f3-resources/out.log`。实际界面 E05 仍须重建后复验。
### 2026-12-23 Windows 整合复验

Lead 在 `feat/workbench-delivery-integration` 的 `a9b99ddd4336aa48c5e1a9257b77fdc0a808abcb` 上执行。仅本批文档另有变更。主检出 A 临时目录 `w1-repair-build-01` 对应 `pnpm --config.verify-deps-before-run=false build`，退出 0，含桌面打包前构建与样式核对，A/B/C 均 0。随后 `w1-f123-e2e-01` 通过共享验证槽、独立桌面运行 Playwright，单 worker 共 11 过，0 失败，0 跳过。筛选、命令和原始结果见总编排临时目录同名 JSON、本次 out.log 和 monitor.log。仅覆盖下列本票相关场景。
- `tests/e2e/workflows/archives-tabs.spec.ts` 2/2。E05 核对档案附件与引用，U04 核对冲突不写、修正后改名保留记录、子目录与 Markdown 标签。仅覆盖此次候选筛选和档案关联回归。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

[Windows 分段验证](../../2026-12-22-workbench-delivery-program/source/windows-unit-af29cfd2e.json)。源码及富文本撤权、末字交接与普通文本写保护。Web 当前文件临时失败的旧实现可编辑却不能保存，已在原页重试并按 v1 送出一次完整草稿，确认后清退本地草稿。真实渲染待核。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

[Windows 真实编辑](../../2026-12-22-workbench-delivery-program/source/windows-journeys-af29cfd2e.json) w30-bridge 11/11，覆盖并发手动保存、停放后组合输入、档案未知草稿恢复或丢弃、三种模式切换、重开、迟到回执。w30-zh 1/1。另见 [L3 实际写回](../../2026-12-22-workbench-delivery-program/source/windows-e2-editor-af29cfd2e.json)，草稿与文件核对通过。

## 2026-12-26 · Windows 整合版 62aff085f

[Windows 桌面编辑及退出](../../2026-12-22-workbench-delivery-program/source/windows-journeys-62aff085f.json) 35 过 2 败。[200 轮切换附表](../../2026-12-22-workbench-delivery-program/source/windows-editor-resources-62aff085f.json) 12 份笔记依次与 PDF、HTML、文本互切。第 12/200 轮监听数 643/643、节点 2355/2366、堆 34152380/35735860 字节。末轮 201 个累计 Worker、0 个存活，未观察到意外请求。C06 结算待定退出时，自动写入和手动保存两种模式的关窗磁盘均符合预期，重开后两者均未看到保存回执，后续草稿回读不能计入。主窗比通知组件先挂载，待 5b3d32578 延后到工作台加载成功、再重验原限。

## 2026-12-26 · Windows 实机与边界复验

部分。62aff085f 的输入和保存回读 37/37，打开与保存仍慢。92d56b457 实机退出重开、落盘和提示 2/2。待同版。 见[退出回执](../../2026-12-22-workbench-delivery-program/source/windows-journeys-92d56b457.json)。

## 2026-12-27 · Windows 工作台定向复核

[首开拒绝与同页重试](../../2026-12-22-workbench-delivery-program/source/windows-unit-b093ad7e6.json)核对当前会话可保存、批注不重放旧选区和同名重绑。长文与批注各一份有效样本，105002 项大库未启动，见[桌面记录](../../2026-12-22-workbench-delivery-program/source/windows-journeys-fc5c6590f.json)。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

大文档在首个会话快照选择默认模式，显式切换保留。[边界反例与复验](../../2026-12-22-workbench-delivery-program/source/windows-unit-1c8b83d02.json)及[独立桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c8b83d02.json)的 1 MiB 和 5000 段 2/2、附件批注 12/12，后者保留原页失败重试。

## 2026-12-27 · 18:09 · 末行提醒、编辑器回焦和批注路由

b8f099d28 经 5c00656c8 合入。连接、路径和会话代次隔离回调，菜单与弹窗改用已提交的动作，保留原文、撤权、选区和端口。旧实现中菜单切到弹窗再关闭，子树渲染四次，挂起草稿也会拿到新回调。[单测与构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-5c00656c8.json)10/10。Windows [首轮实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-5c00656c8.json)文件树八组通过，三条笔记旅程两过一败。新建后可编辑的正文未获焦点。独立审查还发现重命名挂起时旧批注提前指向新文件。[回归与焦点时序](../../2026-12-22-workbench-delivery-program/source/windows-editor-boundary-5c00656c8.json)保留了两类反例。

三次请求均早于原生弹窗解除模态，早了 90、108 和 55 ms。44a06c05a 经 bee0697fb 合入，等 open 移除并确认正文获得焦点。新建操作检查实际表单关闭，保留正文焦点断言。[10 项通过，行数 859 超过 856](../../2026-12-22-workbench-delivery-program/source/windows-unit-bee0697fb.json)。981d7e0bc 经 b21f263db 合入，批注、页面和文档列表使用同一批已提交路径和保存回调。[单测 7 过 1 败](../../2026-12-22-workbench-delivery-program/source/windows-unit-b21f263db.json)，挂起期路径已正确，测试尚未等到 React 恢复新稿。6f7bd658f 经 ccebc2cfd 合入，等待渲染及恢复，聚焦和取消观察放入现有新建操作模块。[18 项、行数、类型与双构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-ccebc2cfd.json)通过。[Windows 独立桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-ccebc2cfd.json)新建、撤销、菜单、批注、只读、切库等 10/10。[原时序复测](../../2026-12-22-workbench-delivery-program/source/windows-editor-focus-ccebc2cfd.json)3/3，均在解除模态后请求正文焦点。

## 2026-12-27 · 18:38 · 文件树启动探测与目录删除缺口

6ef9fc504 经 4bfaa66ee 合入。新建请求仅由首次选中目标的界面接手，切走取消等待。严格模式从 A 切至 B 再回 A 不再抢焦点，新建 C 后接续 D 仍可聚焦。独立审查复核了交接和取消。[12 项单测、笔记和根工程类型检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-4bfaa66ee.json)通过。0666ce5e0 的[新建、源码、菜单和关联任务](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0666ce5e0.json)通过。

## 2026-12-27 · 19:13 · 已切至独立检出，目录提交时机与分片前提复验

[目录提前写入](../../2026-12-22-workbench-delivery-program/source/windows-journeys-folder-boundary-c8e9198d3.json)对照[确认后目录与首次列举](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f6ff2aad9.json)，Windows 桌面 6/6。独立复核新增空树与标签过滤边界，尚待验证。

## 2026-12-27 · 19:51 · 首次打开、组字和新一轮 Windows 分片

[空树及同名反例](../../2026-12-22-workbench-delivery-program/source/windows-input-investigation-8125fba52.json)和[首次列举与原目录操作](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9301c344e.json)。首次取消时空树卸载，改验实际 DOM 缺席。
