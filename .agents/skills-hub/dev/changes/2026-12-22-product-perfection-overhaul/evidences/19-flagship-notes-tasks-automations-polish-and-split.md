# A19 · 19 知识库、待办任务与自动化体验精修、性能治理及 11 个超大文件拆解 · 验证进展（未签收）

原票：[同名任务](../tasks/19-flagship-notes-tasks-automations-polish-and-split.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：Notes精确失效/隐藏停取、Tasks列表虚拟、Automations统一控件/普通操作、11大文件拆解。
- 当前具体收口：冻结联合只覆盖 B10/B11/B12 独立切片（各见对应 B 票），不能证明旗舰 Notes/Tasks/Automations 全模块拆分与原型。5ebc 有独立 Notes 首次加载所有权和相关来源，尚无本票完整真实覆盖；按原任务补关键入口。

## 实际来源与分支边界
- 本次分支索引未发现能准确归属于原票的专有 feat/fix ref。共享来源与原入口如下，不借其它票的名称签证。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：Notes/Tasks/Automations 常规单测与原 viewer、tasks/automation-forms、explorer-keyboard等普通入口。
- 原后续缺口（历史记录，不替代已知新事实）：Notes树 B06–10及Tasks B11/12可跟随产品拆解；单一测试批，不并行重活。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 后续实际宿主回执（#532；范围明确，非当前 SHA 整票）

[正式 Linux #532](https://github.com/NAMEWTA/huhu/actions/runs/51768171724)，QA edc6ac64cfa127c2f46584e98cde5aa5c832cdb6，真产品 c0b86639ea701726839359caa319d809b90824a1、tree 8a67a5ccb5b0466c3b9c5e02a001938b849657c2，原 artifact 260012B/63 项、SHA256 ea13d9152efda1a40b21c34b87ef9e2bad5dfc33bf878e543baf367013aab6d8，CRC全过。十单测文件与五条原生旅程之外的结论不外推。

- A19相关六组计划内 **28/28**：虚拟行1、目录视图12、列表7、TasksModule选5、派发摘要选1、图 memo选2；165个其他已登记但未选项（125+10+30）不计作通过。
- 原2条真实 Linux x64 headed Electron/Xvfb 原生旅程 **2/2**，均 exactInventory、1次、零跳过、原 owned child-exit：完成页450日/675任务 compact/default/touch 三密度（12/19、12/19、10/15实际组/行观察），千任务依赖轨道窗口/实际圆心/读屏/批选及1280×800合成截图一张验真。旧#525的日期入口timeout及#529监管124仅历史，不应继续列作当前#532红，也未消除其原历史失败。
- 同批另有B05四文件150/150、三条原位草稿与提交旅程3/3，见B05，不能将该票据套给 A19全部 Notes/Tasks/Automations。

### 当前独立源码审计与尚待验收

5f7fe0d97466f20773c8e49b82be9fc486aaecc2 已含 c0b86639 原SHA祖先；祖先不是同SHA复验。原11个 >950 LF大文件现有逐源如下（原口径精确 LF；另列 PlanDirectory）：

| 文件 | LF |
|---|---:|
| plugins/notes/src/ui/notes.css | 1561 |
| plugins/notes/src/ui/KnowledgeMemory.tsx | 821 |
| plugins/notes/src/ui/documents/DocumentSession.ts | 1761 |
| plugins/notes/src/ui/NotesModule.tsx | 1897 |
| plugins/notes/src/engine/knowledge/recall.ts | 1484 |
| plugins/tasks/src/engine/dispatch.ts | 823 |
| plugins/tasks/src/engine/index.ts | 1721 |
| plugins/tasks/src/ui/tasks.css | 1309 |
| plugins/tasks/src/ui/TasksModule.tsx | 1708 |
| plugins/tasks/src/ui/TaskEditor.tsx | 1452 |
| plugins/automations/src/engine/plan-service.ts | 946 |
| plugins/automations/src/ui/PlanDirectory.tsx | 720 |

尚有原目标8处 >950 LF，不许用仅切文件或脚本声明签行数及职责门。已检查 NotesModule 的 inspectorActive/outlineVisible 和 NoteInspector links open&&active+Crossfade读取门；结构存在不等于原生隐藏停取/外改复位全部实证。单独真实入口应验证文档详情隐藏→正常事件→重新开启、跨文档迟到/连接恢复，另原三视图与#532原五条旅程在最终同源复验。

Automations 当前目录的筛选按钮原无激活数，来源下拉曾只由当页20项与 action catalog 合成，从而漏跨页、已关闭或只退休来源。拟独立真实 tests-first+产品候选：沿本主体 plans.list 同Vault权限的 opt-in 全来源摘要，旧普通/外部行为不扩，独立真实筛选激活数、已失效项、弹层实际生命周期、真实计划变更和大库 SQLite EXPLAIN/重复读；尚未实际运行，不记入#532或任何已签收。其余原票 M04/M05/K10 轻暂停+撤销、计划上游失权和终端审批的宿主验收互不替代。最终依本票三项全部原证同SHA及A24再签，现未达成。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

[Web 长文](../../2026-12-22-workbench-delivery-program/source/windows-e2-editor-cad96c923.json) 90 秒等正文请求超时，20 键均未执行，无保存。旧 89 秒观察亦超时。[分派器分段](../../2026-12-22-workbench-delivery-program/source/windows-e2-diagnostics-cad96c923.json) 10,000 项列表含目标。vault.info 两次各 26.6 和 24.3 秒，notes.list 20.1 秒，vault.indexSnapshot 29.4 秒，时段有重叠。下一步复核工作台名称和可写性查询不触发无关统计，外部默认契约与实际统计入口保持。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

[长文](../../2026-12-22-workbench-delivery-program/source/windows-e2-editor-9bec8ab27.json) 的 L3 Web 正文在 58127 ms 打开。20 次原始按键收到输入，notes.save 仅发一次，35758 ms 后传输失败，没有保存回读，20 键均不计有效样本。全阶段 15 成功、21 失败、1 跳过。重复订阅 notes.list 和 vault.indexSnapshot 的响应记录已保留，不能断言它们是保存失败的唯一原因。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

[Windows 分段验证](../../2026-12-22-workbench-delivery-program/source/windows-unit-af29cfd2e.json)。过滤宿主停用只发重同步，旧能力仍在时 Markdown 与 TXT 延迟保存均误放行；另有 3 种普通文本未停写。接入既有知识权限边界，保留独立技能来源。Web 重查期间的新末字只在当前授权确认后留档，临时失败时提供当前路径的原页重试。复测写条件 19、会话 140、档案 20、插件停用 3，均通过。长文与设备暂未计为成功。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

[Windows 批注与索引](../../2026-12-22-workbench-delivery-program/source/windows-journeys-af29cfd2e.json) w30-obs 10/11。真实双向定位在切换源码后再次选文失败。追踪中首次打开批注成功，切换后即时查询 .count() 未等到源码挂载，第二次调用时源码已被选中。f14952b8e 仅改用模式选中与正文真实可编辑状态同步，保留原超时和浮层清理断言，待合入复验。[L3 长文](../../2026-12-22-workbench-delivery-program/source/windows-e2-editor-af29cfd2e.json) 保存回读已成功，耗时仍长。

## 2026-12-26 · 目录与恢复机制 a0de99d2e

[批注及目录实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-ebb231a20.json) 使用测试 ebb231a20 与产品 af29cfd2e，git 对比仅改动测试与开发记录。D03 等待源就绪后原流程通过。初次打开应只读一次的反例实收两条 notes.list，原实现失败。标签、目录、初读与撤权反例见[逐文件记录](../../2026-12-22-workbench-delivery-program/source/windows-unit-a0de99d2e.json)，改动前空标签多查一行、首目录重读与迟到失权共 3 败，改后标签 2/2、资源树 30/30。还需新构建验证实际读取和保存回读。

## 2026-12-26 · Windows 整合版 62aff085f

[Windows 实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-62aff085f.json) w32-obs 批注与目录 11/11。首次打开只有一次 notes.list，切换后观察和 D03 再次选择源码都通过。w32-times 3 成，两个需 Linux 固定版本受控 Codex 的任务派遣用例按条件跳过。模板与跟进不能报通过。

## 2026-12-27 · Windows 工作台定向复核

[首败与修复](../../2026-12-22-workbench-delivery-program/source/windows-unit-b093ad7e6.json)覆盖卸载后迟写、模块拒绝、批注与正文同页重试。105002 项引擎启动超时仍需定位。[F09 记录](../../2026-12-22-workbench-delivery-program/source/windows-journeys-fc5c6590f.json)。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

[大文档、批注、附件和 SSH](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c8b83d02.json)共 17/17。F09 105002 文件库原首启超时，[首建优化后的独立桌面](../../2026-12-22-workbench-delivery-program/source/windows-note-large-e300ddd1b.json) 1/1，冷开、热切换、输入及保存读回完成。只证实这一轮。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`0690ece67` [实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0690ece67.json)中任务 7/7，自动化 3 过、3 败、1 超时。首轮 [U11](../../2026-12-22-workbench-delivery-program/source/windows-journeys-8729cab1d.json) 和 [UX09](../../2026-12-22-workbench-delivery-program/source/windows-journeys-be85b2c08.json) 保留原始失败。见[任务来源与撤销](../../2026-12-22-workbench-delivery-program/source/windows-unit-3a6245322.json)和[补验](../../2026-12-22-workbench-delivery-program/source/windows-unit-899a727dc.json)。停用来源仍可紧急暂停，恢复是否可用取决于新修订的操作权限。换库和关抽屉不应恢复旧请求。等新构建确认实际操作。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

部分。大文档、附件与批注 14/14，待办 7/7。自动化首轮 3 过 3 败 1 超时，复验 9 过 1 败 1 超时。保存完成后关闭、历史返回、筛选撤销及任务插件回挂现已定向通过。830360898 单测 49/49，回程实机 6/6。待同版性能与全量。 [本机分轮实录](../../2026-12-22-workbench-delivery-program/source/delivery-20261226.md)。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[编辑器宿主检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-c2dc594a6.json)解决两处 ImportMeta.hot。[终端命令](../../2026-12-22-workbench-delivery-program/source/windows-journeys-07d5913e7.json)同一版先拒绝、确认无触发无会话，后批准产生新标识、只运行一次，撤销后核对历史。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

[原检索](../../2026-12-22-workbench-delivery-program/source/windows-unit-07d5913e7.json) 10 过 1 败。隐藏后重连读到两次，撤权时 Notes 还会在提交清空前重置查询。新反例覆盖联合和会话两类检索，显示或隐藏撤权，原实现 4 败。fd960b207 随页面可见性启停读取，只补重置宿主未清的两类历史。夹具与两处真实宿主使用相同的 flushSync。[修复后 15/15](../../2026-12-22-workbench-delivery-program/source/windows-unit-806b95900.json)，[详情、资源树与模块回程](../../2026-12-22-workbench-delivery-program/source/windows-unit-views-806b95900.json)另 70 项通过，任务目录、依赖图与派遣 57 项通过。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

核心记忆、检索与诊断停放[原实现 15 过 5 败](../../2026-12-22-workbench-delivery-program/source/windows-unit-057cec1a3.json)。在途移出结果不重发、草稿保留和失权后重读由 ffd31b3e0 修复，[交叉淡入与详情 50 过](../../2026-12-22-workbench-delivery-program/source/windows-unit-6b09aa377.json)。另查任务与提醒 [151 + 35 过](../../2026-12-22-workbench-delivery-program/source/windows-unit-plan-5cc836079.json)，类型检查和重建单列。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

955182913 用现有异步守卫表达延迟确认，保留切库与失权反例。[修复后类型检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-acdd76c07.json)通过。93e78b192 [运行列表与回执](../../2026-12-22-workbench-delivery-program/source/windows-unit-supplement-93e78b192.json) 8/8。[隔离桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-93e78b192.json)已完成任务多日期、自动保存与隐藏反链通过。长列表返回读到平铺正文 191，需分辨是否真实错页。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[原文回读失败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f5984a5e6.json)后固定 240 项、末行正文及可见编辑器。[独立桌面诊断](../../2026-12-22-workbench-delivery-program/source/windows-pressed-row-ff525f345.json)按下与抬起同一路径且 scrollTop 均为 5688，中间 Preact 移除该按钮，未发 click。eb145c6f7 沿用 @pierre/trees 的补丁，将区分流式、吸顶及停放行的路径键交给 jsx 第三参数。独立审查复核了锁定版本的 key 读取和拖动处理。[离线锁定安装与双构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-fa82b337f.json)后，[回读、自动保存 2/2 和资源树 10/10](../../2026-12-22-workbench-delivery-program/source/windows-journeys-fa82b337f.json)，无重试。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

[定向单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-73cfca816.json)覆盖千条任务列表、节点与边引用稳定、原生选项、历史和当前名称、暂停撤销、拒绝审批与上游失权。[实际入口 6/6](../../2026-12-22-workbench-delivery-program/source/windows-journeys-73cfca816.json)核对自动化卡片和审批、任务轨道千条窗口、紧凑标签、自动保存和隐藏关联栏。另见[树及标签](../../2026-12-22-workbench-delivery-program/source/windows-unit-a0de99d2e.json)和[批注操作](../../2026-12-22-workbench-delivery-program/source/windows-journeys-62aff085f.json)。三个插件全量与拆分行数终验未签。
