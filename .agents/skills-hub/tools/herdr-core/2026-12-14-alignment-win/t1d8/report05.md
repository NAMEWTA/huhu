# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task05.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task05.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report05.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-markdown-wiki-memory\evidences\04-recall.md 和 D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\04-notes.md（留给 Lead 维护）
- 执行结果 — done（W04 / U04 知识 UI 实施与用例交回，待 Lead 整合、验证与验收）

## 成果与运行指针

Windows 本机 Core，HC_TERMINAL_ID=t1d8。已核对 topic.md、manifest.tsv 的 active 行和任务文件。检出 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui，基准 064e17bb7a291d31f07b784da29533d0c2405666。按主树 W04、U04 资料和相邻 alignment-wiki 的 a8ec368573b2bb72e44b587b247255fc424c38a8 实际契约 2、后端实现接入。实现前按 zh-modern-web-guidance 完成 Modern Web Guidance 的 search 与 retrieve，沿用项目共享的表单、对话框、分栏与切换组件，保留输入法组合键保护、显式应用筛选和读屏状态。

本次仅按明确路径 git -c core.symlinks=false commit --only 提交以下三条。分支中间穿插的 14506644e 属于其他分工。未改引擎、档案、收件、tests/e2e、.claude 或业务报告。无附件。

| SHA | 文件与内容 |
| --- | --- |
| bec7c8302a8ecc08594fd9767cf03598a023f5a7 | 同步 W01 文本索引设置、诊断和命中说明，5 个文件见下节。 |
| 34590422377b8625616e5722e8c729ff893851c0 | plugins/notes/src/ui 下的 KnowledgeAgent.tsx、KnowledgeControls.tsx、KnowledgeMemory.tsx、KnowledgeSearch.tsx、KnowledgeSources.tsx、KnowledgeWiki.tsx、NotesModule.tsx、SourceMemories.tsx。 |
| ffbf4f0da13a8629ebf5c03a2dec6232b4a55dd0 | plugins/notes/test/crossfade-views.test.tsx、plugins/notes/test/knowledge-detail-pane.test.tsx。 |

- 检索与智能体试运行默认每页发一次 auto。直接显示引擎在授权和时点过滤、跨类去重与排序后的命中序列。前端不重排、不拼接两个语料页，也不把 dropped 或单页数量当作总数。区分路由、覆盖缺口、新鲜度、预算、索引和错误。原文需用户选中后提交，文件后缀、空结果和缺口均不会触发原文检索。会话保持独立入口。
- 已提交的范围、validAt、knownAt 和新鲜度随游标翻页。可返回第一页、从证据返回上一级及继续读取准确修订。历史记忆、时间线和旧 Wiki 保留只读路径，关联证据继承历史状态。Wiki 依据获准引用展示来源。记忆和来源侧栏展示命中片段，可反查来源路径、翻页和定位选区。核心导航仅显示短标题、用途和证据数，正文按选择读取。
- 徽标与审核队列共用桌面可写、已授权的 reviewOnly=true 首屏查询，limit=20。还有后页或结果不完整时徽标显示下界，例如 20+。第 21 项可进入详情，翻页清空选择，批量处理部分失败时保留失败信息。受邀 Web 不发审核查询，也不加载审核来源。策略变化清除选中引用、检索和分页状态，保留 P7 切换与 J04 窄屏返回行为。
- 用例覆盖混排与单请求、缺口与显式原文、作用域、双时点及失效游标、证据返回、权限变化与晚到结果、21 条待审候选、受邀 Web、来源侧栏和智能体试运行。历史时点用例替换时间输入控件以固定两个时间值，实际选时交互待集成端核对。

## 与 W01 重叠

以下 5 个文件均在 bec7c8302 中同步处理。整合时保留 W01 去向量结果，以及后两条提交对联合查询和用例的修改。

- plugins/notes/src/ui/KnowledgeAgent.tsx — 移除向量模型诊断，保留文本索引状态、授权集合和联合试运行。
- plugins/notes/src/ui/KnowledgeJobs.tsx — 删除旧嵌入设置与提交字段。
- plugins/notes/src/ui/KnowledgeLifecycle.tsx — 使用文本索引文案。
- plugins/notes/src/ui/KnowledgeSearch.tsx — 移除向量命中通道与旧回退语义，保留词法、精确命中及新路由。
- plugins/notes/test/crossfade-views.test.tsx — 换用文本索引夹具，保留新契约和动画、撤权用例。

## 阻碍与接续

alignment/ui 尚未整合 alignment/wiki，原分支旧类型可能无法单独通过检查。未引入强转、双版本分支或旧接口兼容。请 Lead 在整合版本核对真实后端的排序去重、时点授权、游标失效和同一修订证据链，联查 report04.md 所列引擎与契约用例。徽标按首屏给出下界，未额外扫描整队列。需用桌面和受邀 Web 核对网络请求、审核权限、撤权后的展示与返回焦点，复查宽窄布局和动效。

## 未运行的验证

按 task05 的 Lead 独占约定，本终端未执行任何验证、测试、类型检查、lint、视觉取证、安装、构建或打包。以下仅为 Lead 整合后按资源限制串行执行的建议命令，均未判为通过。

~~~powershell
pnpm exec vitest run plugins/notes/test/knowledge-detail-pane.test.tsx
pnpm exec vitest run plugins/notes/test/crossfade-views.test.tsx
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'M04 知识库保存记忆|MO08 记忆详情'
pnpm e2e tests/e2e/knowledge/knowledge-combined.spec.ts -g 'M11 组合 2'
pnpm e2e tests/e2e/knowledge/remembered-passages.spec.ts -g 'M11 已记住原句'
pnpm e2e tests/e2e/knowledge/wiki-first-build.spec.ts -g 'M09a Wiki'
pnpm e2e tests/e2e/knowledge/wiki-maintenance.spec.ts -g 'M9b Wiki'
pnpm typecheck
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/04-notes.md)。
