# 一户一库与工具插件的职责

## 现有实现和拟接入位置

账务主链初查基线 `fdfb38cae76a98d6cd4ba2c21354dfdfb3cdea25`。本轮另在 `ba45e6479` 对照作用域服务。本表左侧是当前实现，右侧是提案，两者不要混读。

| 现有仓库依据 | 本 Change 的复用与隔离设计 |
| --- | --- |
| [个人账本清单](../../../../../plugins/ledger/huhu-plugin.json)、[store.ts](../../../../../plugins/ledger/src/engine/store.ts) | 现有 ledger 在 Vault 的 .huhu/ledger 下维护 books.json 与各 state.json、个人流水；不是企业复式总账。本插件拟用独立 ID **firm-books** 与能力前缀 **firmBooks.**，ID 命名须在开发票核对现有校验，不复用 LedgerRecord，不把个人账迁来或让两插件互读。 |
| [个人账本导入](../../../../../plugins/ledger/src/engine/imports.ts)、[界面贡献](../../../../../plugins/ledger/src/ui/contributions.tsx)、[现行设计系统](../../../../../.agents/skills-hub/dev/notes/context/design-system.md) | 可借其“映射→预览→确认→查回执”的交互与全局公共控件。只抽与业务无关的精确金额/表格概念，禁整包依赖个人收支分类、自动冲并或个人统计。 |
| [内置插件元数据](../../../../../packages/contracts/src/builtin-plugin-meta.ts)、[Engine 注册](../../../../../apps/engine/src/builtin-engine-registry.ts)、[UI 延迟入口](../../../../../packages/workbench-app/src/builtin-ui-registry.ts)、[manifest 校验](../../../../../scripts/check-plugin-manifests.mjs) | 未来增加独立 manifest、包、Engine descriptors/handlers、UI meta/runtime、约束测试及依赖注册，默认关闭。不为未启用的客户财务模块启动后台任务。提供相同回执接口给桌面和工作台；首期权限未核验的 Web/远程入口禁用，不能让“在本机浏览器打开”自动提升权限。 |
| [SQLite 引擎样例](../../../../../plugins/automations/src/engine/plan-database.ts)、[操作记录](../../../../../packages/vault/src/operations.ts) | 借现有 Node/SQLite、受限路径打开以及事务实践；事务所私有写入不经个人 state.json，不将带原件的内容放进通用操作日志。SQL 内凭证、分录、序号、意图回执和审计事件一起提交；失败一起回滚。 |
| [搜索监听忽略目录](../../../../../packages/vault/src/watch/snapshot.ts)、[同步分类策略](../../../../../plugins/versioning/src/engine/sync-policy.ts)、[服务状态路径检查](../../../../../apps/engine/src/server-state.ts) | 默认忽略某目录不等于能保护资产，也不能把 Unix 特定目录检查冒用到 Windows。提案：Engine 通过专属宿主适配取得**Vault 之外**的本机私有数据根，Windows ACL/路径重解析点和 macOS/Linux 属主权限逐平台验证；无受限目录/授权则不创建、不回落到资料库或用户文档目录。控制复制、普通备份、同步、外部读能力也需测试。 |
| [账本现有设计](../../../../../.agents/skills-hub/dev/notes/context/ledger.md)、[UI 回归教训](../../../../../.agents/skills-hub/dev/notes/errors/electron-e2e-and-ui-pitfalls.md) | 私有账绝不注册个人 Ledger 导出/公共搜索/活动流。状态刷新使用按主体与账套划分的查询键，旧响应丢弃，写后取回执并刷新；不靠 UI 隐藏按钮代替 Engine 授权。temp/sources 本地只见 orca，无可复用的企业会计内核。 |

## 数据所有权与实体

