# #18 知识库长期记忆 · 原型走查记录

## 入口与依据

- 原型入口：`prototype/index.html`，双击以 `file://` 打开，无 CDN、无构建。`<html data-theme="claude" data-mode="light">`，演示面板（右下角“演示”，可收起）提供主题/明暗、走查步骤、主体与故障注入、重置。
- 依据：[spec.md](spec.md) §0、§2.2（U01–U11）、§6、§7、§10–§15、§18、§21；[decisions.md](decisions.md)“与 homecli、界面修复的对接”；2026-11-30 06:34Z 更新的 [issue 正文](source/issue-18-20261130T063431Z.md) §2.0、§5.3、§9.0/9.4、§12.3、§14.1–14.2、§16、§18 及 U12–U15；界面修复 [规格 K1–K4](../2026-11-30-workbench-ux-repair/spec.md) 与批注截图 01–04。
- 完整资源版本：未提交，文件目录指纹见下；`prototype/kit/` 为界面修复原型的共享原语（kit 目录指纹以界面修复 Change 记录为准，本原型未改动其中任何文件）。
- 内容指纹（`node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/dev/changes/2026-11-29-issue-18-knowledge-memory/prototype`，25 个文件）：`a6d49fdd799b6f52ae6e5ebfcbd456c99830b9ce77d8377ffb90d84b483a327a`（2026-11-30 Lead 复制界面修复最终 kit，kit 指纹 `4f8bf797…`：含标签栏 `Kit.tabStrip` 与弹层定位修复；此前为 `03ec0d37…944c`）（2026-11-30，含 kit/README.md、kit/READY；Lead 走查后修正构建状态语义，旧指纹 dc015be9…87cb4f 作废）。指纹只标识内容，不代表用户确认。
- 继承的项目来源：外壳（标题栏、页签、模块栏、状态栏、演示面板）沿用界面修复原型 `app/app.css` 的同名类与归档 issue-3 外壳；知识库侧栏、笔记属性、标签来自界面修复规格 K1–K4（侧栏无 Vault 块、无回收站、属性在正文上方、标签只取 YAML `tags`）；表格、对话框、日期、开关、多选、菜单、toast 全部使用 `Kit.*` / `.hu-*`，未自造。参考项目的结构取舍见各段“实际定位”；本原型未直接移植 `temp/sources` 的源码（Basic Memory 等是后端，无可复用界面）。
- 模拟内容：全部数据在 `fixture.js`（虚构的“星港客户端 / 官网重构”）；机器、provider、会话、模型调用、向量、清理、构建、MCP 都是确定性模拟，不读写任何真实文件。无法由原型证明：授权网关、一次提交与崩溃恢复、真实向量后端与性能、影子 Git 清除、三平台包内行为、真实 MCP/CLI 协议（见“未覆盖项”）。

## 需求与场景覆盖

