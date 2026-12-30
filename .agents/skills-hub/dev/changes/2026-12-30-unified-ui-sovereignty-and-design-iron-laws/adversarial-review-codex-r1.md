# 统一 UI 主权与设计铁律 · 首轮独立对抗性审查

**NO-GO，暂缓按当前 14 张票派发实施。** 共 10 项 Blocker、12 项 Major、3 项 Minor、2 项 Suggestion。收回内置插件前端、保留后端内聚、一次替换旧实现的方向可行。当前执行图里有无法按序交付的依赖，删除路径仍有活调用方，部分门禁会在违规时给出绿灯。

最先修正三件事。先让 03 的原语、01 的纯运行时和独立编辑器各有无环的边界，再给 05–10 可导入、可安装、可测试的真实入口，最后把 11 的删除清单与所有消费者、反例和 14 的基线逐项配对。**修订后复审**的依据是 B01–B10 各项反例有明确归属、先后顺序和可观察结果，Major 的安全、行为与测量缺口进入具体票据。此裁决针对设计可执行性，不代表已观察到未实施代码的运行故障。

| 审查轴 | 结论与定位 |
| --- | --- |
| 规格 | 不通过。架构和迁移前置见 B01–B07，删除边界见 B09。敏感字段、参考适配、跨端、交互、性能和在途方案见 M01、M06–M09、M12。建议见 S01 |
| 规范 | 不通过。构建与规则切换见 B08、B10。数字、测试、规则可执行性、验收与文档见 M02–M05、M10–M11。勘误见 N01–N03，建议见 S02 |

已核实无需推翻的部分包括 11 个内置插件、615 个生产 TS/TSX、63 个 CSS、59 个迁移超限文件、30 处直接构造观察器、现有主题公开子路径及 Orca 当前文件摘要。逐项核算见 M02、M03 与附录。以下风险均有现有调用点或可构造的反例。

## 核验范围与读法

