# 编辑器与十大内置插件逐项完美化蓝图（Plugin Experience Blueprint）

> 本蓝图已根据对抗性审查（K02–K04、K06、M01–M05、M08、F19–F31、N03）全面校准所有代码定位、安全边界与真实行为。所有修改严格遵循：**100% 保留现有能力、零兼容直替内部实现、绝不损用户业务数据或静默扩大外发授权**。

---

## 一、已证实高危缺陷清零清单（B1–B10 精准校准版）

| # | 所属域 | 源码证实的精准缺陷（已剔除过推与错定位） | 安全可控的零容忍修复方案 |
| --- | --- | --- | --- |
| **B1** | **Mail** | `MailComposer.tsx:433,603-613` 支持粗体与链接，但 `draft-content.ts:50-60` 仅抽文本与换行，`outbox.ts:319-327,346-367` 与 `smtp.ts:22-33` 未传 HTML，导致**粗体标记与仅在 `href` 中的链接地址发送时丢失**（注：已写在正文中的可见 URL 文字仍在；`graph-send.ts:5-25` 构造 MIME 后编码） | 同一结构化草稿双轨输出：① 仅序列化白名单标记、严格转义文本并校验 URL 协议的安全 HTML；② 带可见链接回退的可读纯文本。保持 `smtp.ts:70-72,115` 仅信封携 Bcc 与 `graph-send.ts:10-20` MIME 携 Bcc 的语义，两路均禁读本地文件或外网，并覆盖附件、回复、部分收件人成功与未知回执回查（M01） |
| **B2** | **Mail** | ① `imap-message.ts:4,83-108` 对缓存大小不匹配、未删除且超过 `MAX_IMAP_SOURCE_BYTES`（2 MiB）的邮件直接推进游标不纳入本批列表（覆盖未缓存及尺寸变化，不删服务器原信，但在客户端消失）；② `conversations.ts:70-98,238` 扣掉全部本机账号地址后无外部参与者即略过自发自收会话；③ `outbox.ts:319` 使用 `@huhu.local` Message-ID（不宣称已证投递率，按标准 RFC 规范改为发件人域名） | 大信先拉取元数据与安全摘要入列表，大附件/完整源码展示占位并支持按需下载、失败重取与离线说明（同步协调 `message-cache.ts:51-93,626-638` 缓存预算）；修复自发自收与多本机账号会话归组，同时验证回扫不产生假新信通知 |
| **B3** | **Safe** | `SafeSettingsPage.tsx:38-53,76-105` 修改不可找回主密码缺少“确认新密码”二次输入（而初设页 `SafeModule.tsx:246-248` 已有双框）；`EntryEditor.tsx:453-474` 密码编辑缺显隐与随机生成辅助（保留留存/设置/清空语义，新增显隐**不等同于**跳过重新授权）；Web 端复制密码无桌面 `index.ts:724-739` 等价的 30s 关页后清空保证 | ① 改主密码强制双框一致校验 + 强度提示；② 引入 `<PasswordInput>`（显隐+强密码生成）；③ 桌面保留 30s 串行清空与倒计时，Web 端如实告知无法在关页或被拒权后强制清空并提供一键手动清空按钮，绝不误清用户后复制的剪贴板内容；④ `UnlockScreen` 仅认证成功后清空密码输入 |
| **B4** | **Safe** | `store.ts:218-239` 留有 `legacyRing` 读取器（`safe.test.ts:204` 仍测旧环解锁）；`store.ts:417-475` 成功发布新清单后未回收已被替换的旧 `.bin`。*(纠偏：`plugins/safe/src/engine/index.ts:138-151` 是访问判定与 reveal 前后风险复核，**严禁删除**！)* | 按 `AGENTS.md` 同批撤除 `legacyRing` 读取及旧格式测试；遇仅有旧文件、混合代或清单损坏时**显式拒绝读取并提示**，严禁当空库初始化、迁移或删除；只回收**能证明属于本应用且未被当前清单、在途发布、导出快照和 `sync.ts:657-661` 本地留存引用**的废弃对象，归属不明一律保留（K03） |
| **B5** | **Versioning** | `plugins/versioning/src/engine/sync.ts:78-97,117-127,628-677` 的 `HUHU_INCLUDE` 未包含 `.huhu/ledger/` 与 `.huhu/mcp/`。*(重要纠偏 K02：绝不能静默改为“默认全量纳入”，否则已配远端的老用户升级后会自动外发财务与服务配置！且 `plugins/mcp/src/engine/import.ts:301-328` 的导出仍可能含 `cwd`/命令/参数，不能整包外发！)* | **维持默认不自动外发**；新增**显式同步范围预览与用户逐项勾选**（账本正文、账本附件分开选择，MCP 在 `plugins/mcp/src/engine/index.ts:74-97` 脱敏基础上进一步剔除本机 `cwd`、命令路径、参数秘密、本机授权、密钥、令牌和工具开放决定；换机须重新授权，预览显示目标远端与跳过原因，始终排除 `.huhu/local` / `runtime` / `cache`） |
| **B6** | **Notes / Editor** | `RichMarkdownEditor.tsx:656` 与 `FindReplaceController.tsx:214-229,313` 在阅读模式和只读库禁用内建查找（不代表浏览器原生查找失效）；`NoteDocument.tsx:123-169,364,386-399` 工具栏查找开模态框，点击命中项经保存检查后切到源码模式 | 统一内联查找栏覆盖实时预览 / 阅读 / 源码三模式（只读与阅读模式禁用替换仅开查找），移除强制跳源码的旧搜索弹窗；完整验收 IME、跨行与 CRLF 定位、Esc 回焦与批注不冲突（M04） |
| **B7** | **Notes** | `TextFileView.tsx:71,96-100,167-170,186,197-200` 将不支持编码与混合换行共用同一提示文案，缺少本地 `Mod+S` 保存和未确认写回执专态；`NoteExplorer.tsx:225-228` 新建文件夹按钮未对齐 `canCreate`（`vault.ts:102-127` 后端有写保护，未越权写盘） | 明确区分编码不受支持与混合换行提示，补齐 `Mod+S`、未确认写回执恢复横幅与目录按钮只读禁用态，同步覆盖 `HtmlPreview.tsx:50` 源码视图与 `EncodingConversion.tsx` |
| **B8** | **Tasks** | `TaskEditor.tsx:1066,1089-1095,1134-1141,1163-1164` 冲突区直接输出原始 `JSON.stringify` 与裸只读 `<textarea>`；同时需严格区分新任务创建与既有任务失焦保存（`TaskEditor.tsx:390-437,1020-1024`、`alignment-workbench.spec.ts:137-144,177-195`） | 用可视化字段级冲突对比替代原始 JSON，保留可复制抢救区、取消离开与按最新版本重提；**分拆保存语义**：① 新任务须由用户主动确认（点击“新建/提交”）才创建任务，绝不未确认自动创建；② 已有任务**保留失焦、切换与离开时的受控保存与撤权拒写行为**（不做静默行为变更）；③ 离线/未决草稿按宿主分域：桌面端拟议存 `.huhu/local/task-drafts/`，Web 端沿用按资料库与登录身份严格隔离的浏览器草稿（`browser-drafts.ts:7-22,42-55`），断线留稿、换身份后旧稿不可见，原身份恢复连接后先按原 `intentKey` 查回未决写入结果再对照最新版本（M05） |
| **B9** | **Ledger** | `Records.tsx:183-205,401-435,563,659` 卸载清计时器导致 5 秒宽限期内切页丢失待删操作；正常单删走 `list → previewBatch → confirmBatch` 三步（注：当前清单与引擎未提供独立单删能力，预览承载了版本与影响校验） | **不可用“切页立即 flush”缩水 5 秒撤销承诺（K04）**！将待删除操作提升至跨页持有者（绑定 `(vaultId, bookId, recordId, version, intentKey)`），切至其他模块期间完整保留 5 秒撤销 Toast 与定时执行，仅在切换 Vault 或关窗时给出明确结算选择；若新增原子单删能力，必须贯通描述符、处理器、权限、预览版本校验与测试 |
| **B10** | **MCP** | `stdio.ts:36-55` 与 `transport.ts:80-83` 丢弃子进程 `stderr`（注：`runtime.ts:168-181` 已有其他启动诊断）；`transport.ts:20-40,53-64,86-111` 已有保留头/自连/重定向处理，但缺少统一网络目标校验；Windows 子进程退出清理需受控验证 | 捕获结构化退出原因与**有限脱敏片段**（严禁把原始 `stderr` 或命令行中的密钥/令牌暴露进 UI、日志或复制内容！）；按来源与传输类型分别核对回环/私网/远端与**重定向逐跳策略**（不得误拦用户主动配置的本机 MCP！）；许可预览与授权绑定来源修订与配置指纹（`plugins/mcp/src/engine/index.ts:51-52,105-107,119-122,211-216`），配置变更强制重授，支持 OAuth 取消重登；Windows 受控验证仅回收所属子进程树（M03） |