| 需求/故事 | 前提与入口 | 操作、状态与可见结果 | 取消/异常/恢复 | 实际 UI/CSS/JS 定位 | 生产验证入口或未覆盖项 |
| --- | --- | --- | --- | --- | --- |
| 导航：全部资料 / Wiki / 记忆，不另建顶层应用（§18、补充 1） | 知识库顶部 `.kn-head` 页签；文件树始终可见 | 切换三个视图；记忆有待审计数徽标、Wiki 有待更新徽标；无顶层新应用、无聊天框、无第二编辑器 | 无权限/未启用时两视图给出空态 | `knowledge.js` `head()`、`M.tabs`（`ui.js`）；`viewKnowledge` | M11 桌面/邀请 Web 验证 |
| U01 显式“记住”（A01、A56） | 《发布流程》选中文字 → “记住所选”，或工具栏“记住…” | 对话框左表单、右侧实时预览（文件、类型/范围、来源原句、有效时间、认识状态、冲突/重复/墓碑）；提交后跳到记忆列表并高亮新行；正文该句出现“已记住”标记，可回溯 | 空内容/疑似凭据/注入被拦截并在字段旁提示；结束早于起始报错；重复内容只合并来源；同事实键冲突可选“更正/并存”；命中墓碑禁止提交；只读/无写权限按钮禁用并写明原因；Esc 关闭回到触发处 | `knowledge.js` `bodyView/syncSel`；`dialogs.js` `M.dlgRemember`；`core.js` `M.remember/relate/tombstoneHit`；`.kn-selbtn`、`.mem-preview` | 一次提交、冲突提交、来源类别由受信身份产生（M2、M3、M4） |
| 回溯来源原句（U05） | 记忆详情“证据”页签；搜索“打开证据”；笔记“在来源笔记中定位” | 原句、机器/provider/会话/事件 ID/时间、前后各至多 2 条、“第三方内容，仅作数据”；定位到笔记并高亮 | 会话机器离线且无留存 → missingSource 警示；来源已撤销 → 不再可打开；原文被删 → 来源失联；证据需另行授权（受限主体看不到） | `ui.js` `M.evidenceCard`；`core.js` `M.evidenceState`；`memory.js` `evidenceTab` | 有界流式读取、来源代次（M5） |
| U02 审核队列 | 记忆 → 审核队列 | 候选带来源机器（HC machine）、provider、会话、原句；三步面板“原句 → 候选 → 与现有记忆差异”；接纳 / 修改后接纳 / 拒绝；批量接纳/拒绝；计数在页签、顶栏同步更新 | 冲突（三种裁决：更正、缩小范围并存、保留争议）、拟替换（旧版继续生效至确认）、重复（只去重）、注入隔离（不可接纳，仅可拒绝）；批量排除需逐条处理的项并说明；拒绝可勾选“阻止同源重复提案”并可撤销；已拒绝页签列出抑制指纹；队列清空空态 | `review.js`；`dialogs.js` `M.dlgEditAccept`；`core.js` `M.acceptCandidate/rejectCandidate`；`.mem-steps3`、`.hu-bulkbar` | 准入规则、威胁扫描真实实现（M4、M5） |
| 来源设置（§10、§18、补充 7） | 记忆 → 来源 | “资料范围与用途”表：整个 Vault 与目录分别开关 recall / extract / wiki / model / export；“解析覆盖”表；“会话来源”按 HC machine → provider 列出，开关读取/留存/提取/Wiki/模型；批量启用先预览；撤销来源前预览效果 | 读取关则其余关；模型未配置时模型开关禁用；机器离线标注；撤销后候选撤回、证据清除、记忆标注、Wiki 结论失效、Skills 暂停，可同时遗忘仅此来源支撑的记忆；可重新授权（用途保持关闭）；不默认扫描整个 home | `sources.js` `scopeTable/coverageTable/row`；`dialogs.js` `M.dlgRevoke/dlgBatchEnable`；`core.js` `M.revokeImpact/revokeSource` | homecli 分页历史端口（#19-05）、授权校验（M3） |
| 检索与权限（U05、U08、补充 6） | 记忆 → 检索，或 Ctrl K | auto / 原文 / Wiki / 记忆 四个视图；作用域、新鲜度（required / allow_stale）、当前或历史时点（validAt/knownAt 用 `Kit.dateField`）；每条结果显示类型、状态、日期、有效时间、引用、命中通道（词法/向量）、“为什么命中”、证据原句；顶部说明 auto 用了哪几路与覆盖 | 切换到受限主体后权限外结果不出现，也没有计数；freshness=required 时过期 Wiki 不返回并说明回到原文及覆盖缺口；向量不可用/精确余弦/索引积压/放宽匹配/未配置模型均有提示；预算用尽只给标题；加载骨架；无结果空态 | `msearch.js`；`search.js` `M.runSearch/searchPool`；`.mem-route`、`.mem-why` | 授权后候选、BM25 统计隔离、真实向量（M3、M6） |
| U03 更正与时间线 | 记忆详情“更正…”；“时间线”页签 | 更正对话框（新内容、原因、有效起、范围）并显示旧版截止与新版生效；时间线以横条显示每个修订的有效区间，另列获知时间与被替代时间；时点查询回答当时是哪一版 | 并发更正触发 VERSION_CONFLICT：保留草稿，并排显示最新版与草稿，可“基于最新版重新提交”或放弃；空内容/相同内容/疑似凭据拦截 | `dialogs.js` `M.dlgCorrect`；`memory.js` `M.timelineTab`；`core.js` `M.correct/revAt` | 双时态存储与查询（M8） |
| U07 遗忘（A32–A36、补充 8） | 记忆详情“遗忘…”；文件树菜单 | 先选择“遗忘这条知识 / 停止来源用途 / 删除原文件”；知识遗忘：分“立即失效”与“后台清理”，清理项带数量，不覆盖范围（原生历史、外部备份、已推送远端 Git 的 Wiki 页、第三方日志）；提交后出现墓碑行与逐项清理进度；检索、核心、Wiki、Skills 立即同步失效 | 清理在“影子历史”步骤失败 → 显示失败与“重试清理”；远端副本需先确认；再次记住相同内容被墓碑阻止；停止用途只改开关；删除原文件走“系统回收站”，引用它的 Wiki 页变待更新、证据显示来源失联 | `dialogs.js` `M.dlgForget`；`memory.js` `forgetReport`；`core.js` `M.forget/runCleanup/forgetImpact` | 影子历史清除、备份与墓碑恢复（M0、M8） |
| 系统回收站还原被阻止（§12.2 第 7 条） | 演示面板“系统回收站（模拟外部操作）”→ 还原 | 被遗忘的记忆文件还原后进入隔离，顶部横幅说明“恢复文件不等于重新授权”，墓碑报告列出隔离项；普通笔记还原后标为“待重新接纳”，来源侧栏提供“重新接纳” | 重新授权须单独审查（入口：记住对话框） | `core.js` `M.restoreFromTrash`；`knowledge.js` banner 与 `inspector` | 文件监听与墓碑叠加（M8） |
| U06、U12–U15 Wiki | 顶部 Wiki | 首页 `_index`（从哪里开始、实体/主题/关系/指标/未解问题目录、最近成功更新、待更新/冲突/缺口计数、红链）；页面：Current picture、结论 → 来源 → 历史、生成/人工标记、双链与红链；点来源打开准确原文修订或记忆证据；过期显示原因、最近检查、“立即更新” | 人工改机器区形成 override，更新预览并排 base / 人工 / 新生成，三选一；人工块逐字保留；来源撤销/遗忘显示失效或撤回；未生成、无可编译资料、未配置模型、更新失败均有态；版本比较 | `wiki.js` `homeView/pageView/block/M.dlgWikiPreview`；`core.js` `M.refState/refreshWikiStatus/wikiPlan/publishWiki/overrideBlock` | Extractor→Resolver→Analyzer→Organizer 真实编译、新源最小重审（M7a/M9a） |
| 构建状态（补充 5、§14.2、K09） | Wiki → 构建状态；自动化中心 | 有效状态由 manifest 推导（`M.buildState`）：有失败或跳过的输入时，成功/无变化只能是“部分覆盖 · partial”，并写出缺失范围与最后成功版本；“最后成功构建”只取覆盖完整的构建；顶栏“全部最新”仅在全部页面 fresh 且覆盖完整时出现，否则显示“部分覆盖 · 2 失败 2 跳过”；Wiki 首页计数、构建状态、页面徽标、自动化运行记录共用同一状态来源（`M.buildState/coverageGaps/coverageLabel/wikiAllCurrent/buildNote`）。最后成功构建与最近尝试分开；一次 compile 的阶段（Plan、四个角色、Validate/Publish）、manifest 期望/已处理/失败/跳过及原因、partial、费用、occurrence；构建历史；no-op；“立即更新”实际推进阶段并发布受影响页面 | 构建中可取消；Analyzer 失败 → 不发布、保留待处理；未配置模型 → blocked | `wiki.js` `buildView/homeView`、`M.buildNote`；`core.js` `M.runBuild/buildState/lastSuccess/coverageGaps`；`extras.js` 第二个计划行与“运行记录 · Wiki 更新” | 实际调度、预算、取消（M7） |
| 普通笔记来源侧栏（补充 2、11） | 全部资料 → 打开笔记/附件 | 当前版本与 hash；是否参与 Wiki/记忆/模型（继承目录用途，可跳到来源设置调整）；解析覆盖（raw-only / text-ready / partially-parsed / extracted / failed / unsupported）；被哪些 Wiki 页引用；由此产生的记忆；属性面板在正文上方，`huhu:`、`memory:` 只读并注明“由记忆服务维护”，标签只来自 YAML `tags`（标签视图只列有标签的文件，正文 `#` 为普通字符） | 坏格式文件（YAML 错误）显示隔离提示；受管文件改普通键形成“未接纳的修改”，可接纳为新修订或放弃；删除普通笔记走“移到系统回收站”确认 | `knowledge.js` `inspector/propPanel/tagsView`；`.kn-props` | 属性面板的生产实现归界面修复 Change |
| U08 作用域与受限主体 | 演示面板“当前主体” | 邀请 Web 只读、仅项目 A：列表/Wiki/文件树只含授权内容，写操作禁用，证据需另行授权；“无记忆权限”显示无权限空态 | 不存在与无权不可区分（详情显示“不存在或无权访问”） | `core.js` `M.principal/inScope`；`knowledge.js` | 网关与事件/草稿/回执旁路（M3） |
| U09 整理计划入口 | 记忆页顶部“整理：计划运行中”；Wiki 构建页 | 跳到自动化中心的计划行；暂停时仍可“立即整理”产生一次手动发生并新增候选，再次执行得 no-op；删除计划后不自建，需显式重新创建 | 未配置模型 → blocked:model-unconfigured | `knowledge.js` `head()`；`extras.js` `M.viewAutomations/runNow`；`core.js` `M.runPlanNow` | 自动化中心真实界面归界面修复 Change；手动发生与重启追补（M7） |
| U11 Skills 草案 | 记忆 → Skills 草案 | 适用场景、环境、步骤、验证、失败案例、来源、敏感信息检查、许可证、diff；批准固定到内容 hash；模拟“Git 修改了 SKILL.md”后生效 hash 不变、新 hash 单独批准；撤销生效 | 敏感信息需先确认；来源被遗忘/撤销 → 暂停 | `extras.js` `M.viewSkills/skillDetail/approve` | M10 |
| 核心 L0（§7、§18） | 记忆 → 核心 L0 | token/字节预算条、进入理由、移出（“不常驻≠删除”）、可晋升候选 | 超预算时“加入核心”禁用并说明 | `memory.js` `viewCore`；`core.js` `M.canPromote` | 快照与上下文校验（M4） |
| Agent 接入（补充 9、U12） | 记忆 → Agent 接入 | MCP/CLI 现有入口与状态、当前开放的 knowledge/memory/wiki 能力（开关）、最小用例 describe → search → read → 打开证据（可试运行，结果来自同一检索）、连接/权限/范围诊断 | 能力未开放 → PLUGIN_DISABLED；诊断标出无范围、索引落后、未配置模型、Wiki 过期 | `agent.js` | 真实 MCP SDK/CLI、凭据与发现（M10、M11） |
| 启用与同名目录盘点（A06/A07、A67） | 演示“未启用记忆” → 启用记忆… | 盘点 Wiki/ 等同名目录，逐项选择接纳或保持普通目录，取消不改任何文件 | 取消后状态不变 | `dialogs.js` `M.dlgEnable` | M1 |
| 空态/加载/权限/只读/长内容/主题 | 演示面板 | 未启用、空记忆库、无权限、只读、模型未配置、向量不可用、索引积压、Wiki 未生成、无可编译资料、构建中/失败/取消、过期；检索加载骨架；长内容省略；四主题明暗 | — | `shell.js` `drawDemo`；各视图 | — |

