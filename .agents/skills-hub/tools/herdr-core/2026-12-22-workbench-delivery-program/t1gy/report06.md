# t1gy · W1 F3 档案引用独立复审

**PASS（固定差异静态复审）。** `report03.md` F3 的原反例已关闭。只有类型模板时，普通笔记输入 `@校样往来` 或查看最近项，均不会再得到该模板。记录目录、正文、记录内的附件和普通同名目录仍在候选中。未发现本提交新增的阻断性回归。E05 有实际选择、落盘、反链重开和打开附件的断言，尚待 Lead 在本候选实跑。

**范围限制。** 这个结论覆盖共享候选列表及其消费者。普通笔记的 `[[` 补全另取页面清单，仍有选到类型模板的路径，详见下文。这是基准已有的独立入口。若验收目标扩大到所有编辑入口均禁止主动推荐模板，这一项需要另行处理。

## 取证范围

Windows，核过主检出和整合树的分支状态、身份 `HC_TERMINAL_ID=t1gy`、上级 `topic.md` 及 `manifest.tsv` 中 active 的 task06。整合树为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration`，分支 `feat/workbench-delivery-integration`。用 `git merge-base` 与 `git log --format="%H %P %s"` 确认以下区间只有一个直接子提交。

- 基准及合并基点为 `4dbcffb492c742204b0380c501bc4cd96132202f`。
- 目标为 `7c5ec87fc553e231638c1699062bbe32bd2dfc56`。
- `git diff --stat 4dbcffb49 7c5ec87fc` 共 3 文件，增加 41 行、删除 3 行。用 `git diff`、`git show`、`git grep` 读取提交对象，未查看未提交文件内容。下文行号均指目标提交。

依据为 `../t1h1/task03.md` 第 3 项、`report03.md` F3、根 AGENTS 和 dev-review。Change A 的 `tasks/06-notes-inline-find-plaintext-and-editor-fixes.md:6,8,13,20` 约束编辑事务、菜单键盘与无障碍行为，`tasks/10-engine-vault-and-transport-hardening.md:6,8,12,16–18` 约束索引与监视等基础行为。具体候选边界取自 F3 与档案路径契约。A10 历史验收记录中对附件误过滤的修正说明可作背景，旧版测试通过数不作为本 SHA 证据。

## 规格轴

### 1. 原反例与目录边界

`packages/contracts/src/archives.ts:3–18,71–100` 定义受管根与类型、记录两层 index.md 的不同用途。`plugins/notes/src/engine/archives/service.ts:80–85,127–140,240–257,395–408,473–493` 创建类型即写模板并刷新索引，类型下的合法直接子目录按记录枚举，创建记录才在下一层写正文。记录允许暂时没有正文。因此不能统一屏蔽名为 index.md 的文件，也不能要求每个附件旁必须有正文才能被引用。

`packages/workbench/src/resources/candidates.ts:28–46` 在内部根内先调用 `archiveSegments`。基准对所有条目都只要求两段。目标对目录仍要求至少两段，对文件要求至少三段。唯一被收窄的有效输入是受管根下二段文件。以下用 R 表示 `.huhu/notes/archives`，T 表示类型，N 表示记录。

| 输入及实际种类 | 基准 → 目标 | 判定依据 |
| --- | --- | --- |
| `.huhu`、`.huhu/state.json`、其他模块、R、R/T、相似前缀 `.huhu/notes/archives-old` | 排除 → 排除 | 不属于准确的档案根或层级不足 |
| R/T/index.md、R/T/类型说明.md 文件 | 候选 → 排除 | 都直接属于类型，模板没有正文资格 |
| R/T/N 目录、R/T/N/index.md 文件 | 保留 → 保留 | 目录与正文各自可选，目录目标会追加斜杠 |
| R/T/N/扫描件 目录、其下的 index.md 与 附件.pdf，另一记录内同名附件 | 保留 → 保留 | 按完整相对路径区分，同名不折叠，嵌套文件不套用类型模板规则 |
| R/T/N/.private/id、R/T/N/.huhu/x、R/T/N/Node_Modules/a、内部空段、点段、反斜杠或 NUL | 排除 → 排除 | 相对段校验拒绝，node_modules 忽略大小写 |
| 普通 Archives/T/index.md、notes/archives/T/index.md、.huhu-copy/T/index.md | 保留 → 保留 | 不把同名普通根和前缀相似目录当作内部根 |

**可达性。** 创建唯一类型且不建记录时，首建和刷新都可把模板作为 file 送入索引。新条件在打分、截断和生成存在性集合前去掉它。若另有普通同名目录，其条目继续命中，因此应断言精确路径缺席，不能按“通讯录”文字全部消失判断。仅由文件推导父目录的快照未必列出纯空目录，这一点由索引决定，本次没有新增目录枚举。

**内部路径的信任边界。** `packages/vault/src/paths.ts:30–50`、`watch/snapshot.ts:20–30,69–99`、`index/vault-index.ts:136–148,254–272,289–306,327–345` 负责模块根、受保护段和索引条目。另有 `packages/kernel/src/capabilities/vault.ts:232–244` 对快照按主体过滤。UI 只筛选收到的条目。孤立调用 buildCandidates 人工传入 `.HUHU/state.json` 或 `资料/.huhu/state.json` 会落入普通路径分支，但正常快照对这些段做大小写无关的忽略，未找到从本提交到该输入的产品路径。不能把合成输入当作已发生的权限绕过，也不能用候选过滤代替后端访问控制。

### 2. 所有直接消费者及实际打分

`packages/workbench/src/resources/useReferenceIndex.ts:22–64` 是 buildCandidates 的唯一生产调用点。它按快照数组缓存，把目录补成尾随 /，再由同一份列表产生 search、pages 和 known。exists 去掉锚点并尝试目录形式，模板文件不再进入 known。未发现生产调用方直接使用该钩子返回的 exists。空查询按修改时间取 20 项，非空查询走 `command-palette/palette-model.ts:16–33` 的 scoreText 模糊打分，最多返回 30 项。

| 消费者 | 目标提交的调用链及影响 |
| --- | --- |
| 普通笔记 | `plugins/notes/src/ui/documents/NoteEditorSurface.tsx:92–95,332–347` 给 RichMarkdownEditor 传入 refs.search。输入 @ 与选择前复核都走最新候选，模板已剔除。 |
| 档案正文 | `plugins/notes/src/ui/archives/ArchivesViews.tsx:923–961` 给 CompactInput 同时传 pages 与 search。正文变更仍通过共享 DocumentSession 替换正文，保留字段。 |
| 任务正文、评论输入和评论阅读 | `plugins/tasks/src/ui/TaskReferences.tsx:84–118` 订阅并发布 pages 和 search，保留策略变更时清空的逻辑。`plugins/tasks/src/ui/compact.tsx:12–16,38–42` 的只读视图使用 pages，输入框也接入 search。实际入口见 `TaskEditor.tsx:1226` 与 `TaskDetail.tsx:451,534`。 |

`packages/editor/src/rich/compact.tsx:29–72,75–115` 的页面列表仅取 Markdown，文档列表使用整个 pages。`RichMarkdownEditor.tsx:426–450` 注册补全。`at-reference.ts:32–95,113–141,182–205` 保留 option 的完整路径 title、活动项、方向键、组合输入保护和 Enter/Tab 提交。选择时再次核对路径与种类，再将目标写为 wikiLink。未发现绕过筛选的第二个共享 @ 消费入口。

### 3. 测试能证明什么

**单测。** `packages/workbench/test/resources.test.ts:97–140` 保留大目录与旧附件测试。新增用例先给仅有类型及模板的树，要求构建结果为空，基准会多返回模板。随后混入用户 Archives 目录、记录目录、正文、子目录、嵌套附件、类型级说明和内部文件。允许项仅七个，未超过最近 20 项上限，因此空查询的集合等式可同时发现多放与误删。另按“校样往来 index.md”核对两个合法同名文件，并检查记录为 folder。

**证据边界。** 此单测调用 `searchCandidates`，按空白分词并对路径与标签评分。生产 hook 调用 scoreText，不能把单测的多词结果直接当作 UI 排名证明。未显式构造两个记录下同名附件或嵌套的同名 index.md。但当前代码逐条保留完整路径，不按 basename 去重。`plugins/notes/test/archives.test.ts:375–385` 另有根目录和档案内同名 HTML 的反链断言，只接受精确路径且排除记录内部来源。

**E05。** `tests/e2e/workflows/archives-tabs.spec.ts:32–41,454–545` 的链路逐步成立。

1. seed 请求创建通讯录模板及张三、李四两条记录，创建普通笔记“引用来源”。先验证已有 HTML、受密码保护 PDF 和图片查看器，再通过真实档案文件输入框添加“可引用.html”。
2. 在普通笔记编辑面输入 `@通讯录`。按精确 title 等待张三正文和尾随 / 的记录目录同时可见，再断言类型模板路径计数为零。小夹具中基准的模板会命中该查询，且不会被 30 项上限挤走。
3. 退格三次保留 @，输入“可引用”。检查唯一 option 的完整 title，再按 Enter。读取演示库实际文件 `引用来源.md`，轮询确认存在 `[[.huhu/notes/archives/通讯录/张三/可引用.html]]`，另查没有写入模板的完整链接。写入路径见 `NoteDocument.tsx:326`、`documents/DocumentSession.ts:581–607,737–747`，同步更新正文并排队按版本保存。
4. 关闭来源标签，回到记录，从反链重新打开来源，检查 wikiLink 的 data-target 与再次读取的磁盘内容，再 Enter 打开 HTML，核对 iframe 标题“双链目标”。`archives/service.ts:441–449` 与 `packages/vault/src/index/vault-index.ts:416–430` 按后代完整路径取附件反链。`NoteEditorSurface.tsx:292–298`、`NotesModule.tsx:776–777`、`archives/route.ts:12–23` 区分记录正文与独立文件。此项是落盘加标签重开，未重启引擎或进程。

**非阻断的补强点。** seed 未逐条断言类型创建回执及模板已存在于候选源。若上游另行过滤了模板，菜单缺席仍会通过。可在负断言前确认演示库里有该模板，并记录当前主体快照是否含该 file。当前 E05 只真正选择一个根层附件，目录与正文只检查可见。建议下一组用两个记录下同名的嵌套附件，按完整 title 选择其一，保存、关页重开，核对路径、反链及实际打开内容，避免错误选择同名目标。现有场景不必改成多结果。

## 其他范围的可达反例

**普通笔记的双中括号补全仍可推荐模板。** 在小型桌面演示库创建唯一类型“校样往来”，不创建记录，另建普通来源笔记。确保页面清单已加载，在实时预览首次输入 `[[` 查看短列表或输入唯一类型名。模板的页面名可为 `.huhu/notes/archives/校样往来/index`。选择该项会按 docName 插入无扩展名目标。这个路径与本次修复的 @ 搜索分开，E05 对完整 `index.md` 的负断言也没有测试该操作。

- `plugins/notes/src/engine/service.ts:91,280–284,741–761` 从索引选 Markdown 文件。`plugins/notes/src/shared/attachments.ts:89–92` 对非空合法档案相对路径作例外，二段模板也能通过。模板标题取父目录名。
- `NoteDocument.tsx:225,572` 将 `notes.list(all)` 传至 `NoteEditorSurface.tsx:169–179` 的页面清单。`packages/editor/src/host/routes/core.ts:100–106` 提供该清单。这一路并不调用 buildCandidates。
- 在 `packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/` 下，`shared.ts:61`、`wiki-link.ts:388–390` 注册插件，`wiki-link-suggestion.ts:111–140,214–230,293–317,449–455,489–534` 从页面清单取候选并写入目标。此处仅为源码可达性判断，未实测菜单。若需要统一推荐边界，优先在宿主的建议数据上复用同一规则，保留既有链接解析、模板管理与直接打开，避免全局删减 notes.list 或修改 vendor。

**另一个既有刷新边界。** 普通笔记仅传稳定的 refs.search。若打开 @ 时索引未就绪且光标不再移动，快照到达不会仅因这个函数身份改变而触发 `RichMarkdownEditor.tsx:426–431` 的刷新。再次输入可重新搜索，选择前也会复核。紧凑输入另传 referencePages。该差别两版相同，不能据此认定模板重新混入。建议在延迟快照下单独复验。

## 规范轴与待 Lead 实跑项

三个文件均在 F3 授权范围内，沿用 archiveSegments，不改存储、ACL、索引、宿主接口或上游编辑器。未引入兼容分支、按文件名一刀切的过滤或新写入副作用。已按 Modern Web Guidance 完成 search 与 retrieve，核对列表处理、键盘选择及活动项语义。未见本差异违反 A06 或 A10 的相关约束。`git diff --check 4dbcffb49 7c5ec87fc` 退出 0。

本次无验证名额。未派发、未执行测试、构建或界面操作，未修改产品、未提交。没有本轮实跑通过、失败、跳过或在跑的用例。按 topic 的记录，隔离测试不能替代整合验证。待 Lead 确认依赖完整后，在同一候选上按单验证槽和 Windows 独立桌面约束串行复验，记录实际 SHA 与结果。

1. 逐个单文件运行 `pnpm exec vitest run packages/workbench/test/resources.test.ts`、`pnpm exec vitest run plugins/notes/test/archives.test.ts`、`pnpm exec vitest run packages/editor/test/compact-agent-highlight.test.tsx`。重点查看模板与最近项、同名用户目录、嵌套文件及反链、正文与评论候选刷新和旧项拒收。
2. 首跑 `tests/e2e/workflows/archives-tabs.spec.ts` 的“E05 档案附件使用统一查看器，笔记 @ 引用与档案反链使用真实相对路径”。联动复验同文件 U04 子目录与标签、`tests/e2e/workflows/acceptance.spec.ts` 的 ACC-TK-06 任务目录引用，以及 `tests/e2e/workflows/viewers.spec.ts` 的 F06 引用图标。
3. 补充验证普通笔记、档案正文、任务正文与评论中的空 @、同名嵌套附件和目录尾斜杠。单列普通笔记双中括号及索引迟到场景，不与 F3 的原反例合并计数。

**最终结论为 F3 PASS（静态），整合运行验收待 Lead。**