---

## 二、编辑器与十大内置插件精修、性能与拆解详案

### 1. 编辑器内核（`packages/editor`）
- **体验与稳定性**：`OkRoot` 在已加载 locale 时同步就绪消除切标签白帧；`Boundary` 绑定 `docName` 自动重置并给恢复按钮；`@` 引用菜单补齐 `scrollIntoView({ block: "nearest" })`、`aria-activedescendant`、鼠标同步与省略号，切换选中改局部类名不再每按方向键 `replaceChildren()`；`PlainTextEditor` 用 CodeMirror `Compartment` 热切换 `readOnly` 保留撤销栈（等宽字体按 Q3-Mono 决策）。
- **性能与不变量（M04/F29）**：`DocumentSession` **同步接纳编辑事务（绝不对会话真值加 300ms 延迟！）**，仅延迟派生大纲与属性面板计算；优化 `remembered-passages.ts:31-95`（注意 `NoteDocument.tsx:88-90` 仅在已保存且精确匹配时传入标注，优化目标为避免状态切换与保存结算时的重复重注册，同时保证脏稿态与撤销后高亮准确不残留）；共享只读轻量 Markdown 渲染器承载任务/评论短文本；修复 `comments.ts:168` 按文档路径过滤与全局单例污染（`hashchange` / `readOnlyOwners` / `mermaid.initialize` / `OkExplorer` 无限增长 Set）。