事务所小目录只存随机账套ID、允许展示的短名、启停和本期工作状态；制度模板注册表存版本、科目定义、适用条件、规则来源，不存任何客户金额/发票/银行行。同机 **每个账套独立 SQLite 文件 + 私有原件目录**，不同库绝不 ATTACH 或跨库查询。单个法律主体不因税号或名称更改自动合并；目录与分账库采用各自原子事务、创建中/就绪标识与恢复核对，创建中途故障不出现半个可打开的账套。数据库内校验唯一 book UUID 和模式版本；附件 ID 由可信 Engine 构造，不接受任意文件路径。目录和本账对不上即停止。

| 对象 | 关键字段、关系和约束 |
| --- | --- |
| FirmTemplateVersion / Book / ChartVersion / Account / Dimension | 准则、地域、币种、有效期、父节点/规则和来源。账内复制已确认版本；创建子目要校验环、同级/账内编码冲突及父节点可用性。会计科目与往来客户/部门等辅助维度区分，避免为每笔发票建一个科目。 |
| Period / Opening / Handover / SourceDocument / Representation / StatementLine | 开始/结束、收入/费用期初累计、试算快照、交接双方/原件载体、同一业务单多载体、稳定业务键、对账户和币种。文件可跨多笔凭证作依据但只在同账；原始记录只追加订正与关联，不能无痕替换。 |
| MatchAllocation / Voucher / Entry / PostingReceipt | 分配表连接票据、银行行、已记账业务/往来，可标部分分配、未达、争议；不直接写总账。凭证和行同事务、操作权限+会计规则双重检查，草稿修订号冻结，冲销引用原凭证ID。整笔使用本位币最小单位整数、长度/范围约束，禁止 JS Number 运算和截断小数；超出受支持精度进异常。 |
| AuditEvent / BankReconciliation / ReportDefinition / Snapshot / FilingItem | 审计保留主体、UTC时间及账套业务日期、动作、对象、前后版本、原因、意图键；不含账号原文、附件内容或整张凭证。定义用受限汇总/算式、符号和明细方向，不允许任意 SQL。快照记查询区间、制度/科目/映射版本及已过账集合的高水位、来源凭证ID和调整记录；已签发工作稿不可被新定义覆盖。申报事项记录独立状态和人工回执。 |

## 资金流、凭证与报表如何衔接

读取时先以授权上下文检查当前 Vault/事务所/账套/实际操作人/会话世代，再拿只指向这本账的句柄。读、浏览附件、导出、恢复都不能仅相信 UI 传来的 bookId；一条凭证中的所有明细、附件、分配都限定在同一账套。切户立即撤销报告/附件临时下载能力、清空预览、正文缓存和待处理响应。UI 的浏览器存储只保留非敏感外观，不缓存客户资料；禁用公共 AI、摘要、通知预览、遥测正文和通用最近文档。外部工具默认**不可开放**，而非仅关闭默认按钮。

过账前再校验草稿版本、审核身份/证据、账期、叶子、金额、两方合计和准则。以同一 book+intent ID 查输入摘要：同键同数据返回已写回执，异数据拒绝；过账采用单数据库写事务分配连续正式号并置已记账。跨文件的原件先在本账私有区封存校验，再原子登记；崩溃不留“引用存在、附件丢失”的正式记录，残留隔离待清、不删原件。

报表首先按相同高水位构造已记账试算。资产负债表用时点、按规则区分方向/抵减/往来重分类；利润表用期间的收入费用，会计损益结转行具有用途标记并与业务发生分离。试算稿在结转前将当期未结转损益桥接至权益；已结转月份只用真实本年利润/利润分配余额，严禁两边都加。年中启用需已审的期初明细、本年累计、年初对照；不能用启用日期假装年初。每个报表行下钻到对应凭证，允许表内公式行继续下钻至子行；文本备注与缺漏项也要联到版本。

## 可恢复与威胁边界