## 实际走查

- 版本与环境：上表指纹对应的文件；Playwright Chromium（`~/.cache/ms-playwright`），`file://`，locale zh-CN，时区 Asia/Taipei；Kit 以 2026-11-30 最后一次复制为准（含弹层以字段为锚、夹入或上翻的修复）。
- 实际操作（脚本在 `temp/dev/2026-11-30-prototypes/issue-18-knowledge-memory/`，`j1`–`j11`）：
  - 选中正文 → “记住所选” → 预览 → 写入 → 记忆列表高亮、证据页签显示原句 → “在来源笔记中定位”高亮原文，正文出现“已记住”（j1、j2）。
  - 审核：接纳、冲突（home-mac 离线 → 已留存片段）、注入隔离、修改后接纳、批量选择（j3）。
  - 来源设置、撤销来源预览、检索（auto、受限主体、历史时点）、更正、时间线（j4）。
  - 遗忘（核心且被 Wiki 引用的记忆）→ 墓碑与清理进度 → 系统回收站还原被阻止 → 检索不再返回 → 再记住命中墓碑（j5）。
  - Wiki 更正后增量预览、发布、版本比较；Skills 批准与“Git 改动”；自动化“立即整理”；核心 L0（j6）。
  - 未启用/启用、无权限、只读、模型未配置、向量不可用、索引积压（j7）；来源侧栏、Wiki 首页/页面/构建（j8）；人工改机器区 + 原文变更 → 三方冲突预览、检索回退到原文、构建运行/失败/重试成功、Agent 四步试运行与诊断、来源与解析覆盖、遗忘三种作用、自动化中的 Wiki 计划（j9）。
  - 日期与弹层（复测，新 kit）：记住对话框日历（弹层上翻、Esc 只关日历且对话框保持、再按 Esc 焦点回到“新建记忆”）、时间线 datetime 日历（右缘夹入视口）、检索历史时点日历（j10）。
