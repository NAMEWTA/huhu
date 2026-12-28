# A06 知识库三视图统一内联查找、纯文本视图补齐与编辑器稳定性修复验收报告

## 2026-12-28 · 真实编辑器的首挂和字节保留

`aadc16aa4f01d59bce7e759c5895b05a74c0ee19`，Windows 独立桌面。桌面和 Web 构建后，单 worker 运行 tests/e2e/knowledge/ 下 editor-s3-large 和 editor-s3-properties 的 `S3：|H01 BOM|B09/C03/F02`，6/6 通过，无失败或跳过。覆盖 1 MiB 源码优先切实时预览、5000 段输入立刻切视图与文件、属性和未保存正文合并、坏 YAML 保稿、BOM 与 CRLF 保留、混合换行字节与坐标。该组验证功能，不能从用例总耗时推断输入分位。

## 2026-12-28 · 同步正文首挂与文件换行

`d8fa61d70` 主检出叠加真实编辑器夹具，首轮两例分别捕获切换字号时一次多余的全文换行转换，以及就绪文档仍插入一次加载提示。修复 `39e689a65` 把首次观察基线交给同步后的 Y.Text，宿主送回刚交付的值时不再扫描全文。只有富文本已就绪且正文和会话相同才直接挂载。停放后旧值先走外部替换。源码优先、换行包络、撤销与写入回执沿用原行为。

Windows 独立桌面，`35b1294f7` 叠加本轮变更，逐文件执行 Vitest。rich-file-session 两项先通过，独立审查后增加首次注册断言，重开已经是外部新正文，复测 2/2。provider-pool 2/2、markdown-file-envelope 4/4、source-view-admission 3/3、wiki-suggestion-scope 5/5、document-images 3/3、direct-raw-mdx-inflight 1/1、golden-roundtrip 259/259。测试环境滚动容器提示原用例改前改后均存在，尚待真实桌面验证。

## 2026-12-28 · 已有撤销历史、草稿恢复与遗忘

`1c59f72fa` 修复新稿中突然出现旧字的问题。源码和富文本均先作本地替换，再由外部整篇载入。撤销原先分别插回一份与两份旧字。现只在外部装载实际写入 Markdown 时清理文档历史，首次派生富文本不清理。Windows 独立桌面，Vitest 定向 golden-roundtrip B05 与 H06 8/8，含重做和跨模式，provider-pool 2/2，markdown-file-envelope 4/4。

`5bd222264`。在 Windows 主检出 `82be8685b` 上按文件逐个验证。同页重新发布后，恢复旧稿没有进入冲突，重连后的旧稿又不能确认保留。最初失败后退出保稿使同名会话干扰下一例，改成两个独立路径后两例各自失败。另见富文本最后一个字丢失、退出缺原始发布基线和草稿版本、引擎写入覆盖未采纳的同名草稿。按已接纳的草稿版本写入，草稿保留真正的发布原稿。显式解决冲突先接收编辑器输入，重连用相同的原稿核对身份、属性和生成区。note-document-write-readiness 36/36，document-session 140/140。

复审新增两例。初次对整个 Wiki 目录套用版本要求导致记忆文件第二次保稿失败，改用双方共用的首页与分类页判断。domain-exposure.engine 定向三项通过。遗忘的片段仍留在草稿原文，改为同一事务清理两份生成区。复验时直接请求已撤回的页返回 NOT_FOUND，符合权限规则。用 StoredDraft 检查合成库字节、人工手记和比较原稿，并单独断言拒读。knowledge-wiki.engine 指定片段及备份回读 1/1，knowledge-forget.engine 退出后复试及兄弟文件保护 1/1。

## 2026-12-28 · 整篇外部替换与生成区

`4dc86ff43` 修正同页重新发布时沿用旧结论、退出写错页、重开带回另一页和同文异版轮询。四个反例修改前失败，随后 note-document-write-readiness 33/33、document-session 140/140。实际 M09a 在 `5185096e6` 仍报 NOT_FOUND。合成库逐步记录显示编辑器已显示保存成功，写出的生成区带新版结论和旧链接的残段，和发布记录不一致。

`6f9a7f95e`。真实文档桥的 B05 替换反例先失败，记录到额外的增量合并。文件装载事务已同时写入 Markdown 和富文本，两个观察器在该事务只刷新基线。未放宽生成区校验和回读授权。在 Windows 独立桌面复验 B05 三例通过，随后 golden-roundtrip 全文件 256/256，markdown-file-envelope 4/4、provider-pool 2/2。干净检出 `82be8685b` 两端重建后，M09a 1/1。显式保存后确认界面状态、磁盘生成区逐字相等、notes.read 可用，以及新来源清单、新结论和人工草稿都在。跨进程重开、重连和已有撤销记录的反例另行核对。

## 2026-12-28 · 多根编辑器的双链和链接回执