- Windows，仓库 `D:\Document\code\huhu`，分支 `integrate/workbench-completion-20261226`，HEAD `baee356006626117fbca933002e81aacd39973e3`。以工作区的 Change 原稿为审查对象，原有未跟踪 Change、派发目录和 `.claude` 等既有差异不计入本次修改。T3 为本地 `temp/sources/t3code`，固定在 [a0f0224f053bc1bab4e0479a58e897f01dbd134f](https://github.com/pingdotgg/t3code/tree/a0f0224f053bc1bab4e0479a58e897f01dbd134f)。
- 逐份读了 22 份原稿。下文 `R` = [README.md](README.md)，`F` = [brief.md](brief.md)，`S` = [spec.md](spec.md)，`D` = [decisions.md](decisions.md)，`A` = [architecture.md](architecture.md)，`I` = [design-and-product-iron-laws.md](design-and-product-iron-laws.md)，`L` = [lint-and-governance-blueprint.md](lint-and-governance-blueprint.md)，`P` = [plan.md](plan.md)。`08:13` 等指附录票据表中对应文件的原始行号，`S:114` 指 spec 第 114 行。
- 源码路径相对仓库根。`U/`、`W/`、`WA/`、`E/` 分别展开为 `packages/{ui,workbench,workbench-app,editor}/src/` 中的对应目录。`<插件名>/` 在源码短路径中指 `plugins/<插件名>/src/ui/`，`T/` 指上面的 T3 克隆，`H/` 指 `.agents/skills-hub/dev/`。花括号表示逐文件展开。每条标出规格轴或规范轴，涉及两者时按首要失败原因定级。
- 按派发限制仅做只读核查。用 Git 清单、文件字节 LF、TypeScript 语法树、导入解析、JSON/配置和源码交叉核对，复算 Orca 文件摘要。已核对本机依赖声明及 Schema。没有安装、运行构建、Lint 套件、类型检查、Vitest、Playwright、截图或性能测量。文中反例和命令是修订后的验收要求，均未冒充本轮执行结果。

## Blocker

### B01 · 规格轴 · 03 依赖 04 才能完成，04 又禁止回写 03

**证据与后果**　A:143–155,196–201,210–212 把 `PaneContext`、窗口、Portal 与测量放在 layout，同时禁止 primitives 导入 layout，要求原语读 pane 和 chrome。03:5–11,25,37 先交付含 `usePortalContainer` 的 Tooltip 并清零裸观察器。04:5–10,23–30 依赖 03，只能写 layout。既不能在 03 导入未来文件，也不能在 04 修正原语。01:25 和 A:75,143–149 还会让路由预设与宽度状态出现两个所有者。

**修订**　03 先交付不依赖任何布局组件的窗口、Portal、pane 读取接口和测量实现，例如放在 primitives 内部的独立目录并仅开放必要接口。04 负责提供值、解释档位、组合抽屉和分栏。同步改 L:75–80 唯一许可文件、依赖矩阵和正反夹具。逻辑路由、选择及检视器开闭归 runtime，容器宽度到呈现方式的映射只在 layout。验证 03 可单独解析所有导入，故意让原语引用 layout 必须失败。跨档复用同一内容节点，断言草稿、选区、滚动和焦点连续，避免条件树或换 portal 容器导致重挂。

### B02 · 规格轴 · 无 DOM 运行时缺传输端口与 React 绑定的归宿

**证据与后果**　A:70–81,90,97,197–201，01:7–14,20–26,31–33 只具体说明存储和历史注入。`W/engine-client/client.ts:117–141,290,336–344,393` 的签名及默认值含 fetch、Response、File、AbortSignal、WebSocket，`transfers.ts:3–6` 直接创建下载链接。该目录 `query.ts:4`、`query-refresh.ts:1` 引 React Query，`react.tsx:100–127,147–155,268,319–331,389–395` 持有代次、事件、重连与 QueryClientProvider。`W/state/ui-store.ts:1–6,52–61,104,134,154` 依赖 UI 的 TabLayout，且把 HTMLElement 和当前焦点写进导航接口。`W/state/automation-navigation.ts:17–39,77–98` 用 window 改地址并派事件，`W/state/browser-drafts.ts:10–18,98–109,191–217` 涉及两种 Storage 和按版本清理，`W/command-palette/palette-recents.ts:28,39` 存本地历史。`W/state/web-location.ts:10–15` 含反馈与 Hook，`W/contributions.ts:13,57–59,131,302` 有 React 视图。删 DOM lib 既无法把这些文件直接搬过去，也防不住环境声明或传递依赖重新引入全局类型。把 Hook 全塞进 shell 又会逼 features 反向导入。

**修订**　01 明确流、请求/响应、取消、上传体、时钟与下载意图的可注入契约，复用纯协议和 `zustand/vanilla`，需要共享缓存类型时直接依赖同版本 `@tanstack/query-core`。回焦以可撤销的标识关联到当前窗口的元素，草稿按库和会话处理。UI 下明确一个 shell、features 都能读的 React 绑定目录，禁其反向依赖两者，由 app 注入宿主实现，集中 React Query、下载 DOM、页面可见性、消息反馈和 session 挂卸。将 A:125 的 `@tanstack/*` 原语独占细化为 table / virtual 归原语、react-query 归绑定、query-core 归纯缓存。01 交付纯函数及假端口，05 交付绑定后才放行各域。校验所有子路径在纯 Node 可装载、无根导出、类型来源与可达依赖均受控。用订阅早于首次读取、断线重连、换库取消、旧响应失效、未知写入按原键查证作为验收。`01:14` 指向的 `U/vault-time.ts` 不存在，权威入口见 `packages/contracts/package.json:13`、`packages/contracts/src/vault-time.ts:67`、`W/engine-client/query.ts:1`，保留一个时区实现。

### B03 · 规格轴 · 插件 UI 抽出后丢失 85 条引擎类型边和一批未公开的共享边

**证据与后果**　A:22,40–41,201、L:107–115 只许安全子路径，06–10 各第 8 行及 11:11–15 没有契约提取写权。对插件 UI 的 import、export-from、import type 表达式与字面动态导入做相对路径归一，按文件数/语句数计，指向 engine 的边为 HomeCLI 14/15、Mail 18/25、Safe 3/3、SSH 15/22、Tasks 7/9、Tools 4/4、Versioning 6/7，合计 **67 文件、85 条，均为类型边**。例如 `homecli/AgentEnvironmentSettings.tsx:6`、`mail/MailAccountDialog.tsx:6–8`、`safe/SafeTags.tsx:5–6`、`ssh/DeviceProxyCommand.tsx:4`、`tasks/TaskDispatchPanel.tsx:20`、`tools/index.tsx:5`、`versioning/sync/GitAuthPanel.tsx:4`。类型擦除不解决新包的解析或边界问题。

- 指向各自 `src/shared/` 目录的相对依赖 254 文件/424 条，另有 `tools/{index.tsx:6,requests.ts:3,results.tsx:6,use-tool-credential.ts:5}` 指向单文件 `plugins/tools/src/shared.ts:1–5`，共 **258 文件/428 条**。`automations/contributions.tsx:9`、`homecli/contributions.tsx:10`、`notes/contributions.tsx:11`、`ssh/contributions.tsx:9`、`tasks/contributions.tsx:10`、`versioning/contributions.tsx:10` 另有六个 JSON 相对导入须改用 manifest 子路径。插件 UI 直接引用 workbench 363 文件/391 条。核对 11 份 `plugins/*/package.json:6–16`，只有 automations、homecli、notes、ssh、tasks、versioning 提供 `./shared`。Ledger、Mail、MCP、Safe、Tools 缺公共 shared 入口，见 `ledger/AccountEditor.tsx:5`、`mcp/McpSourcesPanel.tsx:22`、`mail/mail-types.ts:2–5`。有入口也不等于已导出所需符号。
- `plugins/tasks/src/shared/index.ts:3` → `references.ts:1–2` 仍转导出 `@huhu/workbench/resources`。即使插件 UI 全删，shared 仍指向将被删除的包。`tasks/{TaskExecutionFields.tsx:1,TaskExecutionTargetField.tsx:2,execution-targets.ts:2}` 直接读 HomeCLI 的 shared。`notes/{documents/WikiDraft.ts:4,archives/ArchiveBodyEditor.tsx:1,viewers/ImageDetails.tsx:3}` 还使用 vault 子路径，禁精确根名拦不住。

**修订**　01 前置逐符号台账，DTO 与校验放 contracts 或对应插件纯 shared，engine 一同改为消费该定义。给各域授权改必要的 shared、类型消费者和测试，Lead 同步显式 exports。将 `W/resources/candidates.ts:1–15` 的客户端逻辑归 runtime，删除 Tasks 旧转导并更新 `plugins/tasks/test/ui-shared.test.ts:4`。跨域调度策略经契约投影，拆出 Notes 所用纯解析能力。对根、子路径、相对路径、类型导入和传递闭包做负测，不开放 engine 类型后门。保留 `plugins/tasks/package.json:10` 的纯 `./home-widget` 或同批切换 `apps/engine/src/builtin-engine-registry.ts:49`，它仍服务后端。

### B04 · 规格轴 · 保留编辑器会形成包环，且删除 Notes 后构建仍读旧文件

**证据与后果**　A:17,24,44,201、D:27–29、S:35–36、06:8,27 要 UI 消费 editor。`packages/editor/package.json:71` 已依赖 UI，`E/host/editor-language-notice.tsx:1`、`E/rich/{InlineFind.tsx:1,RichMarkdownEditor.tsx:36,at-reference.ts:5,codemirror-view.ts:1}` 用旧根、controls、view-styles。`notes/viewers/FileViewer.tsx:3` 与 `tasks/compact.tsx:1` 搬入 UI 后形成包级双向依赖。懒加载只影响取用时机。11:8–15 没有 editor 写权。`packages/editor/build/editor-catalog-keyspace.mjs:30–35,174,194` 保留旧 useKnowledgeLocale 路径，由 `scripts/workbench-vite-options.ts:9,22,45–49` 接入。`packages/editor/build/check-host-endpoints.mjs:29–38` 会直接读取将删除的 NoteEditorSurface，`packages/editor/test/comments-panel-ownership.test.ts:10,56` 同样需改。

**修订**　将 Huhu 查找条、提示、属性及面板宿主移入 UI，以 editor 定义的回调或插槽注入。先消除 editor → UI 所有值、类型和样式边，再给 UI 开放 editor 的必要渲染子路径。同步编辑器语言字典所有者、摘要、端点检查、样式边和测试。`packages/editor/package.json:9–38` 真实导出含 `./rich`、`./reading`、`./comments-panel` 和 `./link-preview-main`，无图上的 `./plain`、`./source`、`./server` 或名为 hocuspocus-server 的子路径。按 `apps/desktop/src/main/index.ts:1` 拆清主进程白名单。包图无环、主产物无 React、切换语言和批注实际可用均列入验收。

### B05 · 规格轴 · 三类页面入口没有覆盖会话桥、跨域视图与 Mail 的值导出

**证据与后果**　05:28–31 描述 index、widgets、settings，A:200 甚至只准动态 index，07:9 还在注入或提取原语之间留了二选一。`WA/builtin-ui-registry.ts:4–14,272–310,342–369,376–437` 有 11 个 ui-meta、按需页面、卡片、卡片设置与设置页。下表是只验“打开模块”会漏掉的现有契约，删除任何一个都可能在未进入模块时失效。

| 原始入口和证据 | 应写入 05、对应域票及 11 的行为验收 |
| --- | --- |
| `WA/workbench.tsx:5–10,109–118,179–185,407–409` 中 Notes、Ledger、Tasks 的 `ui-runtime` | 首次进入其他模块也能挂载 DocumentSessionConnection、LedgerDeletionConnection，通知 Ledger 连接变化，绑定当前库的快速草稿并在退出时解绑。断线、换库和卸载后旧事件不得越界 |
| `WA/WorkbenchSessionBindings.tsx:3,34,102–126`、`WA/builtin-ui-registry.ts:354–364` | 仅桌面且已就绪、可写、Tasks 活跃时按代次挂载 TaskQuickDraftConnection，离场被拒时禁止提前设置快速录入状态。验证未激活、延迟加载中停用、重启、恢复写权限 |
| `WA/workbench.tsx:7,225` 的 Mail `ui-runtime` | requestMailNotification 保留原 id、vault、endpoint、open 和有效性判断，晚到结果不得跳错库 |
| `WA/workbench.tsx:73–80,435–441`，`W/task-automation-views.ts:1–27`，`automations/RunsPanel.tsx:57,256` | `ui-schedule` 的 PlanScheduleControls、`ui-dispatch` 的 TaskRunDetails 维持按需注入。Tasks 与 Automations 的 taskRunLabel、describePlanTrigger 可归纯域。验证运行详情、可写开关、计划变更、离场守卫和停用重启 |
| `automations/PlanScheduleControls.tsx:2` 读 workbench 的自动化字段，05:24 又把 AutomationPlanFields 列为系统视图 | 将领域表单归 Automations，在双方可消费的 UI 契约里注入所需组件，禁止 features 读 shell 或把领域含义塞入通用原语 |

**修订**　先由 05 固定纯贡献、会话装配、按需视图三个接口、加载失败策略及释放顺序。07 和其余域实现，11 在唯一装配点绑定，矩阵逐个准入实际子入口。必需的会话接入不能延至页面首访，亦不能为挂连接静态拉入整页。

**独立的删除陷阱**　09:9 称 `./desktop-attachments` 是纯类型。`plugins/mail/package.json:9`、`plugins/mail/src/shared/desktop-attachments.ts:46–48` 实际导出 selectedFileFingerprint，`apps/desktop/src/main/mail-attachment-picker.ts:11–14,88` 写入文件指纹，`apps/engine/src/mail-desktop-attachment.ts:6–15` 查验文件。另有 `apps/desktop/src/{main/engine-supervisor.ts:11,preload/index.ts:2,renderer/env.d.ts:34}` 与 `apps/engine/src/{boot.ts:34,main.ts:4}`。将该入口明确列作仍使用的共享运行时代码，保留值和类型，禁止迁入 React 包。验收选取后文件被替换时拒绝，正常附件可提交。

### B06 · 规格轴 · SSH 独立窗边界与 Web 投影会同时失守

**证据与后果**　A:248–252、08:9,27,33、11:28 指定 `/**`，`scripts/renderer-projection.mjs:36–48,128–136` 的判定是小写后集合精确 `has`，并递归动态边。把 glob 原样放进集合，Web 经二级动态导入触达 `features/ssh/desktop-windows/SshToolWindow.tsx` 仍能过。只测共享入口无静态边也漏报。

- `WA/workbench.tsx:82–83,128–150` 共享路径读取文件窗 hash 并动态加载 `@huhu/plugin-ssh/ui-file-window`，终端/工具另有 desktopViews 和 browser 条件。`ssh/SshModule.tsx:469–471` 的开窗动作另受桥能力约束，不能由 hash 推断 Web 有可点击的原生开窗。`WA/desktop-workbench.tsx:10–27,30–43` 的 `ui-runtime` 与 `ui-desktop-windows` 还有启动恢复、每客户端一次、停用代次和工作区窗。
- `ssh/ConnectionWorkspace.tsx:40,47`、`ssh/WorkspaceRunView.tsx:26,31` 与独立窗共用 AttachedFiles、MovableSshTerminal。见 `ssh/FileWorkspace.tsx:173–179`、`ssh/SshTerminalWindow.tsx:9–37,97–118`、`ssh/file-entry.ts:3`。按原文件整体搬迁会把共享工作区也绑到桌面。

**修订**　先拆共享视图和独立窗入口，仅桌面装配注入独立窗模块。为既有文件 hash 明定权限和双端结果，在 Web 保留适用的共享文件体验，缺少原生能力时明确回到安全的共享路径。保留错误库、失效 session 的拒绝态。沿用 `scripts/renderer-projection.mjs:49–69` 的路径归一，分别匹配精确文件和以斜杠结束的目录前缀。测试大小写、相邻同名前缀、静态/动态、转导以及仅 Web 的入口。将匹配逻辑的反例写进 `scripts/renderer-projection.test.mjs`。

**必须保留的时序**　`U/components/TerminalView.tsx:353–358,419–423,452,500–510,547–578,629–637` 先观察，隐藏时允许连接，交接只认领一次，收到新 control 后才可输入和报告就绪。验证等待中零输入、掉线不重领、失败回原窗、隐藏不把尺寸压到 2×1、返回仍仅一写者。补到 `tests/e2e/ssh/{window-transfer.spec.ts:8,49–67,78,terminal-ownership.spec.ts:84}`，同时核对弹层、测量与焦点归属子窗。

### B07 · 规格轴 · 包与写权在消费者之后交付，票据无法独立解析

**证据与后果**　P:45–64,71–86，01:7,21 创建 runtime 包，03:6、04:7 及 05–10 当即消费新子路径。但 `packages/ui/package.json:6–30` 仍只有旧入口，01:21 还让 06–10 分别补 domains 导出，P:86 却把两个 manifest 与注册表交给 11，11:6,12,24–26 又等所有业务票完成。`pnpm-lock.yaml` 未入写集。仅更新锁文件不能建立本机新链接。05:29 会先解析尚未产生的 11 个模块。06–10 第 8 行允许写 domains 源码却漏掉 runtime 领域测试、共享原语变体与主题生成。10:22,31 要改主题并再生 CSS，03:9 和 10:8 都未覆盖 `U/styles/themes.generated.css`。

**修订**　将 P:86 的可选方案定死。Lead 在 01、03 的交付边界分别串行写新包、exports、直接依赖、锁文件和必要 workspace 链接，逐个解析真实入口后才启动消费票。05 先交接口和注入式测试，11 才接齐真实注册表。共享变体与色板在业务票启动前排队交给 03 的唯一所有者，10 给出 Pierre 需求，生成器、产物、主题测试同批验。详见附录一。旧调用方与新文件只在未交付工作区共存，禁止增加转发壳或临时双入口，最终一次提交切换并删除。

| 必须明确的消费方 | 直接证据、要保留的依赖和边界 |
| --- | --- |
| UI 绑定、看板和 runtime | `packages/workbench/package.json:36–42`、`W/home/DashboardGrid.tsx:19,25`、`W/home/dashboard-grid-edit.css:3`。`packages/workbench-app/package.json:35–39` 含 react-dom 与类型，`packages/ui/package.json:87–111` 未列 react-dom。UI 接 react-dom、React Query、react-grid-layout 2.3.0 及样式，纯状态接 zustand/vanilla。根与包的 React 类型、测试库及 jsdom 一起点验。`scripts/renderer-projection.mjs:119–123` 要求单一 Query 运行时 |
| 07 图与时间 | `tasks/TaskGraphView.tsx:32`、`tasks/task-graph-projection.ts:3`、`tasks/graph-layout.ts:4–7,20–46,59,99`。画布、库类型、elkjs API 和 worker URL 留在 xyflow 表面，runtime 只收纯节点/边和结果。`tasks/TaskReminderPlans.tsx:1–2` 的 date-fns、@date-fns/tz 按真实使用分配，后端仍用的依赖不能整包删 |
| 09 账本与邮件 | `ledger/LedgerCanvas.tsx:1–7` 的 echarts 子路径和 echarts-for-react，`mail/MailComposer.tsx:13–14`、`mail/MailComposerFields.tsx:5` 的 Tiptap React、StarterKit 以及 `mail/mail-html.tsx:3` 的 parse5。登记邮件编辑器适配处，不能仅列 Notes 和 Tasks |
| 06 文档、08 传输、10 差异 | `notes/viewers/{PdfView.tsx:6–11,PdfFind.tsx:3}` 的 pdfjs-dist、worker、viewer 资源与 `notes/documents/session-model.ts:3` 的 node-diff3。`ssh/{ClientFileUpload.tsx:1–2,client-file-download.ts:1–2}` 的 @noble/hashes。`homecli/AgentIcon.tsx:4–7` 的 SVG 与同目录署名资源，08:8,14 须给出唯一落点。UI 现有 xterm、Pierre 及相关子路径按引擎归属，禁止横向泄漏 |

### B08 · 规范轴 · 新层名让 OK 碰撞漏报，旧预加载器会因找不到锚点而退出

**证据与后果**　A:224–227,244–247、S:117、11:15,20,33,40、14:25 均依赖 `check:ok-css`。`scripts/check-ok-class-collisions.mjs:207–240,343–345` 的 UI 层正则只认 components、shell、modules。若 OK 和新 `@layer primitives` 各有同名类，后者未进 hostUiClasses，A 不计，已进 hostClasses 又让 B 排除。C 的隔离检查无法补回这项类交集。11 的脚本写集漏了这一对检查与测试。

`scripts/workbench-access-preloads.ts:3–19,28,51–53` 要求 9 个 `?url` 原文件各对应一个 CSS 资产，还要求恰好一个旧 meta。11:20 删除 meta，Vite 自然分块也没有该一一关系。`scripts/workbench-vite-options.ts:34,52` 仍挂插件。`scripts/renderer-first-paint.ts:13–22` 拼入旧 appearance-rules，`scripts/workbench-theme-css.mjs:135–150` 仍按两个 style-parts 文件分色板。A:119–124 列表与 03:9 未写 A:245 首屏必需的 `styles/core.css`。

**修订**　将 primitives、layout、shell、features 及其子层和带 layer 的导入纳入 OK 取类。`scripts/check-ok-class-collisions.test.mjs` 分别注入与 OK 同名的合成类，要求每层都触发 A，保留 B、C 反例。移除旧预加载插件和锚点依赖，若保留预加载则按真实入口图产生并检验 URL、请求模式与首次显示。03 负责 core 源和首屏纯函数，11 负责导出、首绘脚本、主题变换、两份 HTML 与新产物测试。构建验证冷启动、无缓存、不同进入顺序、字体和扩展色首次着色，层序声明只解决层间优先级。

**保留加载失败恢复**　`U/view-styles.ts:24–38,47–51,73–101` 记录失败的实际样式链接并尝试恢复，`U/review-loader.ts:1–9` 先触发多视图共用的样式。单纯再调 import 可能遇到已记录的 URL，界面在样式失败后直接挂载。把等待、失败、取消、重试写进新按需入口，不保留旧槽位实现。移植 `tests/e2e/workflows/{a14-deferred-skin.spec.ts:16,203,notes-archive-css-retry.spec.ts:8,notes-knowledge-css-retry.spec.ts:95,home-route-style-first-use.spec.ts:71,notes-math-style-first-use.spec.ts:79,193,271,system-page-style-first-use.spec.ts:5}` 的场景。断掉一次共享 CSS 请求，要求原页与跨页可恢复、首次挂载前已生效、取消后迟到资源不抢焦点。

### B09 · 规格轴 · 11 的删旧清单遗漏可直接导致导入失败的脚本、回放和测试

**证据与后果**　D:29,125–126,133–134、06:8–10、11:8–15,29–34,38–41 和 S:111,125 之间缺以下同批变更。删除目标文件后，测试发现阶段就可能失败。

| 活消费者及证据 | 11 必须协调的具体改动 |
| --- | --- |
| 根 `package.json:8–11` 逐个点名 Node 测试。`scripts/ok-css-build.test.mjs:14,82–84`、`scripts/ui-author-fixtures.test.mjs:20–30,54`、`scripts/ui-author-vendor.test.mjs:8–13` 调旧 author 脚本。`scripts/check-css-layers.test.mjs:9,225–228` 调两个将删脚本。`scripts/check-ui-colors.mjs:4,14` 还读旧 policy | 移植正反断言和加载器，替换根显式清单，加入 governance、parity 测试和新插件夹具。迁出仍需的 generatedOkStyles 等事实后再删旧 policy。不能只把失败测试从命令中除名 |
| `scripts/check-plugin-manifests.mjs:6,474–505,519–536,548–550,625–627,666–675` 既导入 hasCssClassPrefix，又用 Vite 真加载 engine、UI、store 与 Electron 配置。`apps/engine/test/plugin-manifests.test.mjs:92,150–164,184–192` 有 CSS 前缀负测 | 同改导入、类型重载、构造、store 新子路径、快照字段、前缀测试。保留真注册表对比、能力、缺失/重复/循环负测，换入前端目录重现的反例。D:133 把 tsconfig 发现归给此脚本有误 |
| `docs/upstream/ok-parity/orca-replay.json:1–9` 的 target 相对目录，按清单重算本地 **13/13 SHA-256 相同**。实际根、适配与四个测试映射在 `scripts/ok-patches.mjs:168–208,309–315`，CI `.github/workflows/ci.yml:254` 检查目录。另见 `scripts/ui-author-policy.mjs:112–119`、`scripts/pdfjs-viewer-assets.ts:52–58`、`.oxfmtrc.json:20–21`、`oxlint.json:161–162` | 改根和测试映射、解析 pdfjs-dist 的包、格式化与校验边界，复核 `scripts/ok-closure.mjs:121`。13 件为 10 TS 与 LICENSE、PATCHES.md、UPSTREAM.md，保持字节，验目录、哈希、回放、worker、cmaps、字体、wasm。不要改 target 添加重复根。篡改一字节、邻接新增未登记业务文件均须失败，禁止整棵 vendor 获无条件豁免 |
| 11:14 删样式目录，却漏 `U/components/` 旧 TS、`U/index.ts`、`U/{review-loader,view-styles}.ts`、旧公开入口、`U/styles/index.css:1–83` 与 14 个 `*-entry.css`。见 `packages/ui/package.json:6–35`。`apps/desktop/test/{use-dashboard.test.ts:10–14,renderer-style-slot-order.test.ts:16–18,home-plugin-style-owners.test.ts:51–54,workbench-vite-options.test.ts:55,retired-renderer-css.test.ts:82}` 及 `apps/web/test/fixtures/a15-controls/main.tsx:2–5` 仍读旧实现 | 给 UI、各插件与两端测试明确迁移/删除写权。对每个旧文件列新所有者或删除原因，含字体、延迟入口、组件和夹具。用新拓扑、分块顺序与实际行为替换旧结构断言。最终扫描生产、声明、测试、脚本、CI 和包导出，不保留空壳、旧类配方或旧数据读取器 |

### B10 · 规范轴 · Lint 插件换名会使现有抑制失效，沙箱也装不下新插件

**证据与后果**　L:11–21,39–46,81–89，02:7–9,31–38、11:8–15、12:8,19–31。`oxlint.json:2–10,35–56` 加载旧单文件插件，`scripts/check-lint-rules.mjs:350–358` 只创建 scripts 目录并逐文件复制生产 jsPlugins。改成嵌套 index 和 rules 后会缺目录、子模块，02 的独立配置也可能根本没被复制。该脚本第 403–423 行按旧 ID 删规则。新旧抑制不是同一 ID。

现有插件 engine 可定位 **14 条** `huhu-scheduling/*` 指令，见 `plugins/<id>/src/engine/` 下 `automations/{plan-scheduler.ts:110,reminder-deliveries.ts:532}`、`homecli/{index.ts:726,waiting.ts:80,165,execution-receipts.ts:178}`、`mail/message-cache.ts:217`、`mcp/routing.ts:62`、`notes/knowledge/lexical.ts:174`、`ssh/manager.ts:823`、`tasks/dispatch-runtime.ts:111`、`versioning/{index.ts:112,pending-history.ts:175,228}`。12 写集不含这些文件。`packages/ui/test/author-button.type-tests.tsx:6–24,52–61` 所在文件还有 24 处 @ts-expect-error，现行格式带中文解释但无新分隔符。

**修订**　02 用选定配置递归复制实际插件闭包，确保依赖可解析。独立跑新树时显式限定输入根，生产配置切换时在同一改动内改完所有真实 ID 和类型负测格式，移除无效抑制。各规则分别撤销再复测，确认只消失指定诊断。启用 `reportUnusedDisableDirectives` 时让规则照常报告目标节点，交给 Oxlint 消费禁用指令，避免插件先跳过再被判无用。`.stylelintrc.json:29` 的禁用说明不能证明零无效禁用，另加无效禁用检测和对照样例。旧目录仅在未交付阶段供既有调用使用，不能以忽略整个插件树来使阶段门禁通过。

## Major

### M01 · 规格轴 · Safe 的按需明文可能滞留在共享提示层

09:21,27,32 将密钥字段与普通截断文本一起接入 SharedTooltip。`safe/PersonalSecretFields.tsx:50–59,71–93,115–173,192–211` 按 mask 和 SecretGate 限制显示，失活时取消请求、清明文，桌面复制请求 30 秒后清除，Web 另有剪贴板校验凭据。`T/apps/web/src/components/ui/shared-tooltip.tsx:128–154,363–368,479–482` 的浮层由上层持有，存在延迟关闭与卸载释放。把密钥字符串传入共用浮层会产生另一份生命周期，原行遮蔽不证明浮层已经清空。这是设计风险，未认定现有产品已泄漏。

**修订**　字段名和操作说明可提示，秘密原值、主密码、恢复值不进 Tooltip、title、可访问描述、日志或截图。只在已授权可见节点内做排版，换项、开覆盖层、返回、锁库、复制失败和请求晚到均测主树与 portal 无残值。Web 校验副本当前仍匹配才清理，禁止删除用户随后复制的内容。测试只用合成值。

### M02 · 规范轴 · 审计把文本命中当违规，超限文件票间分配不平

F:17,23–39,45–55、03:15、08:4,11–13,24–25、P:18,73,76–80,96–102、12:20–25 与 S:114–121 的分母不一致。附录给出逐目录 LF 和逐文件清单。插件合计 **206 TS + 409 TSX = 615，121,316 LF，63 CSS、11,588 LF**。原 121,931 和 11,651 正好各多一个文件数，不能混用分行数组长度与 LF。票 08 实际为 **9 HomeCLI + 11 SSH + 1 TerminalView = 21**，SSH 有 10 TSX 加 ssh.css，不能在 18、19 或 19+1 中选一个。03 拆五件，06 八件，07 八件含图画布，05 五件，09 十件含 Safe 的 EntryEditor，10 两件，合计 59。`E/rich/RichMarkdownEditor.tsx` 774 LF 属保留编辑器，单列，若迁到新路径另拆。

按 `git ls-files -co --exclude-standard` 取 `{apps,packages,plugins}/<包>/src/**/*.ts(x)`，排除 vendor、名称含 generated、.test.、.spec.。TypeScript createSourceFile 逐节点数属性和调用，纯文本另列，未将别名推断为已识别语义。

| 原主张 | 复算和可定位反例 | 应验收的量 |
| --- | --- | --- |
| 860 个原生 title / 351 文件 | **789 / 321** 个 JSX title。普通固有元素 **124 / 80**，其中插件 96、UI 20、workbench 8。另 1 个 `notes/viewers/HtmlPreview.tsx:183–187` 的 iframe 必须有标题。组件参数 **664**，其中 Dialog 213、EmptyState 102、SettingsRow 87、Button 46 | `U/components/ui.tsx:221,325,371` 可见有透传也有真实标题。审查最终 DOM 和 `U/components/FileTree.tsx:185–196` 在 Shadow DOM 内命令式写入的 row.title。保留名称、标题及 iframe，无普通原生提示 |
| 72 处内联 / 44 文件 | `style={{` 文本 **69 / 42**。直接对象节点 56 / 31，含至少一个直接字面值 37 / 18，其中 editor 6。`mail/MailModuleMailbox.tsx:394` 有类型断言，`notes/viewers/FileViewer.tsx:91,105` 有静态外观 | 区分静态、受控几何、断言包裹、DOM 写入和不透明值，按实际规则报告 |
| 30 个观察器，43 处布局泄漏 | **30 / 27** 个 new 节点成立，插件 15、UI 11、workbench 4。三个宽度关键词 **43 / 22** 是文本，插件只占 16，UI 18，workbench 9。`U/theme.ts:49–50`、`U/components/{TerminalView.tsx:621–629,TimeArc.tsx:272}` 属颜色、动效、DPR 或强制颜色。`versioning/useFileHistory.tsx:3,31` 是导入和调用 | 唯一观察入口之外零裸建，分别核验业务断点与设备偏好。直接 createPortal 调用 1 处，`notes/KnowledgeControls.tsx:132–160` 须继续隔开两个表单 |
| 804 个未说明的 effect，104 处 dir | 直接三种调用 **803 / 333**，含规则当前未覆盖的 editor 42，调用数不能证明无理由。`dir=` 文本 9、JSX 属性 **5 / 4**，另 4 处来自插件后端 | 按实际文件范围核对触发、消除、合理保留及测试。按路径、用户文本和混排样本验方向 |
| 172 条重复，29 条归属、10 组前缀，9 个暗色 | `scripts/css-duplicates-baseline.json:3` 为 `duplicates: {}`，**登记 0**。归属与分组数成立，见 `scripts/css-ownership-exceptions.json:3–32`、`scripts/css-class-exceptions.json:3–18`。9 个暗色分支成立，见 `U/styles/components/review.css:189–206` 与 `W/shell/window-title-bar.css:153`。L:136 还会匹配 **6 处** Apple 主题条件 | 登记数与新算法实测分开。`U/styles/components/{button-base.css:151,panel-card.css:14,titlebar-search.css:45,50}`、`W/shell/{module-rail.css:51,window-title-bar.css:19}` 同批迁移主题变量并保留焦点和平台差异 |

**修订**　以附录替换所有重复手抄总数。`scripts/check-source-size.mjs:21–37,129–146` 只在跟踪清单和指定 src 路径按 LF 检，排除 vendor、ok-globals.css、themes.generated.css。新文件纳入 Git 清单后再验，不修改 a11Baseline。02:9 的 500 LF 与 L:20 的 400 行对规则文件取明确统一限值，脚本、夹具不靠此检查兜底。

### M03 · 规范轴 · 256 是混合文件数，迁移后可能丢引擎断言和类型负测

S:125、P:102、03:38、05:31、06:4,33。按 `plugins/*/test/**/*.test.*` 内容含 `src/ui/`、`@huhu/workbench` 或 `@huhu/ui` 可复现 143，按 F 顺序为 9、8、7、9、5、46、1、30、23、1、4。加 `/vendor/orca/` 得 **148**，Notes 51，见 `plugins/notes/test/orca-pdf-load-recovery.test.ts:4–6`。文本命中包括读源码的断言。`packages/workbench/test` 有 43，另一个是 `W/gateway/SshHostGrants.test.tsx:1`。workbench-app/test 有 18。`packages/ui/test` 51 件中 46 个 .test、1 个 author-button.type-tests.tsx 和 commit-graph-fixture、fake-animate、render-ui、review-line-spy 四个辅助文件。Vitest 绿灯无法证明类型负测生效。

`plugins/notes/test/domain-exposure.engine.test.ts:22–30` 同时启动 engine 并导入 DocumentSession。`plugins/automations/test/scan.test.ts:5–7` 混扫引擎和 UI i18n，`plugins/mail/test/pane-save.test.tsx:25–29` 跨 engine、UI、旧 keep-alive。`packages/ui/test/{access-style-topology.test.ts:8,feature-css-ownership.test.ts:84,style-sheet-architecture.test.ts:8,workbench-renderer-style-owners.test.ts:25}` 直接约束旧拓扑。整文件平移会导致 UI 测试依赖后端私有路径，原地留下又使插件无法删除 React 测试依赖。

**修订**　01、05–10 按断言登记旧文件、用例、新归属、环境和命令，11 对账后删旧。拆成引擎行为、Node 纯域、UI DOM、跨包集成和 tsc 负测，保留共用夹具和原测试数据。对 React 类型负测移除对应限制应触发未使用的 @ts-expect-error。`vitest.workspace.ts:3` 已有工作区模式，另核验项目实际发现。`scripts/check-type-project-coverage.mjs:39–58` 按有源码的组发现，`scripts/typecheck-supplemental.mjs:14–17` 只取根和插件特定项目。与 `scripts/check-workspace-type-roots.mjs:17–23,86–110`、各包 typecheck 同步，反例为移除任一领域测试的 tsconfig 覆盖须失败。只存在 10 份 tsconfig.ui.json，`plugins/tools/tsconfig.json:3–6` 是单配置。

### M04 · 规范轴 · 内置规则名能解析，单文件扫描无法接管所有旧门禁

L:3,11–37,103–115,124、S:113,116,118–119。核对本机 `node_modules/{oxlint,stylelint,postcss,typescript}/package.json`，依次为 1.93.0、16.26.1、8.5.32、**5.9.3**，最后一项见 `node_modules/typescript/package.json:5`。`node_modules/oxlint/configuration_schema.json:93–101,12865–12885,17190–17219` 支持列出的六个内置插件、options.denyWarnings 和 options.reportUnusedDisableDirectives。typeAware 需要额外支持，当前不应依赖类型推断。L 的 **24 个**内置规则名逐项在 Schema 存在，a11y 的每个键都要写全前缀。Schema 存在不等于已实际启用或在本仓没有误报。

| 配置族 | 必须保留、限定与验证 |
| --- | --- |
| `typescript/no-explicit-any`、`typescript/no-extraneous-class`、`oxc/no-accumulating-spread`、`unicorn/no-useless-spread`、`no-unneeded-ternary`、`no-new`、`no-warning-comments` | 保留 `oxlint.json:2–19` correctness 与原注释匹配参数。显式 plugins 覆盖默认值，比较启用集，给普通 TS、引擎、脚本、测试分别放正反样例。先评估全仓新增诊断，12 不能靠现有前端写集修后端 |
| `react/` 下 rules-of-hooks、exhaustive-deps、no-array-index-key、no-unstable-nested-components、static-components、purity、refs、immutability、set-state-in-effect、set-state-in-render | 限自有渲染代码。L:32–36 的 apps 全域含非渲染端，漏 editor 自有宿主。用稳定 id 重排、commit 更新 ref、外部订阅、布局测量、render 改状态分别验证。特别对照 `safe/PersonalSecretFields.tsx:79–93`，不可为消诊断推迟遮蔽。分清嵌套组件两条、effect 理由与同步 setState 三种诊断 |
| `jsx-a11y/` 下 alt-text、aria-props、aria-role、aria-unsupported-elements、iframe-has-title、heading-has-content、aria-activedescendant-has-tabindex | 保留 iframe title。组件映射按真实输出，IconButton 独立名称、动态错误通知、列表可聚焦与活动项存在另做 DOM/键盘验证。Tooltip 不能代替名称或验证错误 |

**修订**　03–10 使用按路径限定的同一规则实现。把带工作区解析、转导链、实际渲染可达性、上游哈希、私有视觉变量、绘图颜色和工具栏边界的检查保留为独立图检查，替换旧入口。证据见 `scripts/check-ui-authors.mjs:58–75,185–227,517–561,636–641`、`scripts/ui-author-policy.mjs:2–30,112–119,139–150`。L:107–115 的字面相对模式可被深一层目录、包内自引用、别名、export-from、动态 import、require、类型导入绕开。统一解析规范路径，按源层、目标层、导入方式、宿主四项判定，补 app、bindings、vendor、surfaces、shell 动态例外和环检测。测试 `features/a/x/y.ts` 指向 `../../b/private` 与包导出同指一处，两者都拒绝。不能静态界定的模块表达式在装配点限定为已登记枚举。

#### M04 的逐条验收表 · 22 个规则各需正反样例

行号来自 L:41–101，前缀统一 `huhu/`。以下每行规定一类必须抓到的反例和一类必须保留的合法行为，同时标出要从局部 AST 分出去的责任。S:44 要求 TypeScript 和 Lint 同时挡住任意原生标签，React 的 JSX 类型本来允许这些标签。应由 TS 拦原语非法 props，由 Lint 拦错误作者层使用的原生控件，分别验失败原因。

| 序号与规则 | 边界、失败样本与修订 |
| --- | --- |
| 1 use-herdr-core | `scripts/lint-homecli-terminal.mjs:1–2,30–54` 的 PTY 分配器、退役环境变量、terminal.run 私有 helper 均需拒绝。正常 Core 请求放行。`scripts/check-homecli-terminal-boundary.mjs:32–65` 的交付文件巡检仍需保留并覆盖迁移目录 |
| 2 no-private-periodic-timer | `scripts/lint-scheduling.mjs:10,97–110` 检查 interval 和回调自排队，单次超时放行。引擎有界重试保留真实原因，不能用函数名猜出所有循环 |
| 3 no-direct-notification-fallback | 同脚本 134–152 识别绕过递送检查点的通知，保留普通内部回调和有证据的统一端口。用同名 notify 和参数结构作正反例 |
| 4 no-ui-dependency | `scripts/lint-plugin-boundaries.mjs:5–24` 的 require、类型表达式扩至静态、动态、模板常量、转导和 runtime。shared 转引含 UI 的工具包也须由图检查失败，纯 contracts 放行 |
| 5 no-native-date-input | `scripts/lint-date-inputs.mjs:1–12` 所列四种及可解常量/展开须报，普通 text、hidden 不报。对无法求值的 type 限在唯一输入适配器，明确 week 是否属于产品范围 |
| 6 no-primitive-restyle | 跟踪命名别名、命名空间、对象 Slot、条件展开和可解 const。Button 传 style 必报，同名本地组件不报。不可解 spread 由 props 负测、转导图与收窄公开签名共同兜住 |
| 7 no-raw-control | `automations/PlanDirectoryList.tsx:213–224,238–251` 的选择框换有半选语义的原语，保留关联 label。hidden、标签文字、非交互分隔符与表单语义不误杀。文件选择、可编辑区、画布命中层限定到具体低层实现，业务按钮和专业表面旁的工具栏都要拦。校验 Tab、Space、触摸、表单提交 |
| 8 no-primitive-class-leak | `scripts/lint-shared-layout.mjs:25–40` 的页面/卡片类不得丢。按 class token 检查 className、cn、条件对象和模板常量，拒绝拼装保留前缀。字符串里的点不是实际 class token，普通说明文字放行 |
| 9 no-static-inline-style | 拒绝 `notes/viewers/FileViewer.tsx:91,105` 的静态值，解开 as、satisfies、展开、别名和 DOM 写。`U/appearance-rules.ts:69–70` 的字体与侧栏设置，`U/components/{AnchoredPopover.tsx:216–218,350,CollapsibleRow.tsx:38–39}` 的定位、测量均超出当前白名单。将动态键逐个绑定所有者、单位和来源，`mail/MailModuleMailbox.tsx:394`、`ssh/ConnectionWorkspace.tsx:473` 的宽度迁到布局。变量名本身不能放行任意颜色 |
| 10 no-primitive-library-leak | 拦 `echarts/core`、echarts-for-react、pdfjs-dist/web、elk worker、xterm 插件及转导。每个引擎只许本适配器，禁止另一引擎目录借用。明确看板和 Tiptap 归宿。现范围漏了 surfaces 自身，不能放开整目录 |
| 11 no-svg-visual-paint | 拦硬编码颜色、可解的条件和外部引用，准入 currentColor、none、透明和受控本地 paint 引用。品牌 SVG 按具体资产及来源登记，验证图例和工具栏仍受管辖 |
| 12 no-native-title-tooltip | `T/oxlint-plugin-t3code/rules/no-native-title-tooltip.ts:3–32` 区分固有元素和五类嵌入名称。`U/components/ActionMenu.tsx:77–86` 应删原生提示并维持 aria-describedby，Dialog 标题和 iframe 放行。补 spread、透传、命令式写及最终 DOM 检查 |
| 13 no-layout-leak-in-features | 业务分栏读取 viewport、解构宿主、全局别名须覆盖。颜色、动效、DPR、辅助模式各归对应适配器。CSS 断点另查，单靠 JS 调用表会漏掉 `@media` |
| 14 no-raw-resize-observer | `T/oxlint-plugin-t3code/rules/no-raw-resize-observer.ts:3–10` 还包含 self、globalThis。另测 ownerWindow 构造、解构与本地同名遮蔽。只放行 B01 的真实实现，不能只豁免一个已不存在的路径 |
| 15 no-bare-body-portal | 识别 ReactDOM 别名、ownerDocument.body、documentElement。允许受控容器。`notes/KnowledgeControls.tsx:132–160` 在弹窗独立表单提交一次，不能为消警告改成内嵌表单 |
| 16 no-unreasoned-state-sync | `T/oxlint-plugin-t3code/rules/no-unreasoned-state-sync.ts:6–16,38–57` 对非测试的三种调用报诊断。测 import 别名、React 成员、无理由、有效理由和删调用留下的禁用。理由语义由评审确认，单行注释无法证明外部同步必要 |
| 17 no-hookless-use-function | `T/oxlint-plugin-t3code/rules/no-hookless-use-function.ts:3–27,52–65` 接受 React 19 的 use、成员 Hook，排除嵌套回调。只查函数实现，跳过类型签名和声明，普通工具改名。Huhu 未启编译器，不承诺自动缓存收益 |
| 18 require-suppression-reason | `T/oxlint-plugin-t3code/rules/require-suppression-reason.ts:3–7,19–65` 涉及 TS nocheck 等。逐类约定行、块、TS、ESLint 禁用和空白原因。保留真实理由，拒绝空分隔符。可消费性由对应工具验，禁用规则自身也要有反例 |
| 19 no-sparkles-icon | `T/oxlint-plugin-t3code/rules/no-sparkles-icon.ts:3–7,22–45` 覆盖多个图标源。Huhu 按实际库的导入原名、别名、命名空间和再导出识别。允许普通数据里的同名文本，图标是否表达动作仍需人工检查 |
| 20 no-prose-em-dash | `T/oxlint-plugin-t3code/rules/no-em-dash-copy.ts:3–24` 只懂文本。限定受控 UI copy、已声明的文案字段与翻译目录。`mail/MailAccountRow.tsx:98` 可用 EmptyDash，`ledger/ImportReview.tsx:70` 为拼接，`tasks/i18n.ts:188` 为字符串，需在渲染端解释空值。协议、日志、用户输入、正则和测试数据不得机械替换 |
| 21 max-settings-description-length | `T/oxlint-plugin-t3code/rules/max-settings-description-length.ts:3,34,45–58` 用 200 静态字符。Huhu 的 160 权重是本地决定。定义空白、全角、组合字符、emoji 与不可解片段，验 160/161 及别名。`U/components/SettingsGroup.tsx:40–54` 接收 ReactNode，动态内容和两行上限必须实测 |
| 22 require-bidi-on-truncate | `I:108–112` 的“路径”和“人的标题”不能从变量名或单文件 className 精确推断。引入有类型的语义槽及可枚举截断配方，裸路径槽与漏方向的已知截断槽报错，普通段落放行。跨 CSS 计算样式、混排标点、真实溢出与读屏另测，删掉零误报承诺 |

### M05 · 规范轴 · 十项 CSS 规则混合了语法、所有权、级联结果和运行时几何

L:127–143、A:229–247、S:59–62 对单次 PostCSS 的能力估计过高。`scripts/check-css-duplicates.mjs:28–55,81–108` 现有分组本身读取多个入口。`H/notes/errors/css-layering-and-refactor-pitfalls.md:5–6,14–15,19` 记录了同优先级顺序与分块陷阱。反例为两个不同根类同时落在同一元素，各写同权重同属性，既无重复选择器，也无相同根类，调换到达顺序仍会改变结果。禁止据此宣称零闪烁。

**修订**　02 共享一次解析结果，分别构造 CSS 导入与层上下文、选择器及声明表、TS 类使用索引，11 读最终构建图，14 验渲染。每项最少以下失败/通过对照。

| L 序号 | 可执行边界与反证 |
| --- | --- |
| 1 无插件 CSS | 扫仓库自有文件和插件包导出，排除依赖及构建目录。空 UI 目录用文件系统另查。插件新建 .css 应失败，依赖安装带来的 node_modules 不报。对 JS 注入样式、资产和 JSX 残留另查 |
| 2 层序 | 解析两份 HTML 的第一条有效层声明、CSS @import layer、嵌套层、无层规则与生成结果。`E/math/katex.css:2`、`E/rich/token-map.css:1`、`U/styles/components/terminal.css:3`、`tasks/task-graph.css:2`、`notes/viewers/pdf.css:2`、`W/home/dashboard-grid-edit.css:3` 不能只按 ok 目录识别。子层、第三方引入和无层覆盖各有唯一源。A:236–241 还须给自有 surfaces 的容器与画布样式明确层和合法前缀 |
| 3 特性无皮肤 | 校验文件路径与层双向一致，拒绝从业务文件伪装为 primitives。按属性和值解析简写、重要声明、变量和回退，拒绝私设颜色别名、挂接按钮内部类或任意变量。准入带已定义间距的布局，明确 width、position、拖动尺寸由布局组件承接 |
| 4 原语根互斥 | 按原语目录登记主类与部件，解析逗号、组合、嵌套、:is/:where/:not 及状态。两个组件争同一主类失败，同一组件的 hover 与 disabled、共享状态标志不误判。禁业务词须按完整标识，不能把 tools 当任意子串。DOM 上不同类共同生效另测 |
| 5 重复预算 | 键用完整有效层、media/supports/container/scope 祖先、展开后的选择器分支及样式族。跨文件同上下文重复须失败，不同断点、关键帧百分比、不同层不能误并。处理导入去重和循环，禁止自动把非相邻规则前移改变覆盖顺序 |
| 6 跨归属 | 将 TSX、模板常量、条件类、DOM classList 与 CSS 定义关联，按生产者和可消费范围验。跨域复制 feat 类失败，合法共享组件通过。禁用旧 exceptions 后禁止等价的任意路径许可 |
| 7 暗色与主题 | AST 匹配各引号及无引号属性、嵌套否定、类与 prefers-color-scheme。放行校验过的生成源和受控 OK 层。除 review 与标题栏的 9 项还须迁 M02 的 6 项，核验 Apple 聚焦/失焦与非 Apple 回退 |
| 8 全局 :has | `T/oxlint-plugin-t3code/rules/no-unscoped-has.ts:3–15,82–100,193–214` 有包装与主体处理。拦裸 :has、万能匹配、html/body/:root 与 :is/:where 绕行，`apps/web/src/session-screen.css:2` 的 #root 是具体 ID，要按明确范围决定是否改写成受控状态，不可混同 :root |
| 9 状态环、滚动、留白、动画 | `U/styles/base.css:29–45` 有全局正 offset 与动态动画变量，见 `U/styles/tokens.css:119–120`、`U/styles/components/status-tree.css:144–149`。按声明过的裁切/居中滚动/图标输入槽位验局部样式，验证内环或安全留白，禁止删掉焦点。解析 padding 简写、物理左右边和方向切换。联结动画名、简写、变量、关键帧与两类减动效门，有限动画和被禁用的无限动画分别测。祖先裁切、居中漂移和滚动条模式需实机。T3 的 `rules/{no-outset-state-indicators.ts:3–10,52–73,require-centered-scroll-gutter.ts:6–16,114–131}` 属 `T/oxlint-plugin-t3code/` 下工具类分析，不能直接搬到 CSS |
| 10 悬空类与前缀 | 实现需 TS 与 CSS 双索引，涵盖动态有限集合、状态类、无样式行为钩子及第三方注入。拒绝 CSS 无定义的自有视觉类、空选择器占位和冒用第三方名。`scripts/css-class-exceptions.json:8–18` 的六个候选按包、具体路径和生成者约束，禁止只按字符串全局放行 |

### M06 · 规格轴 · T3 的关键行为被压成 API 名，若按字面移植会改变交互

F:59–70、D:54–64,75–80、I:42–46,85–92,103–112、03:20–26、04:23–30。已按固定提交核对下列文件。建议把“上游事实、Huhu 选择、反证”分开写，尤其不能把本地更严格的禁令说成上游原样规定。

| T3 证据 | 适配差异、风险与必补样例 |
| --- | --- |
| `T/docs/internals/10_web-ui.md:5–24,53–66`、`T/apps/web/src/components/chat/ComposerBanner.tsx:45–69,118–144,318–337`、`T/vite.config.ts:405–407,800–836` | 上游允许语义行与 tabs，Slot 可传 className，no-restyle 允许 layout。实际有 Surface、Root、Content、Actions、Scroll 等，无指定的 Title/Description 同构导出。Huhu 可坚持禁样式，必须补父级布局、可组合 ref、aria、data、事件契约，验嵌套工具栏、长正文滚动和具名关闭 |
| `T/apps/web/src/components/ui/shared-tooltip.tsx:35–38,128–154,244–269,311–368,479–522,536–544,559–625` | 是 Base UI 每 Provider 共享且可退回普通组件。Huhu 选 Radix 合理，不能承诺零实例成本。按窗口与弹层域持有活动锚与计时器，验快速跨行、虚拟列表复用/卸载、嵌套触发器、键盘即时显示、触摸不误开、禁用原因、Esc、滚动、选择文本与原事件链。不能让 Tooltip 抢走焦点或覆盖已有 aria-describedby |
| `T/apps/web/src/lib/observeResize.ts:19–68,72–108`、`T/docs/internals/10_web-ui.md:84–115,120–140` | 关键是按窗口观察、按订阅批处理、同目标新订阅只向等待者重放相同尺寸、批内退订立即失效、异常不阻断其他订阅、最后释放。只包一层 flushSync 缺这些行为。补多元素、双窗口、主窗后台、回调内取消和异常样例，终端 fit 及 canvas 重排保留防回环 |
| `T/apps/web/src/hooks/useStableCallback.ts:3–18`、`T/docs/internals/10_web-ui.md:70–82`、`T/vite.config.ts:841–848,876–886` | 稳定回调只在逃出组件的边界用，commit 期刷新。render 调用与 await 后继续同一操作须捕获该次输入。用切库、切任务后旧保存完成反证，不能向新对象提交。D:75 暂不启 React Compiler 可保留，禁止从上游编译器设定推导本地收益 |
| `T/packages/shared/src/textDirection.ts:9–11,44–54,59–67,94–111`、`T/docs/internals/10_web-ui.md:27–51` | 句间平局回退全文和首词，纯数字可无方向，Markdown 要排除代码。textDirectionIsolate 返回起始控制符，需配 POP_DIRECTIONAL_ISOLATE。完整路径/命令 LTR，窄栏独立文件名上游用 auto。为 S:76、I:108 的固定 LTR 决策增加 RTL 文件名、扩展名、混排、无字母和复制不带控制符的样例 |
| `T/docs/internals/11_mobile-layout.md:13–42,46–73` | 移动端 600/720 pt 与 Nitro 控件决策是原场景。Huhu 720/1080 CSS px 是适配值。明确以工作区可用宽度还是视口判档，主窗、独立窗、分栏与缩放分别验，不能由每个 feature 再猜宽度 |
| `T/AGENTS.md:39–45,58–67,74–84`、`T/docs/internals/01_architecture.md:19–45,62–80`、`T/oxlint-plugin-t3code/index.ts:49–88` | 上游还关注同一 provider 的多个实例、服务授权、文案同步、真实客户流程、意图持久化与副作用完成的区别。保留 Huhu 契约和现有授权，验证同类型不同实例不串数据、请求被接受后仍可见执行中、结算晚到、翻译与错误回退。上游测试等待、跳过理由、重试上界可写入本地评审清单，无需整体复制运行时或新增全部规则 |

### M07 · 规格轴 · 多入口脚本无法证明授权、真实处理与 PR 正文

I:11–33、D:85–87、S:81–85,145–146、L:145–149、12:12–17。11 份 `plugins/<id>/huhu-plugin.json` 的 contributes 数组相加为 11 模块、6 设置页、6 卡片、10 插件命令、690 项能力声明，能力数是声明条目之和。`W/shortcuts.ts:2–15` 只有 keys、action、scope 六行，无稳定 id。`W/command-palette/CommandPalette.tsx:145–169,199–217,239–273,287,390` 另有模块、状态、动态外部命令和编辑器优先级。把全部面板项同 10 个插件命令直接求相等会误报。`W/contributions.ts:218–232`、`W/home/Dashboard.tsx:458,511–516` 保留不可用卡片及原因。S:84 的撤下不能删掉用户已保存的布局和恢复入口。

`T/docs/internals/18_client-parity.md:5–39` 对实际在用的两个移动客户端及硬件键盘有要求，列出客户端特例与服务能力。Huhu 的 C5 仍是规划。`plugins/tools/src/engine/descriptors.ts:55,74–86` 明确 exposable 为 false。“经授权策略裁剪”仍需区分根本不可开放和可授权后调用。若为对齐而给凭据配置、窗口或剪贴板新增 MCP/CLI 能力，会改变本 Change 禁改的业务语义。

**修订**　按动作建入口表，包含业务 ID、宿主、来源、可配置性、命令/快捷键、权限、成功回读、查看/撤销、明确不适用原因。按命名空间只比较插件声明子集。快捷键表补 id、作用域、条件、优先级、处理器映射，检查重复冲突和无处理器。复用 B09 的注册表加载器，脚本校验可枚举的键、关联、层序与缺失项。PR 模板只能提示，补一个读取实际 PR 正文或指定 Change 文件的入口，空占位、缺行、无理由豁免必须失败。若没有 PR 上下文，只能声明本地矩阵校验结果。现有 Web 与桌面分别验证，如实记录 Android 尚未交付。C5 就绪后复用跨语言样本。

**运行时验收**　桌面/浏览器可写与只读分别从页面、设置、命令和适用快捷键触发同一操作，检查持久化与再打开。启用意愿、实际运行、工具开放、主体授权四维交叉，拒绝时直调也被拒。pending、延迟导入中停用、停机、撤权和重连后检查不可执行、原因可见、重新启用恢复卡片配置，旧回调不能发起新写入。保留服务专属与本地专属的负测。

### M08 · 规格轴 · 七条产品铁律缺场景优先级，可能改变已确认的业务行为

I:118–173、S:22,87–92 和 05:21–27、07:25、09:21–27。统一交互的风险集中在行为冲突，建议将下列反证分给各域并写入 AC16。

| 铁律 | 现有冲突或遗漏及修订 |
| --- | --- |
| 1 内容 | `U/components/SettingsGroup.tsx:40–54` 可渲染非纯文本。把 160 当静态编辑预算，用窄屏、长翻译、放大字号验是否遮挡。去重复文案仍保留可访问名称、错误原因、权限及损失范围 |
| 2 选型 | 2–4 项同时可能是模式、带描述权限档或实际 tabs。先按立即执行/持久值/视图导航，再按多选、需并列比较、搜索与数量分派。危险权限不可仅靠开关，菜单动作与单选值分开。验原生标签关联、半选、方向键、只读、失败回滚与重开回读 |
| 3 同行 | `W/shell/window-title-bar.css:75–112` 的拖动矩形独立于层叠。`tests/e2e/workflows/notification-island.spec.ts:118–128` 核对唯一通知入口与居中。长库名、非对称窗控和未读数并存时，具名菜单接收次要操作，键盘/触摸可达，铃铛和行尾控件不能变为拖动区，菜单关闭后焦点有存活目标 |
| 4 分级确认 | `tasks/HomeWidget.tsx:67,91–99` 有五秒撤销、版本回读和提前完成确认。`notes/comments/commentAdapter.ts:35`、`plugins/notes/src/engine/index.ts:537–539` 直接删除批注并返回 ok，未提供通用撤销令牌。I:149 的 8 秒仅可举例。按真实可逆性、待提交窗口、离场和下游副作用分类，保留批注单击行为，不能显示无效撤销。文件、账户、凭据等高损操作列明对象与恢复边界，验证取消零写入 |
| 5 五态 | 空库、筛选空、加载、失败、写入分别给可达入口。无筛选的视图标明不适用。写入继续分在途、未知、已接受、成功回读、冲突或拒绝。未知保留原 intentKey 并查回执，禁止普通重试换键。剪贴板失败不显示成功。看板 `W/home/DashboardGrid.tsx:77,151–166,293–295` 用相同输入验证键盘、指针、Esc 回滚、保存失败、刷新回读 |
| 6 键盘与 IME | `W/shortcuts.ts:9–14` 中 Mod+K 让富文本先处理，Mod+T 在终端交给程序。验 isComposing、229、defaultPrevented、内层弹窗优先、F6 正反向跳过 inert 与卸载目标、Esc 一层一退、被删触发源回邻项。Tooltip 保持触发源焦点，菜单和模态才移动。触屏辅助设备与主指针分测，不吞终端组合输入 |
| 7 视觉 | `U/styles/tokens.css:3–8,19–28,33–40` 是七个普通字阶，另有 mono、editor，间距没有 space-7。按真实 token 写表，保留终端字体与单独对比度。四主题明暗、三密度、减动效、粗指针、窄屏、缩放及错误恢复都需要同状态对照，见 M10 |

**离场不可简化成一次 flush**　`mail/MailModuleController.tsx:260–287,310–338` 的单守卫在 composer 检查前后两次排空、复核当前所有者和取消信号。`mail/useMailPaneWidths.ts:35–61,71–80` 还处理旧写晚到与失败重试。`tasks/TasksModule.tsx:63,138–143`、`tasks/TaskEditor.tsx:427–441` 要在完成前刷最新草稿，合成、冲突、权限不足或身份变化时禁止离场。`notes/documents/useDocumentSession.ts:336–345` 每会话只注册一次。补“拖动保存中切库 → 弹窗期间再编辑 → 先前请求失败 → 留在原页恢复 → 重试后回读”以及 KeepAlive、只读、断线、窗口关闭场景，断言无重复注册或跨库提交。

### M09 · 规格轴 · 首屏未设可比基线，主进程纯数据边与宿主 UI 仍混在一起

A:112–118,125,142,162–171,196–201,243–247、S:94–100,124、06:28。`packages/ui/test/notes-feature-ownership.test.ts:5,19–55,63–89,93–116,153–162` 把非相对包导入记作外部，不展开包内公开入口。仅改扫描根，DateFields、DataTable 或 CSS 从统一 primitives 入口进入时，原 `@huhu/ui/date-controls` 等负断言将失去意义。`tests/e2e/helpers/renderer-entry-receipt.ts:14–26,38–49` 又只认 plugins 前缀和旧 SSH 路径。静态转导不能直接推断最终包体，必须同时看产物图。

**桌面核验**　F:55、D:30、01:15,20、11:22,25 中的 5 是不同类型名个数。`apps/desktop/src/main/{app-menu.ts:2,window-chrome.ts:8–9,window-error-page.ts:1}` 与 `apps/desktop/src/preload/index.ts:3` 共 4 处 workbench 类型导入，另有 1 处主题深路径值导入。AppMenuAction、AppMenuHost、WindowChromeColors、WindowChromeState、WindowChromeHost 均存在。`apps/desktop/src/renderer/main.tsx:9–13` 另读 VaultHostState、ExitApproval、EngineState，`apps/desktop/src/renderer/env.d.ts:6–7,39,47` 还有 VaultHostApi 和 HostApi 的通知选取。`W/settings/host.ts:1–35` 带 NodeJS.Platform 与导航类型，后者可用 `W/state/automation-navigation.ts:1–5` 已有的 contracts 定义，避免 contracts 反引 runtime。

`packages/ui/package.json:11` 已有 theme-catalog，`U/themes/index.ts:1–15` 转出生成逻辑。A:118 把 useResolvedMode 放进无 React 的 themes，现 `U/theme.ts:46–54,98–99`、`U/appearance-rules.ts:64–70,84–90` 实际用 window、DOM 和缓存。`apps/desktop/electron.vite.config.ts:18–31` 中 exclude 让包参与打包，不能证明它没有 React。`apps/desktop/src/main/window-error-page.ts:6–15,27–38` 自带 HTML/CSS，`apps/desktop/src/renderer/main.tsx:23–40,196–234` 与 `apps/web/src/main.tsx:14–38,348` 也有加载、错误、登录与重试 UI。

**修订**　把 catalog 依赖闭包限定为数据与验证，外观 controller 和 Hook 落 UI 绑定，首绘保留单一可编入阻塞脚本的纯规则。错误页模板与样式归 UI 的无 React 静态资产，由宿主传安全转义的文本、重试地址和尺寸，明确资产边，保留 CSP、无渲染器时能重试。两端入口只做引导、能力注入和挂载。检查 main/preload 构建元信息中 React、react-dom、JSX runtime、渲染子路径的内联和外部引用均为零，塞入一次间接导入必须失败。

**性能反证**　给重组件定义窄入口和独立 CSS，解析包内自引用、转导、CSS 副作用与动态边。对照 `T/docs/internals/16_performance-regressions.md:83–109`，在改动前冻结同机、同数据和窗口下登录、首页、普通笔记、首次打开 Wiki/PDF/任务图、反复切换的基线。分开冷启动、后台同步、首次与重复操作。记录开始点、可操作完成条件、成功/失败数、JS/CSS/worker 请求及字节、延迟分布、切换后 heap/DOM/监听器趋势。先定判退预算，禁止入口静态拉入重模块，并验证真实请求。A:247 的 2 KiB 仅用于色板合并选择，不能替代整体验收。没有对应样本时不报告性能结论。

### M10 · 规范轴 · AC16/17 指定的命令和用例达不到承诺的覆盖

14:11,15–33、S:126–127,137–141。`scripts/visual.mjs:3–8,14–20,28–31,49–53,62–74` 表明裸 `pnpm visual:compare` 默认先构建，没名字会退出 2，默认主题只取 claude。`tests/visual/visual.spec.ts:15–23,39–52` 常规视口 1440。`tests/visual/widths.spec.ts:19,26–46,60–63` 递归旧 workbench 路径会读不到目录，漏掉迁出 styles 的各层，compact 与 reduced 只是独立样本。`tests/visual/a09-matrix.spec.ts:12–21,25–51,182–205` 才有 Electron、Web、H5、四主题、明暗、三密度、字体、减少动效和部分宽度，核对两份不同构建 SHA 与构建日志。`playwright.visual.config.ts:3–12` 实际写 `.visual/<name>`。

14:30 列的 13 个 spec 名均存在，theme-ok-tokens 在 `tests/e2e/knowledge/`，其余列名在 `tests/e2e/workflows/`。存在并不证明每个都跑了两种宿主。按 `getByTitle(`、title 属性选择器和 title 属性断言检索 tests/e2e 的 ts、tsx、mjs 得 **110 处/56 文件候选**，包含合法语义标题。`tests/e2e/workflows/{notification-island.spec.ts:118–125,tasks-long-list.spec.ts:10,archives-tabs.spec.ts:116}` 明确使用旧属性，`tests/e2e/workflows/{css-cascade-ownership.spec.ts:11–16,feature-widgets-css.spec.ts:185–208}` 与 `tests/e2e/helpers/access-skin-receipt.ts:4–11` 依赖旧源或槽号。05–13 缺 tests/e2e、tests/visual 的明确实施与写权，14 才跑会集中失败。

**修订**　由 Lead 在迁移前固定同版取证脚本和有名旧基线，保留旧构建、日志及版本信息。例名 `ui-sovereignty-r1`，对已构建的基准和候选分别用 `pnpm visual:baseline ui-sovereignty-r1 --no-build --themes claude,apple,notion,vercel`、`pnpm visual:compare ui-sovereignty-r1 --no-build --themes claude,apple,notion,vercel`。另设独立基线名配 `--a09`，两次均传匹配的 VISUAL_DESKTOP_APP、VISUAL_BUILD_SHA、VISUAL_BUILD_LOG。不能用同 SHA 工作区假装有两个版本，也不在比较前刷新基准。为像素和计算样式分别列真实矩阵，补 719/720、1079/1080、900、390/320、放大字号及缩放、窄窗跨档和慢速首次加载，保存差异与解释。记录 .visual 实际目录与 temp 原件之间的索引。

05–10 分配业务 spec，11 统一改公共 helpers、构建图和视觉夹具，改用可访问名、角色、聚焦/悬停后的实际 Tooltip、触摸与回焦断言。`tests/e2e/workflows/t3-ui-04-shell.spec.ts:223` 是合成事件，`tests/e2e/workflows/ui09-native-ime.spec.ts:10,17–28,155–157` 要 Linux 和 HUHU_UI09_IME。仅 Windows 合成事件不足以签原生 IME。`playwright.config.ts:4–8` 跳过 packaged，`package.json:17–18` 是两个命令。分列成功、失败、跳过、未跑、执行中及平台，不能把不可隔离桌面项计入通过。依 P:111 将 11:40、12:29 的全仓结果引用 14，同一候选集中串行验收一次，开发期只走定向检查。

### M11 · 规范轴 · 仓库技能和随包技能的消费者不同，文档样例会失去可执行验证

L:155–193、13:8,14–33。`T/AGENTS.md:39–45,58–71` 使用默认原则与按场景查手册。全局环境变量/按需脚本是本项目采用的组织办法。根文件应保留零兼容、资源、测试、授权、宿主、复用、前端检索流程及触发指针。L:160 写作一条线的层级与 A:196–201 矩阵相冲突，L:159 的六条红线与随后四个条目也难以逐条核验。复制多份规则表会很快出现多个版本。

**修订**　`H/notes/context/design-system.md` 作现行规范，新技能入口与六份 references 讲何时查、如何执行及如何验证。dev-huhu-mode 与 dev-ui-design 链接该入口。核查 L:188–191 的 10 份 context 和 2 份 errors，保留历史失败证据。13:8 增加 `skills/README.md:34–41`，其第 40 行仍指定将被替换的 author 测试。`scripts/ui-author-fixtures.test.mjs:20–30,54,93–119` 直接读随包 builtin-plugins 文档。给 02 定样例格式、13 写最终例子、11 或 12 维护新夹具与路径的唯一责任，13 验新例可解析、类型通过、反例被拦，禁止把交叉验收割裂。

`packages/vault/src/bundled-skills.ts:92–121,132–152` 发现文件、计算和校验摘要，离线 guideManual 选 huhu-guide。`apps/engine/src/bundled-skills.ts:14–35,38–55` 消费包逐技能同步，无需伪造第二份 engine 硬编码清单。`apps/cli/package.json:8`、`apps/cli/scripts/bundle-skills.ts:13–27,43`、`apps/desktop/scripts/{before-pack.cjs:6,after-pack.cjs:28}`、`apps/server/scripts/package.mjs:49,70` 均是交付链。`apps/cli/test/cli.test.ts:689–698` 查示例存在和 guide 输出，不能单独证明 huhu-dev 新正文随包。核验实际 bundle 索引、引用与摘要、测试库首次安装及再同步、示例可读和离线手册，安装包结果独立记录。仓库技能不随库发布，不改用户安装副本。

### M12 · 规格轴 · 在途项目已有部分交付，不能只在出现第十二个插件时才重排

F:74–81 称两组尚未实施，13:31 排除整个 changes。`H/changes/2026-12-28-accounting-firm-books/README.md:9–15`、`plan.md:3,17–20` 明确 01–08 仍是原型，09 Tools 已接入且定向验证，10 外部消费者暂缓。该目录 `design.md:10` 引旧 Ledger UI。10 票收回现有 Tools，保持无跨插件调用、无额外 CLI/MCP/HTTP 开放，别用未来账套做当前业务数据。`H/changes/2026-12-27-huhu-next-architecture-program/README.md:3,13–20`、`plan.md:9–15,81–90` 为 43 票、50 直接依赖、8 层，含原有 C0 11 票。共享写者已存在。

**修订**　在 01 开工与 11 切换前各核一次候选树，按以下现行成员接口重排。若本 Change 先合，给各成员 Lead 一份活动路径映射与重定基验收。若成员先合，按实际增删修改清单、能力、DAG 和测试分母，禁止重建刚退役的功能。保留历史原型、快照与验收原件，不把历史路径当生产兼容要求。下表相对 `H/changes/`。

| 项目与依据 | 需交接的冲突 |
| --- | --- |
| C0 `2026-12-25-issue-2026-12-23-fixes/design.md:29` | 04/05/08 接收多行标签、标题栏、二级导航与 SSH 树，保留原反馈验收 |
| C1 `2026-12-27-homecli-unified-ai-herdr-substrate/design.md:79` | 07/08 共享 ELK 布局适配能力，任务与 Agent 图各持选择和过期请求判断，终端身份交给唯一所有者 |
| C2 `2026-12-27-dual-surface-agent-gateway-and-cli-skills/spec.md:34` | 05/13 同步 gateway 和技能入口，以当时实际交付的随包机制为准，不提前删现有同步或恢复已退役同步 |
| C3 `2026-12-27-standalone-long-term-memory-plugin/spec.md:33` | 将清理旧 Knowledge/Wiki 等 46 项能力。先合则重算 06、懒分块和回归，后合则给出新删除路径与 memory 新目录 |
| C4 `2026-12-27-tasks-omni-inbox-issue-console-refactor/spec.md:35` | 通知深链从 workbench.tsx 移到新装配，05/07 保留同一动作、回执与守卫，不能向已删文件补丁 |
| C5 `2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/design.md:5,9` | 旧注册表及 cssPrefix 参数将消失。11/12 与 C5 交接按需启用、设备能力和双向样本归属。Kotlin 读取契约样本，不能直接 import TS 包 |

## Minor

### N01 · 规范轴 · 规则名、层级及文件指针不一致

D:63,78,95–96 和 I:43,74–78 写 `huhu-ui/*`，02:19、L:41–101 使用 `huhu/*`。I 的 no-outset-state-indicators、no-unscoped-has、require-centered-scroll-gutter 实际被分配给 L:137–142 的 CSS 检查。R:29–38 把含渲染部分的整个 editor 放在纯后端框，内部五层箭头与 A:196–201 的允许矩阵也不同。03:14、04:13 把 `U/components/{host-ui.ts:1–6,drawer-bounds.ts:1–3}` 写为 tsx。10:12,25 的两个 Versioning 入口实际是 `versioning/useFileHistory.tsx:3,31` 和 `versioning/useGitPage.tsx:1,53` 的 useNarrowNavigation。按文档搜索会漏修，照抄禁用 ID 会无效。

**修订**　从一份登记表输出准确诊断 ID 和执行器。拆开包依赖、布局职责和 CSS 层三张表，补上 app、vendor 及受控双宿主接口。更正上述源码指针，保持零别名。

### N02 · 规范轴 · 102 是局部顺序号，包与脚本分母也未定义

F:35–37、R:67–71、S:23–24,60、P:18,76–80。`WA/feature-skin.ts:1–30,59,64` 有 30 个 CSS URL，102 是调色板的序号。`WA/access-skin.tsx:1–12` 有 9 个 URL 加一个普通导入，序号达 110。`WA/workspace-skin.ts:2–12` 有 11 个 URL。合计 **50 个不同 URL 槽**，证据还见 `WA/renderer-style-slots.ts:1–7`。UI 47 个 style-parts，另有 `W/shell/style-parts/` 的 4 个，见 `WA/access-skin.tsx:11–12`、`WA/workspace-skin.ts:12`、`WA/feature-skin.ts:29`。`U/styles/index.css:4–83` 文件 83 LF，78 条 import，components 目录 88 个 CSS。11 插件加 UI、workbench、workbench-app 才是 14 个包，S:24 直接涉及的 editor、contracts、desktop、web、engine 计入已达 19 个既有包，另建 runtime。脚本见附录，22 也不足以界定写集。

**修订**　将槽序、文件数、import 条数分列。票汇总统一称 TS/TSX。按路径和消费者维护包、脚本清单，避免只删 47 件或按最大序号验收。

### N03 · 规范轴 · AC 到票据与证据的映射有空行

P:94–103 未单列 S8、AC03、AC06、AC16、AC17。14:11 的 `evidences/14-integrated-acceptance.md` 和 `H/changes/AGENTS.md:5` 要求的票据同名不符，导致实际验收无法按票定位。

**修订**　补 AC03 → 01/03–11 的依赖图反例，AC06 → 02/12 的规则删减反证，S8 → 03–10/12 的控件、确认与恢复，AC16/17 → 05–11 写场景、14 双端验收。每票有结果后按原票名写 evidence，14 用 `evidences/14-integrated-verification-visual-and-e2e-acceptance.md`，全 Change 完成后再写根汇总。本轮仅交独立审查。

## Suggestion

### S01 · 规格轴 · 给高风险操作记录一个完整样例

I:159–167、`WA/WorkbenchSessionBindings.tsx:101–126`、`WA/use-mail-unread.ts:4–23` 中的 generation、权限、未知数值很容易在改写后被简化。建议 05 和 12 共用一个“断线时切换资料库并有旧通知晚到”的演算表，逐步列出 endpoint、库、主体、写权限、代次、事件、可见卡片与回执。要求旧结果不得落入新库、未知未读数不得显示为零、未授权不发请求，避免只验证静态注册成功。

### S02 · 规范轴 · 把资源快照和开工准入分开记录

P:10,110–111 的内存、磁盘、四个检出均为时点数据。`AGENTS.md:27–38,45` 对全部检出和会话合并计数，误把快照当空位会造成抢占。建议在 Lead 每次实际派发或验证前记录现场会话和进程去重数、检出归属、各写入卷与可用物理内存、当前验证占用者。仅复用或回收本任务有权处理的检出。只读审查无须新增检出，不能为满足排期删除归属不明的文件。

## 附录一 · 按真实依赖调整 14 票

P:45–64 里的 04 → 05–10 同时就绪有两条容易漏掉的横向前置。其一是 B05 的绑定与视图注入。其二是 10:13,20–22 负责的共享表面已被 `notes/documents/NoteReviewDiff.tsx:2–3`、`notes/KnowledgeSkills.tsx:15`、`homecli/WorkbenchChanges.tsx:2–9`、`homecli/WorkspaceFilesPanel.tsx:2`、`ssh/FileDirectoryTree.tsx:1` 消费。`versioning/versioning-location.ts:1` 又带着 UI 的 CommitGraphSelection 类型，不能原样进 runtime。把 10 的共享表面前置成可解析的交付点，纯差异模型与选择类型从 UI 依赖中剥离，参见 `U/components/review-diff-model.ts:1–2` 的 contracts 与 diff。建议如下，票内先后交付不增加运行时兼容分支。

| 票 | 原文件 | 交付次序、写者与验证边界 |
| --- | --- | --- |
| 01 | [client-runtime-foundation](tasks/01-client-runtime-foundation.md) | 无。Lead 先冻结基准、包清单与端口。纯运行时、DTO、desktop-host、时间与共享域类型先到位，包含领域测试目录和实际依赖链接 |
| 02 | [lint-and-static-gates-engine](tasks/02-lint-and-static-gates-engine.md) | 可与 01 并行准备独立夹具。仅新树和沙箱走同一实现，旧全局删除断言留给 11。另列图检查与 CSS 检查的输入 |
| 03 | [ui-primitives-sovereignty-and-slots](tasks/03-ui-primitives-sovereignty-and-slots.md) | 依赖 01、02。先交共用环境接口、低层容器、原语和 core。Lead 唯一写主题、生成产物、原语公开入口及类型负测。拆 5 件 |
| 04 | [layered-layout-shell-and-multiwindow](tasks/04-layered-layout-shell-and-multiwindow.md) | 依赖 03 的真实接口与 01 的逻辑路由。只组合布局和提供上下文，复验跨档与两窗。不能反向修原语 |
| 05 | [shell-chrome-and-system-surfaces](tasks/05-shell-chrome-and-system-surfaces.md) | 依赖 04。先交公共绑定、宿主注入、视图接口与测试装配，域票收到接口后可开始。系统页与 shell 并行推进，真实静态登记由 11 集中写。拆 5 件 |
| 06 | [reclaim-notes-and-editor-surfaces](tasks/06-reclaim-notes-and-editor-surfaces.md) | 依赖 05 接口、编辑器去环与 10 的共享差异接口。迁 8 件，含 DocumentSession。承接 Orca 五项额外引用测试、语言与所有权测试 |
| 07 | [reclaim-tasks-and-automations](tasks/07-reclaim-tasks-and-automations.md) | 依赖 05 跨域视图契约、编辑器子路径与 HomeCLI 的纯调度契约。两域均不导入对方。拆 8 件，画布及 worker 独立 |
| 08 | [reclaim-homecli-and-ssh](tasks/08-reclaim-homecli-and-ssh.md) | 依赖 05 绑定、10 的树/差异接口。SSH 桌面四窗、启动、终端交接、HomeCLI 品牌资源独立交付。拆 20 件业务和 1 件 TerminalView |
| 09 | [reclaim-ledger-mail-and-safe](tasks/09-reclaim-ledger-mail-and-safe.md) | 依赖 05 会话与离场契约、共享原语及 Mail 真实值导出。拆 10 件。用真实授权条件覆盖 Safe、Mail、Ledger |
| 10 | [reclaim-versioning-mcp-and-tools](tasks/10-reclaim-versioning-mcp-and-tools.md) | 04 后优先交可用 Pierre 子入口和纯模型，允许 06、08 按需消费。业务部分接 05。主题需求提前给 03，拆 2 件 |
| 11 | [host-entries-delete-legacy-and-build-wiring](tasks/11-host-entries-delete-legacy-and-build-wiring.md) | 汇合 05–10。Lead 独写注册表、宿主、包/锁、脚本、编辑器构建配置、测试迁移清单和删除。同步共享 E2E helpers、视觉配置、CI 回放与根 Node 测试表 |
| 12 | [multi-surface-parity-and-effect-audit-zero-debt](tasks/12-multi-surface-parity-and-effect-audit-zero-debt.md) | 11 后开全量生产规则，实际作用域给写权。负责规则 ID、残留、对账工具、模板契约和真实反例。共享根配置排他写入 |
| 13 | [docs-skills-and-agents-md-overhaul](tasks/13-docs-skills-and-agents-md-overhaul.md) | 11 后可并行整理 notes 和手册。先与 12 固定 Surfaces 字段及文档测试格式，最后共同核验模板、样例、随包输出与在途交接 |
| 14 | [integrated-verification-visual-and-e2e-acceptance](tasks/14-integrated-verification-visual-and-e2e-acceptance.md) | 12、13 及迁移前基线均就绪。Lead 回收实施者，同一候选逐项串行验，失败保留首证，区分回归与预期变化，完成后才汇总 |

共享文件只分配一个写者，按阶段修改。01/03 锁定所需依赖和子路径，05 固定契约，06–10 写本域与测试，11 集成。`packages/ui/test/theme.test.ts:6–7,176–177` 还读原组件和生成器，必须与 `themes.generated.css` 同批。`oxlint.json` 由 02 给候选规则，11 切换入口，12 最终启用。`scripts/check-lint-rules.mjs` 与文档样例共用的夹具只由一个脚本所有者改。凡涉及真实测试、类型检查、构建与 E2E，继续遵守仓库角色和资源门槛，不在票据 DAG 中暗示可并发运行。

## 附录二 · 文件与超限清单

按目录递归，排除 vendor、generated、测试，TS 列含声明。数字取文件中的换行字节数。脚本判定另排除 ok-globals.css。文件名相对所在行的根目录，末尾数字为原文件 LF，阈值为 TSX 450、TS 500、CSS 400。合计 59 只覆盖迁移前的 11 个插件、workbench、workbench-app 与 UI。保留的 editor 和宿主单列供核对。

| 根目录 | TS + TSX | TS 系 LF | CSS 数 / LF | 超限数 | 超限文件及 LF |
| --- | ---: | ---: | ---: | ---: | --- |
| plugins/automations/src/ui | 12 + 21 | 4784 | 1 / 345 | 1 | PlanDirectory.tsx 468 |
| plugins/homecli/src/ui | 23 + 53 | 16907 | 8 / 2106 | 9 | HcMachinesDialog.tsx 917、history/HistoryPanel.tsx 542、HomecliModule.tsx 530、HomecliSettingsPage.tsx 480、LaunchMenu.tsx 451、TargetWorkspaceCanvas.tsx 847、WorkbenchSpaces.tsx 570、WorkspaceCanvas.tsx 800、homecli.css 702 |
| plugins/ledger/src/ui | 6 + 43 | 10843 | 3 / 830 | 5 | Budgets.tsx 491、ImportWizard.tsx 484、record-deletion.tsx 686、Records.tsx 810、Recurring.tsx 483 |
| plugins/mail/src/ui | 15 + 33 | 9539 | 5 / 1013 | 3 | MailAccountDialog.tsx 747、MailComposer.tsx 897、MailReader.tsx 637 |
| plugins/mcp/src/ui | 3 + 9 | 3250 | 1 / 201 | 2 | McpSourcesPanel.tsx 835、ToolPolicyCatalog.tsx 696 |
| plugins/notes/src/ui | 60 + 78 | 24206 | 16 / 2322 | 8 | documents/DocumentSession.ts 809、KnowledgeMemory.tsx 796、KnowledgeSearch.tsx 463、KnowledgeSkills.tsx 564、KnowledgeSources.tsx 535、KnowledgeWiki.tsx 773、NoteDocument.tsx 594、NotesModule.tsx 805 |
| plugins/safe/src/ui | 6 + 9 | 3709 | 1 / 377 | 2 | EntryEditor.tsx 643、PersonalWorkspace.tsx 923 |
| plugins/ssh/src/ui | 26 + 86 | 24803 | 12 / 2205 | 11 | ConnectionWorkspace.tsx 768、FilesPanel.tsx 738、HostDirectory.tsx 594、HostEditorDialog.tsx 882、MonitorDashboard.tsx 554、RoutePanel.tsx 461、SshModule.tsx 670、SshSettingsPage.tsx 605、WorkspaceLibrary.tsx 758、WorkspaceRunView.tsx 842、ssh.css 481 |
| plugins/tasks/src/ui | 39 + 49 | 16053 | 12 / 1639 | 7 | TaskDetail.tsx 565、TaskEditor.tsx 912、TaskGraphView.tsx 754、TaskOrganization.tsx 527、TaskReminderPlans.tsx 477、TaskRows.tsx 565、TasksModule.tsx 912 |
| plugins/tools/src/ui | 3 + 4 | 855 | 1 / 77 | 0 | 无 |
| plugins/versioning/src/ui | 13 + 24 | 6367 | 3 / 473 | 0 | 无 |
| packages/workbench/src | 49 + 74 | 21426 | 49 / 4103 | 5 | AutomationPlanFields.tsx 638、health/HealthModule.tsx 622、home/Dashboard.tsx 564、settings/StoragePage.tsx 535、shell/AppShell.tsx 743 |
| packages/workbench-app/src | 10 + 5 | 1696 | 0 / 0 | 0 | 无 |
| packages/ui/src | 58 + 69 | 16832 | 154 / 8271 | 6 | components/DataTable.tsx 561、components/DateFields.tsx 734、components/SortableList.tsx 627、components/TabStrip.tsx 651、components/TerminalView.tsx 721、components/ui.tsx 460 |
| packages/editor/src | 50 + 20 | 5717 | 7 / 5946 | 1 | rich/RichMarkdownEditor.tsx 774 |
| apps/desktop/src/renderer | 2 + 1 | 289 | 0 / 0 | 0 | 无 |
| apps/web/src | 2 + 2 | 809 | 1 / 113 | 0 | 无 |

另有 `plugins/homecli/src/ui/agent-icons/` 的 4 SVG 和 2 个 LICENSE 文本，见 `homecli/AgentIcon.tsx:4–7`。UI 的已生成主题表计入时 CSS 为 155 件。超限迁移工作量与必须保留的其余文件、资源、测试分开签收。

### 裸观察器 30 处的核对点

- `U/components/` 共 11 处。AnchoredPopover.tsx:300、CommitGraphTable.tsx:117,168、FloatingActionMenu.tsx:99、MasterDetailPane.tsx:152、RowActions.tsx:25、TabStrip.tsx:208、TerminalView.tsx:629、VirtualRowGroups.tsx:184、controls.tsx:138、drawer-bounds.ts:25。
- `W/` 共 4 处。home/Dashboard.tsx:97、launch/WorkbenchTourDialog.tsx:145、shell/AppShell.tsx:371、shell/ModuleRail.tsx:137。
- 插件共 15 处。automations/PlanDirectoryList.tsx:24、homecli/WorkspaceCanvas.tsx:330、homecli/workspace-inspector-layout.ts:54、ledger/LedgerChart.tsx:56、ledger/primitives.tsx:43、mail/MailPaneSeparator.tsx:18、mail/MailReaderContent.tsx:104、notes/WikiArticleView.tsx:109、ssh/ConnectionWorkspace.tsx:232、ssh/file-table-window.ts:127、tasks/TaskDetail.tsx:139、tasks/TaskGraphView.tsx:166,228,268、tasks/columns.ts:116。08:26 只把 workspace-inspector-layout 列在宽度项，不能漏掉观察器。

## 附录三 · 导出及脚本核对账

11 个 `plugins/<id>/package.json:6–16` 均有 `./engine`、`./manifest`、`./ui`、`./ui-meta`。下表写其余现有子路径，省略前导 `./`。迁移完成删所有 ui 系导出，保留仍有用途的非 UI 契约。检查每个导出的真实目标和最终可达依赖，不能机械把 shared 视为安全。

| 插件 | 其余 UI 入口 | 其余非 UI 入口 |
| --- | --- | --- |
| automations | ui-widget、ui-settings、ui-runtime、ui-schedule | shared |
| homecli | ui-widget、ui-settings | shared |
| ledger | ui-runtime | 无 |
| mail | ui-runtime | desktop-attachments |
| mcp | 无 | 无 |
| notes | ui-widget、ui-settings、ui-runtime | shared |
| safe | ui-settings | 无 |
| ssh | ui-widget、ui-settings、ui-runtime、ui-file-window、ui-desktop-windows | shared |
| tasks | ui-widget、ui-runtime、ui-dispatch | shared、home-widget |
| tools | 无 | 无 |
| versioning | ui-widget、ui-settings | shared |

**脚本分母**　以 `scripts/` 下的实际文件去重，不含测试、新文件和声明。11:14 的 6 个 lint 与 5 个 checker，加 11:15 的 10 个 mjs/ts 文件和 02:7 的 check-lint-rules，共 22。B08、B09 已证实至少另有 3 个，因此下限为 **25**。这里的“涉及”包含整合删除和原地更新。

| 动作 | 文件名及依据 |
| --- | --- |
| 迁完规则再删 6 个 | `lint-{scheduling,shared-layout,date-inputs,homecli-terminal,plugin-boundaries,ui-authors}.mjs`。`oxlint.json:2–8` 只列前五个，第六个由 `scripts/check-ui-authors.mjs:591` 拉起 |
| 整合后删 5 个 | `check-{ui-authors,css-layers,css-classes,css-ownership,css-duplicates}.mjs`。根 `package.json:8` 和 B09 的直接调用方同切 |
| 原清单的 11 个消费者 | `check-{lint-rules,plugin-manifests,type-project-coverage,ui-colors}.mjs`、`typecheck-supplemental.mjs`、`renderer-projection.mjs`、`workbench-theme-css.mjs`、`workbench-access-preloads.ts`、`workbench-vite-options.ts`、`pdfjs-viewer-assets.ts`、`ui-author-policy.mjs`。其中需退役者先搬完剩余责任 |
| 必补 3 个 | `check-ok-class-collisions.mjs:213`、`ok-patches.mjs:170`、`renderer-first-paint.ts:13`。另复核 `check-workspace-type-roots.mjs:17–23`、`ok-closure.mjs:121`、`check-homecli-terminal-boundary.mjs:32–65`、`visual.mjs:14–20` |
| 脚本外的消费关系 | 除 B09 外，`scripts/fixtures/ui-author.mjs:5`、`scripts/renderer-projection.test.mjs:44`、`scripts/check-type-project-coverage.test.mjs:39`、`scripts/typecheck-supplemental.test.mjs:51`、`apps/engine/test/write-boundaries.test.ts:20` 需要对照新边界。`scripts/check-source-size.test.mjs:33–38` 是合成的文件限值样例，不应将历史字样一律算活依赖 |

**零兼容复核**　D:3,122–126 已明确直接替换，原稿未要求生产双写、旧格式读取器或过渡开关。真正风险是仍存在的转导、未分配的旧 UI 树及测试、旧抑制名和把路径白名单当作永久许可。以 B03、B04、B08–B10 列出的生产和工具消费者全部可解析、旧包及旧出口无法再被导入、上游字节检查仍能抓篡改、正常业务与恢复路径可用作为切换完成依据。保留上游来源、历史验收和用户项目数据。不得为交付中间步骤增加兼容别名。