- 失败/返回/重试/重置：更正并发冲突保留草稿；清理失败可重试；Wiki 构建失败可重试；拒绝带“撤销”；批量取消选择；演示“重置”回到固定初始状态。
- 键盘/焦点：页签方向键切换；表格行 Tab/Enter/方向键；关闭对话框后焦点回到触发按钮（j11 验证 `d-correct`）；渲染后用 `data-fk` 恢复焦点与滚动。
- 视口与主题：1280×800（主验证）、1920×1080（记忆列表、Wiki 页）、800×600（记忆列表、审核、Wiki 页：无横向滚动；候选操作栏吸底，主操作可达；详情改为右侧抽屉）；Apple 暗色、Notion 暗色抽查，无控制台警告或错误，所有走查脚本控制台均无报错（j2–j11 最近一次运行）。
- 截图（补充证据）：`temp/dev/2026-11-30-prototypes/issue-18-knowledge-memory/*.png`。
- 构建状态语义修正（Lead 走查）：fixture 的 bld-12 清单为 期望 10 / 已处理 6 / 失败 2 / 跳过 2，原先仍标“成功”“全部最新”。现统一为 partial，三处（顶栏、首页“输入覆盖”卡与“最近更新”、构建状态与页面徽标“编译集合部分覆盖”）与自动化运行记录同源。`j12.mjs` 验证：顶栏“部分覆盖 · 2 失败 2 跳过”、最近尝试“部分覆盖 · partial”、最后成功构建 11-28；手动“立即更新”得 no-op 仍为 partial；把问题文件改为 extracted 后顶栏变为“全部最新”。
- 发现并修正的问题：原生 `append/replaceChildren(null)` 输出“null”文字 → 原型内统一忽略空值；候选证据缺事件 ID 显示 undefined；来源列被 provider 徽标挤压；受限主体的文件树泄露 Skills/L0 目录；800×600 候选主操作被详情滚动遮住 → 吸底。均已复查。
- 未执行的检查：200% 文字放大；中文输入法（IME）实测；真实 Windows 缩放（100/125/150%）；其余主题组合的全旅程；读屏。**kit 缺陷**：未发现需要上报的新缺陷。