私有库、WAL/SHM、附件、备份、打印/导出临时件和预览均纳入边界；不能宣称 SQLite 自带静态加密。真实启用前用成熟加密组件与主机保管验证静态保护和**可移机恢复**，不自制密码学；法规适用、安全控制、访问和经授权恢复未验收前只许合成试点。应用分账保护不防同一主机管理员、受损系统或有意外传，运营还需受控设备、授权、合同、恢复介质分开保管等。导出需主动选择目标和客户，默认屏蔽敏感字段和原件，CSV/表格防公式注入。普通 Git、默认 Vault 同步/备份、公共全文索引不得囊括任一财务内容。退服务仅停用，销毁非 MVP；禁止“删除客户”级联擦账。

备份通过一致性快照（含已提交 WAL 的结果）、只读原件与清单组成，以账套ID/版本/数据高水位校验；输出后验证摘要和笔数。恢复到全新隔离目录后只读检查原件、账簿和黄金报表，可能的同名/已有账套必须停下，显式选择且保留旧库。若不能安全恢复密钥，不能宣称有加密备份。每次正式投产前用合成客户演练移机恢复。生产性能目标、失败场景与勾稽量见[计划](plan.md)。

## 与工具插件分离

[工具接入](tools.md)只处理用户在工具页明确选择的文件和搜索词。引擎不获取账套 ID 或调用来源插件服务。账务只读用户手工登记、清单和凭证，知识库无识别入口。

## 当前使用设计与原型定位

[版本与真实走查范围](prototype-review.md)对应 [index.html](prototype/index.html) 及同目录 CSS、JS。[交互说明](ux.md)包括独立工具模块与手工接账。新入口复用同一 HUHU Shell、账本控件与月度工作面。按 [PageLayout](../../../../../plugins/ledger/src/ui/LedgerLayout.tsx)、[共享尺寸](../../../../../packages/ui/src/styles/tokens.css)和[项目规范](../../notes/context/design-system.md)校准。桌面依赖 Electron 44.9.1 对应 Chromium 152.0.7977.167，原型仅依赖标准浏览器能力，不调用宿主。实际桌面宿主效果尚未验证。

| 页面 | 布局与事件 | 实施应保留 |
| --- | --- | --- |
| 主体与月份 | [view.js](prototype/view.js) 的 head、render 和 [actions.js](prototype/actions.js) 的 chooseBook、renderChooser、switchBook、guard 调用，样式 [style.css](prototype/style.css) 的 .hu-page-head、.chooser | 保留原户未保存编辑选择和上次月份。搜索只需目录，演示每页 30 户。底部三个演示快捷方式及重置按钮限原型。 |
| 月度做账 | [view.js](prototype/view.js) 的 queue、proof、entry、detail 与 .workgrid、.detail-scroll、.sumbar | 资料清单、依据和凭证同页。1390px 起在当前密度下证据与分录并排。紧凑窗口改上下，窄屏让表内横滚，合计与操作相邻，状态与操作同行。 |
| 工具 | [离线样例](prototype/tools.js) 的 renderModule 与 hubAction，实际操作见 [ToolsModule](../../../../../plugins/tools/src/ui/index.tsx) | 只在工具内展示 OCR 分页结果和网页摘要。离线样例不接收密钥，按[演练](fixtures/tools-walkthrough.md)核对隔离。 |
| 期初接账 | [opening.js](prototype/opening.js) 的 openingPage、openingCheck、refreshTrial、openingAct 与 .open-table、.aux-table、.takeover-footer | 年初、累计、上月末和未清明细在一页勾稽。上期末只进一次总账。已启用资料只读，生产保存原件引用、版本与审批。 |
| 导入、模板、核销 | [imports.js](prototype/imports.js) 的 parseImport、mapBank、parseBank、templateDrafts，原生 #dialog；[actions.js](prototype/actions.js) 的 matchDialog | 单批一个公司和账期，修改输入使预览失效。人决定模板，分配时显示相同往来的期初与已记账单据。生产适配需按账户和往来 ID 校验。 |
| 账表和月结 | [model.js](prototype/model.js) 的 snapshot、trialRows、addClosing；[reports.js](prototype/reports.js) 的 reportData、ledgerPage、explain、exportSheets；[view.js](prototype/view.js) 的 closePage | 同一个取数起点，期间损益排除结转，余额表包含结转。试算稿可下载、回查，正式定稿与验证前置见 S08–S11。 |