### 2. 知识库（`plugins/notes`）
- 修复选中文件行右侧 `...` 与边框重叠；笔记属性 `tags` 收敛为紧凑行内胶囊输入；修复 `WikiArticle` 因 `freshness.state` 改变重载丢滚动位置、键盘触发“记住…”失选区与 `exportMarkdown` 同步 `revokeObjectURL` 竞争。
- `ResourceTree.tsx:88-94` 改为精准事件过滤（不再因自动保存或无关任务事件清空整个目录树缓存）；替换全 Vault 缓存失效为精准键失效；隐藏 `NoteInspector` 暂停大纲解析、反链与全库任务拉取；`DocumentSession.ts:1162-1180` 的冲突检测保留断流补偿而非一刀切删除（F09/M04）；JSON 校验与记忆搜索合理防抖、审阅列表改游标分页、平铺列表虚拟化、图片优先走受控协议/Blob URL；清理经 AST/渲染核实后的旧分栏死 CSS 并拆解 `NotesModule.tsx`(1,317 LF)、`KnowledgeMemory.tsx`(1,389 LF)、`DocumentSession.ts`(1,370 LF)、`recall.ts`(1,115 LF) 与 `notes.css`(2,083 LF)。

### 3. 待办任务（`plugins/tasks`）
- 除清零 B8 外，消除 `TaskDispatchPanel` 空状态占位 `<p role="status">`，修复 `TaskGraphView` 首帧 `clientWidth=0` 测量错乱；统一使用 `Banner` 与 `KeyValueGrid`。
- 为 `CompletedBody`、`SearchBody`、`FolderBody` 已完成列表与 `RailList` 补全虚拟化（废除 `RailList` 每行 `ResizeObserver` + 同步读 `offsetHeight`）；合并重复的 `tasks.dispatch.summaries` 查询，保留 `TaskDispatchPanel` 仅在 `busyTask` 时由事件主导+断流兜底校准；`TaskGraphView` 节点/边全量 memo 化；修复渲染期 `setState` 与无依赖 `useLayoutEffect`；清除越界 `.hu-tw-detail-section`；拆解 `dispatch.ts`(1,649 LF)、`engine/index.ts`(1,445 LF)、`TasksModule.tsx`(1,268 LF)、`TaskEditor.tsx`(1,200 LF) 与 `tasks.css`(1,271 LF)。