首败包括清单切换泄漏、加载失败仍有跳转及创建、旧补全在原处按回车后插入，以及标题查询跨库和晚到回执改写已停放的文档。五个新增边界断言首次全红，其中标题夹具也缺少响应的 `docName`，已按实际接口修正。独立审查另发现同库刷新会替换请求函数，悬浮面板可在创建完成前自动卸载。`7bd548c7c` 用页面请求来源隔离标题和补全，用编辑器会话与原节点标识创建操作。停放、切库、节点替换和转只读后拒绝回写。同库刷新与悬浮重开不重发。普通相对链接按源笔记目录生成。

Windows 主检出 `90ea9fad0` 加上述差异，逐文件 Vitest 的 `page-list-indexes` 11/11、`wiki-suggestion-scope` 5/5、`host-fetch-scope` 8/8。仓库根直接调用供应商配置时找不到 Lingui 配置，未执行。改从编辑器包执行 `vitest run -c vitest.vendor.config.ts`，原始 Wiki 面板 3 项、Markdown 面板 11 项、按需加载生命周期 4 项全部通过。编辑器主要与上游两个 TS 工程及宿主类型检查通过。固定上游重放 1593 文件集合与字节无差异，684 条补丁登记无缺漏和冗余。仍需同版真实宿主回归。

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

Windows 分段验证。源码及富文本撤权、末字交接与普通文本写保护。Web 当前文件临时失败的旧实现可编辑却不能保存，已在原页重试并按 v1 送出一次完整草稿，确认后清退本地草稿。真实渲染待核。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

Windows 真实编辑 w30-bridge 11/11，覆盖并发手动保存、停放后组合输入、档案未知草稿恢复或丢弃、三种模式切换、重开、迟到回执。w30-zh 1/1。另见 L3 实际写回，草稿与文件核对通过。

## 2026-12-26 · Windows 整合版 62aff085f

Windows 桌面编辑及退出 35 过 2 败。200 轮切换附表 12 份笔记依次与 PDF、HTML、文本互切。第 12/200 轮监听数 643/643、节点 2355/2366、堆 34152380/35735860 字节。末轮 201 个累计 Worker、0 个存活，未观察到意外请求。C06 结算待定退出时，自动写入和手动保存两种模式的关窗磁盘均符合预期，重开后两者均未看到保存回执，后续草稿回读不能计入。主窗比通知组件先挂载，待 5b3d32578 延后到工作台加载成功、再重验原限。

## 2026-12-26 · Windows 实机与边界复验

部分。62aff085f 的输入和保存回读 37/37，打开与保存仍慢。92d56b457 实机退出重开、落盘和提示 2/2。待同版。 见退出回执。

## 2026-12-27 · Windows 工作台定向复核

首开拒绝与同页重试核对当前会话可保存、批注不重放旧选区和同名重绑。长文与批注各一份有效样本，105002 项大库未启动，见桌面记录。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

大文档在首个会话快照选择默认模式，显式切换保留。边界反例与复验及独立桌面的 1 MiB 和 5000 段 2/2、附件批注 12/12，后者保留原页失败重试。

## 2026-12-27 · 18:09 · 末行提醒、编辑器回焦和批注路由

b8f099d28 经 5c00656c8 合入。连接、路径和会话代次隔离回调，菜单与弹窗改用已提交的动作，保留原文、撤权、选区和端口。旧实现中菜单切到弹窗再关闭，子树渲染四次，挂起草稿也会拿到新回调。单测与构建10/10。Windows 首轮实机文件树八组通过，三条笔记旅程两过一败。新建后可编辑的正文未获焦点。独立审查还发现重命名挂起时旧批注提前指向新文件。回归与焦点时序保留了两类反例。

三次请求均早于原生弹窗解除模态，早了 90、108 和 55 ms。44a06c05a 经 bee0697fb 合入，等 open 移除并确认正文获得焦点。新建操作检查实际表单关闭，保留正文焦点断言。10 项通过，行数 859 超过 856。981d7e0bc 经 b21f263db 合入，批注、页面和文档列表使用同一批已提交路径和保存回调。单测 7 过 1 败，挂起期路径已正确，测试尚未等到 React 恢复新稿。6f7bd658f 经 ccebc2cfd 合入，等待渲染及恢复，聚焦和取消观察放入现有新建操作模块。18 项、行数、类型与双构建通过。Windows 独立桌面新建、撤销、菜单、批注、只读、切库等 10/10。原时序复测3/3，均在解除模态后请求正文焦点。

## 2026-12-27 · 18:38 · 文件树启动探测与目录删除缺口

6ef9fc504 经 4bfaa66ee 合入。新建请求仅由首次选中目标的界面接手，切走取消等待。严格模式从 A 切至 B 再回 A 不再抢焦点，新建 C 后接续 D 仍可聚焦。独立审查复核了交接和取消。12 项单测、笔记和根工程类型检查通过。0666ce5e0 的新建、源码、菜单和关联任务通过。

## 2026-12-27 · 19:13 · 已切至独立检出，目录提交时机与分片前提复验

目录提前写入对照确认后目录与首次列举，Windows 桌面 6/6。独立复核新增空树与标签过滤边界，尚待验证。

## 2026-12-27 · 19:51 · 首次打开、组字和新一轮 Windows 分片

空树及同名反例和首次列举与原目录操作。首次取消时空树卸载，改验实际 DOM 缺席。