数据结构在现有设计上补足三项。Opening 的每个末级余额同时指向源表版本和原行。往来未清项指向该余额和原单，分配可引用期初项或新业务的未清项。导入预览记录账套、账户、期间、映射、源行、判定与版本。版本变化时要求重新确认，不重新运行一轮不同的匹配后直接提交。正式金额沿用[项目最小单位契约](../../notes/context/ledger.md)，离线样例数值模型不能直接用作 Engine。

## 月度做账界面与动效

### 这轮保留的行为

| 对象 | 输入与输出 | 权限或副作用 |
| --- | --- | --- |
| 工作台 | 切公司、会计月、模块、示例账套，对应清单和表单同步变化 | 切换前保护未保存分录。工具演练只用独立样例，不增删账务资料。 |
| 资料清单 | 导入或手录后按类型、状态、关键词筛选，选择、全选、批量核实或制草稿 | 全选限当前筛选结果。改变范围时清理不再可见的勾选。勾选和切换本身不写凭证。 |
| 单据与凭证 | 根据业务类型展示买卖双方或收付双方、编号和金额，同屏编辑分录、汇总和校验 | 合成票面只用于对照。核销、复核、记账保持分步。已记账记录只读，更正另行制单。 |
| 报表与期初 | 输入余额和未清项后核对，记账后出试算稿并可追溯 | 原型状态只在当前页面。仍由用户显式下载 CSV。 |

### 为什么这样排

参考 [HUHU 账本实机图](../../../../../docs/screenshots/ledger.png)、[标题栏](../../../../../packages/workbench/src/shell/WindowTitleBar.tsx)、[模块轨道](../../../../../packages/workbench/src/shell/module-rail.css)和[现有标志](../../../../../assets/brand/huhu-mark-mono.svg)。第一行选择公司，第二行选择会计月份和查看本月进度。侧栏保留模块导航，消除同一公司在三处重复出现的问题。账务状态同对应动作就近排布。没有启用期初时可直接保存草稿，上期核对只有一个主入口。账本选择器和导航抽屉在窄屏仍可用。

选行后，左侧保持资料排序，右侧从收付款或发票字段看到分录，合计与借贷列对齐。颜色区分票据种类，文字始终保留。宽度来自工作区和详情区，收起导航就能重新分配空间。窄屏表格保留借贷方向和列标题，横滚限表内。参见[行为与恢复](ux.md)。

### 动效接入

- 参考 [animated-background](../../../../skills/dev-ui-motion/assets/components/navigation/animated-background/guide.md) 和 [HUHU 控件动效](../../../../../packages/ui/src/styles/components/control-motion.css)。[actions.js](prototype/actions.js) 处理键盘和点击入口，[view.js](prototype/view.js) 更新队列及选中态，[motion.js](prototype/motion.js) 只做显示、焦点和滚动恢复。
- 资料类型的底色随实际按钮位置移动。画廊的 280ms 调至 HUHU 同级切换 200ms，保留 `cubic-bezier(.22,1,.36,1)`。不做悬停预选和额外拉伸，避免把路过的按钮误当作已过滤。连续操作从当前可见位置转向，重排立即归位。
- 上一笔和下一笔仅让详情沿切换方向偏移 6px，160ms 淡入。模块、页面和弹窗用 180ms 进入。输入金额直接重算，校验和审批无延迟。导入等待绑定本地文件读取，取消或替换不会把迟到结果写入下一次操作。
- 减少动态效果、强制颜色模式下直接到最终状态。强制颜色模式用轮廓标出选中项。离开页面时撤销动画、解绑监听并断开尺寸观测。离线页面未引入动画运行库。