### 4. 自动化（`plugins/automations`）
- 列表接口直接随单页返回计划操作权限标识与按去重 `planId` 聚合的 `planTitle` / `knowledgeReceipt` 摘要（逐主体权限过滤，历史名与当前名分离，彻底消灭原生 `<option>` 内嵌异步组件与打开菜单后延迟跳出新项，M05）；暂停操作带 5s Undo Toast 支持行内直接触发；筛选按钮补激活计数、来源下拉取全量来源；修复 `plan.png` 来源列缩进错位；用标准窄屏卡片替代破坏表格 ARIA 的 `tr { display: grid }` 黑客样式；统一 `<Field>` / `<Banner>` / `<EmptyState>`；补齐终端审批拒绝与上游失权后的来源回读。
- 搜索加防抖与竞态取消；`NewPlanDialog` 改远程分页搜索任务；`PlanDatabase` 调度与索引策略严格遵循 K10 与 F51（保留 `INDEXED BY plans_wall_clock`、挂起恢复与 `pendingOccurrences`，经查询计划与等价测试确认后再调整）；拆解 `plan-service.ts`(1,033 LF) 与 `PlanDirectory.tsx`(885 LF)。

### 5. HomeCLI（`plugins/homecli`）与共享终端（`TerminalView`）
- 空 Space 态改用 `<EmptyState>` + 主 CTA “新建 Space” + `<ShortcutKbd>` 平台快捷键；精简 310px 右侧辅助栏双重重复导航；补齐重命名与历史确认弹窗的取消、Enter 提交与行内错误；`TerminalView` 搜索条换用 `@huhu/ui` 控件补 `1/N` 计数，断连遮罩补重连入口，观察模式徽标避让底行 TUI。
- `TerminalView.tsx:295,554` 将 `onTerminalInput` 迁入 `useRef` 消除未来调用方不稳回调触发重连的隐患（注：现有 `ScopedTerminal`/`LiveWorkspaceTerminal`/`SshTerminal` 已稳定回调，F30）；关闭标签时清理 `visitedTabs` 与 6 个 ref `Map`；消除 `HistoryPanel` 因 `view?.version`/无关 Space 变化导致的整树重载；移除 `terminal-bridge.ts:13-92` 遗留压测逻辑并为 pre-attach 队列加有界背压；补齐 `workbench-tools.css` 顶行 `@layer` 声明；替换自造 `WorkbenchMenu.tsx`；拆解 **3,019 LF `HomecliModule.tsx`**、1,583 LF `sessions.ts`、1,176 LF `engine/index.ts` 及 4 套重复 Provider Dispatch。

### 6. 远程连接（`plugins/ssh`）
- 保持与 `homecli` 严格独立（不共享连接、凭据或派遣状态）；精简分栏终端顶栏高频按钮（次要收入 `ActionMenu`）；废除畸变坐标的 CSS `zoom`（改真实 `fontSize` + `fit()`），修复调 SSH 字体误发全局 `APPEARANCE_CHANGED`；左侧主机栏接入 `AdjustableSeparator` 可调宽；**SFTP 书签明确落盘为设备本地每 Vault 每主机范围（`.huhu/local/ssh-bookmarks.json`，换主机严格隔离、不随 Git 同步外发远程路径，M08）**；文件点击预览改独立抽屉/编辑器不再塞在长表最底；流量格式化为 KB/MB/GB；命令框支持忽略大小写与方向键/Enter。
- SFTP `FileTable` 接入虚拟化 + 单一共享上下文菜单 + `useMemo` 排序，专门验证 **5,000 行下键盘定位、滚出后菜单目标、批选、右键、换主机隔离、续传中断恢复与弹出窗返回**（M08）；非可见 SSH 标签暂停 500ms 目录跟随与 1s 流量轮询；审计日志改异步尾部读取；SFTP 递归搜索改为受控并发队列；移除 `ConnectionWorkspace` 绕过 React 的 `appendChild` DOM 搬移；删除 `FloatingMenu.tsx` 并补 `workbench.css` `@layer` 声明；拆解 `manager.ts`(1,848 LF)、`SshModule.tsx`(1,359 LF)、`capabilities.ts`(1,317 LF)、`engine/index.ts`(1,254 LF)、`FilesPanel.tsx`(1,037 LF) 与 `workbench.css`(1,112 LF)。

### 7. 账本（`plugins/ledger`）
- 收拢双层顶栏，规范金额排版（`tabular-nums` + 小数协调），合并多个空模块卡片为轻指引条；统一 `<progress>` 与 `<Field>`；修复报表 Y 轴浮点精度与跨币种单位；财务健康评分支持自定义分类映射。
- 存储真源严格按 **Q8（A/B/C 三选一互斥，推荐 A 保持当前 JSON 唯一真源 + 可随时删除重建的派生索引，见 K04）** 推进；单删经跨页持有者完整兑现 5 秒撤销承诺（B9）；导入向导表格虚拟化 + `Set` O(1) 选中；ECharts `option` 与 `onEvents` memo 化；清除渲染期 `setState`、重复预算查询、错误 feedback 域与全 `ledger.*` 宽泛失效；拆解 `Records.tsx`(837 LF)、`Budgets.tsx`(645 LF) 与 `ledger.css`(637 LF)。