## 用户反馈与确认

尚未获得本版本的用户确认。仅在收到真实反馈后替换这句话，并记录其实际范围。

- 用户反馈来源、时间和原话或忠实摘要：（无）
- 用户实际看到的入口、完整资源版本及场景：（无）
- 明确认可的范围：（无）
- 要求修改或仍未认可的范围：（无）
- 已有确认可复用的依据（如适用）：（无）

## 修订与交接

- 本次变更影响哪些原确认：无已有确认；此前没有 #18 的界面确认版本。
- 需要用户判断的具体效果：① 知识库顶部“全部资料 / Wiki / 记忆”三视图与记忆下的六个子页签是否合适；② 显式“记住”对话框右侧实时预览的信息量；③ 审核队列“原句 → 候选 → 差异”三步面板与批量规则；④ Wiki 页的 Current picture / 来源与历史 / override 三方比较；⑤ 遗忘对话框先选“知识 / 来源用途 / 原文件”的方式；⑥ 来源设置分为“资料范围用途 / 解析覆盖 / 会话来源”三块。
- spec/plan/tasks 的对应引用：[spec §18](spec.md)、[M11](tasks/M11-workbench-release.md)；实施前以确认后的原型各页为准。
- 实施与验收应打开的页面、状态及源码：`prototype/index.html` 与上表“实际定位”；演示面板的走查步骤逐条对应旅程。
- 真实后端/存储/外部副作用仍需验证：授权网关与旁路、一次提交与崩溃恢复、双时态存储、遗忘清理与影子历史、备份恢复、向量与检索性能、Extractor→Organizer 真实编译与新源重审、MCP/CLI 协议、三平台包内行为（A01–A72 中不可由 HTML 证明的部分）。
- 未覆盖项（诚实列出）：Wiki 关系页（`relations/`）只有空态；`_schema.md`、`USAGE.md`/`knowledge-bootstrap` 只在文案提及；回滚发布只有版本比较，没有“回滚”按钮；日记/星标/档案分类沿用现有，仅演示文件与标签；自动化中心为示意，真实界面由界面修复 Change 提供；编辑器为只读渲染 + 选中记住，不是真实富文本编辑；Skills 草案只有两个固定样例；未做中文输入法与窄窗以外的断点验证。
- 下一步与当前有效的授权：等待用户对上述六点体验后的明确反馈；确认前不启动依赖这些布局的 M11 界面实施。