### 8. 邮件（`plugins/mail`）
- 除清零 B1/B2 外，调优阅读页 280px 折叠门槛，白名单保留安全表格属性（`colspan`/`rowspan`/`dir`），不把全部 `<blockquote>` 强塞折叠；与全局 `Mod+K` 协调冲突（邮件内搜提供 `/` 与 `Ctrl+Shift+F` 等价快捷键，M06）；修复错域 `useWorkbenchFeedback("reminders")`。
- 阅读/搜索态的 1.5s 轮询（`MailModule.tsx:324-336`）改由引擎事件驱动 + 断流兜底，30s 局部时钟下沉至仅依赖相对时间的子组件（告别每 30s 重渲 1,804 LF 根组件）；修复 `MailComposer` 每键重注册离开守卫；按 [performance-engineering.md](./performance-engineering.md) 存储表重构消息缓存（明确区分可重抓远端正文与不可丢草稿/发件事实/同步进度）；归位 6 个游离根文件并拆解 `MailModule.tsx`(1,804 LF)、`message-cache.ts`(1,345 LF)、`MailComposer.tsx`(820 LF) 与 `mail.css`(995 LF)。

### 9. 保险箱（`plugins/safe`）
- 完成 B3/B4 后，统一 `safe-*` 类名清理历史混杂类；在 `plugins/safe/src/ui/index.tsx` 补注册 `safe.lock` 全局 UI 命令（注：引擎与清单中已存在 `safe.lock`，仅缺 UI 全局命令注册，F31）；保持模块运行凭据（Mail/Git/Agent/MCP）与个人保险箱严格独立（`workbench.md:94`），Linux Secret Service 不可用时清晰说明。
- 新增不含密码明文的 `safe.entries.summaryList` 批量摘要能力（须完整保留按账号、标签、备注检索能力，M02）；`SafeModule.tsx:89-94` 仅保留解锁态断流兜底并限定仅失效 `safe.status`；锁定/切换实例时按实例与代次立即清敏并丢弃晚到响应；拆解 `PersonalWorkspace.tsx`(951 LF)。

### 10. MCP 管理（`plugins/mcp`）
- *(资料勘误 N03：`mcp-gateway.md:20` 称 `plugins/mcp` 无跟踪文件已过时，实际 `git ls-files -- plugins/mcp` 共 28 个受控文件，包含完整来源管理引擎与 UI，内核保留网关路由与内置目录职责。)*
- 拆解过长垂直单页为清晰子页签（服务与策略 / 工具目录 / 外部来源），点击来源可直达详情不藏在折叠下方；统一中文化导航文案；支持预注册 OAuth Client 与远端浏览器回调；150+ 工具目录接入虚拟化；接入 `useEngineEvents` 同步来源状态；通过插件授权面板扩展点解耦对 `@huhu/workbench` `SshHostGrants` 的硬编码；修正硬编码版本号 `"0.0.1"`。

### 11. 版本与同步（`plugins/versioning`）
- 换用 `@huhu/ui` `PageHead`/`PageLayout`，清理 `.version-v9` 与误用 `.hu-overdue`；Git 工作区补“放弃未暂存更改”与多行提交说明；冲突合并页升级为行号 + 词级差异 + 批处理视图。
- 文件历史范围扩展时**严守权限与数据安全边界（M08）**：`vault.indexEntries` 可见性不自动授予恢复权限，必须保持 `VersioningModule.tsx:195-278` 与 `engine/index.ts:42-66` 的受控恢复范围校验（不覆盖运行态日志、保留目标版本校验、任务关系保护、二进制不可合并、冲突取消后重读原版本与遗忘墓碑拦截）；Git 同步严格按 B5/K02 显式预览与勾选；消除重复 `buildDiffRows`、优化 Shadow Git 分页（`--max-count=50`）与线性 Myers diff3；彻底解除对 `@huhu/ui/git-history` 的反向依赖，补齐 `huhu-plugin.json` 中漏声明的 `git.history` 与 `sync.preview.file`（F31）；拆解 `sync.ts`(1,025 LF) 与 `VersioningModule.tsx`(916 LF)。
