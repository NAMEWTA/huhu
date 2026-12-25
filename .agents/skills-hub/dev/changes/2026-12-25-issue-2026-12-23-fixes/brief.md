# 需求简报：2026-12-23 实机反馈修复与体验优化（含 homecli 抖动、账单导入、SSH 侧栏与全局导航统一）

## 用户目标

基于用户 2026-12-23 实机使用 Huhu 工作台整理的 8 张批注截图（`2026-12-23-ISSUE`）以及 2026-12-25 追加提交的 `homecli` 终端录屏与 3 张新实机批注截图，彻底修复 3 项高优严重缺陷（多行标签页顶栏异常空白、Windows 邮箱凭据保存失败、`homecli` 新建 AI CLI/终端严重抖动）并全面精修与补齐 8 项界面、能力与工作流体验（网页与远程访问设置、MCP 管理页面、知识库笔记属性、账本近六个月收支趋势 BI 可视化、知识库附件管理与外部 AI 复制、账本微信/支付宝等主流账单 CSV/XLSX 导入完善与开放、远程连接左侧主机目录栏重设计、全系统二级导航栏收起/展开按钮位置统一）。

按 `dev-huhu-mode` 新实机反馈单开 Change，要求所有规格、设计、任务票据与交互原型达到可直接交付独立实施、审查与验收的完整标准（本阶段仅交付文档、计划、票据与原型，暂不改产品代码）。

## 来源与已有决定

全部 12 份用户原始附件均已完整留存于本 Change 的 `source/` 目录：

| 编号 | 源附件 | 日期 | 用户批注 / 现象摘要 | 严重度 / 类型 |
| --- | --- | --- | --- | --- |
| S1 | [image-13.jpg](source/image-13.jpg)、[image-14.jpg](source/image-14.jpg) | 2026-12-23 | 多行标签页开启时主工作台顶栏下方多出一整条空白栏，并将明亮/暗色切换、`+` 等按钮挤至第二行；期望与单行一致，仅知识库文档标签区向下折行。 | P1 布局缺陷 |
| S2 | [image-15.png](source/image-15.png) | 2026-12-23 | `设置 -> 网页与远程访问` 监听地址下拉只能选 `127.0.0.1` 缺少局域网选项；没必要折叠“高级选项”应直接展开并尽量一行排布，消除右侧大片红框空白，并整理下方地址区。 | P1 功能 + UI 精修 |
| S3 | [image-16.png](source/image-16.png) | 2026-12-23 | `MCP 管理` 页面中的 `Vault SSH 配置管理权`、`各主体的实际权限`、`外部 MCP 服务` 与底部说明条组件和视觉粗糙，明确要求结合 `dev-ui-design` 与 `dev-ui-motion` 精修。 | P1 UI/UX 精修 |
| S4 | [image-17.png](source/image-17.png) | 2026-12-23 | `邮件 -> 添加邮箱` 步骤 3/3 已提示“IMAP 连接成功。”并勾选 `INBOX`，点击“保存邮箱”报错：`保存邮箱失败，请检查本机凭据存储后重试。` | **P0 严重缺陷** |
| S5 | [image-18.png](source/image-18.png) | 2026-12-23 | ① 笔记属性新建行 UI 严重错位、无自适应、输入框过长且与右侧 `空`/`添加` 按钮重叠挤压；② 新建笔记必须拥有 `状态` 属性，默认值为 `未完成`。 | P1 严重样式缺陷 + 新能力 |
| S6 | [image-19.png](source/image-19.png) | 2026-12-23 | `账本 -> 总览 -> 近六个月收支趋势 · CNY` 的 `月度趋势数据` 表格列对齐怪异且“太 AI”，需优化对齐并参考 BI 报表可视化做得优雅好看。 | P1 BI 可视化优化 |
| S7 | [image-20.jpg](source/image-20.jpg) | 2026-12-23 | 附件命名改为 `YYYYMMDD_<source_name>_<序号>`；需能查看 `attachments/` 下附件被哪些笔记引用；需方便将含截图/附件的笔记直接复制给外部 AI 工具（同步截图或转本机绝对路径）。 | P1 工作流新能力 |
| S8 | [homecli-terminal-jitter.mp4](source/homecli-terminal-jitter.mp4) | 2026-12-25 | **`homecli` 新建 AI CLI（如 Pi）或终端出现严重画面抖动**：10 FPS 逐帧核验显示静止状态下底部输入框横线、光标及两行底栏（工作目录、`0.0%/262k`、模型名）以 100–300ms 周期高频撕裂闪现、消失与错位（如 `00:03.200` 拍到清晰半帧撕裂态）。 | **P0 严重缺陷** |
| S9 | [image-21-ledger-bill-import.png](source/image-21-ledger-bill-import.png) | 2026-12-25 | `账本 -> 流水 -> 导入账单`：询问是否已支持微信/支付宝等 CSV 账单格式，要求参考 GitHub 开源记账软件的解析格式与实现，缺失则补全、已有则充分开放与显性引导（先产出完整文档/规格/原型，暂不改代码）。 | P1 能力补全 + 开放引导 |
| S10 | [image-22-ssh-sidebar-layout.png](source/image-22-ssh-sidebar-layout.png) | 2026-12-25 | `远程连接` 左侧主机目录栏布局难看（三块暖红条黏连、右边缘锯齿缺口、重复显示主机 IP、缺清晰主机/分组图标与展收动效），要求深入梳理专业 SSH 侧栏布局、Icon 与微动效展示。 | P1 UI/UX 与微动效重设计 |
| S11 | [image-23-global-nav-collapse.png](source/image-23-global-nav-collapse.png) | 2026-12-25 | **整个项目系统二级导航栏收起/展开图标位置统一**：目前 `收起导航` 错放在顶栏最右侧；放到右边的按钮只应控制右侧面板，控制左侧二级导航栏的按钮应统一放到左侧二级栏顶部右侧（截图红框内的黄框位置），全系统所有模块保持一致。 | P1 全工作台壳层与模块交互统一 |

- 正式行为规格：[spec.md](spec.md)
- UI/UX 与微动效设计文档：[design.md](design.md)
- 产品与架构决策记录：[decisions.md](decisions.md)
- 实施计划与 11 张票据：[plan.md](plan.md)
- 可交互确认原型：[prototype/index.html](prototype/index.html)（v4 1:1 真实工作台全场景复刻，确认状态见 [prototype-review.md](prototype-review.md)）

## 当前事实（源码与实机逐项核实）

11 项议题全部已完成代码级/运行级根因定位：

1. **S1 多行标签页顶栏空白行**（`packages/workbench/src/shell/AppShell.tsx:474-478`、`packages/workbench/src/shell/shell.css:876-935`）：
   - `compactHeader` 判断条件包含 `s.tabLayout === "single"`；当 `tabLayout === "multi"` 时 `data-inline-status` 属性被移除，`.hu-breadcrumb-bar` 脱离顶栏第 1 行第 2 列（`grid-area: 1 / 2`）回落到独立第 2 行（`grid-area: 2 / 1 / 3 / -1`），在主工作台标签栏下方挤出一整条空白栏。
2. **S2 网页与远程访问监听地址与布局**（`packages/workbench/src/settings/HostAccessPage.tsx:164-246`、`packages/workbench/src/settings/host-access.css`、`packages/kernel/src/server/web-listener.ts:81-118`）：
   - 监听地址使用原生 `<input list="host-listeners" value={bind} />`，浏览器在输入框非空（默认 `"127.0.0.1"`）时自动按当前值过滤 `<datalist>`，导致下拉菜单仅显示 `127.0.0.1`，隐藏了 `0.0.0.0`、`::1`、`::`；同时后端 `host.status` 未暴露本机可选局域网网卡 IP 供下拉直选（`WebListener` 已有 `networkInterfaces` 仅在运行后构造访问地址）。
   - `外部访问域名（HTTPS，可选）` 折叠在 `<Disclosure label="高级选项">`，且表单网格受限于内容排布导致右侧大面积空白。
3. **S3 MCP 管理页面 UI/UX**（`packages/workbench/src/gateway/SshHostGrants.tsx:329-410`、`plugins/mcp/src/ui/McpSourcesPanel.tsx:517-575`、`packages/workbench/src/gateway/GatewayModule.tsx`）：
   - `SshHostGrants` 卡片将标题、描述、`授予管理权` 按钮、空态文字、`<h4>各主体的实际权限</h4>` 与 `DataTable` 直接平铺堆叠，缺少规范头部对齐（`.hu-card-head`）、语义 `Badge`、分区间距与紧凑空态；`McpSourcesPanel` 按钮主次层级与底部安全说明条视觉割裂。
4. **S4 邮件模块添加邮箱凭据保存失败（已在本机 Windows 实测复现！）**（`apps/engine/src/module-credential-host.ts:12-55`、`packages/kernel/src/credentials/versions.ts:154-195`、`plugins/mail/src/engine/account-setup.ts:291`）：
   - `LocalVersions.createKey()` 每次写入/轮换都会为 `huhu/credentials/v1/<64位scope>/<36位uuid>` 调用 `SystemCredentialProtection.create()`，通过 `@napi-rs/keyring` 直接在 Windows Credential Manager 创建一条**独立 Generic Credential**。
   - **实机诊断证据**：本机 `cmdkey /list` 显示共有 **470 条**通用凭据，其中 **436 条（92.8%）由 Huhu 写入**，已触达 Windows Credential Locker 配额硬上限；现场调用 `@napi-rs/keyring` 的 `setSecret`/`setPassword` 100% 抛出 **`Platform failure: Windows error code 8` (`ERROR_NOT_ENOUGH_MEMORY`)**。
   - `module-credential-host.ts:44` 将所有异常静默吞为 `LocalProtectionError("unavailable")`，`account-setup.ts:291` 进一步包装为模糊提示“保存邮箱失败，请检查本机凭据存储后重试。”。
   - 项目服务端 `apps/engine/src/server-credential-protection.ts` 已有成熟的 **主密钥（KEK）+ AES-256-GCM 封装本地数据密钥文件（DEK）** 架构可供复刻。
5. **S5 笔记属性新建行错位 & 默认「状态: 未完成」**（`packages/ui/src/styles/components/core.css:37-47`、`packages/editor/src/vendor/open-knowledge/app/src/components/FrontmatterRow.tsx:498-580`、`AddPropertyNameField.tsx:130`、`plugins/notes/src/engine/service.ts:355-378`）：
   - **样式层越权污染根因**：全局样式层序为 `@layer theme, tokens, base, vendor, components, shell, modules;`。`core.css:37` 处于 `@layer components`（优先级高于 `@layer vendor.ok-utilities`），对裸选择器 `input:where(:not(...))` 设置了 `width: 100%; border: 1px solid var(--line-strong); min-height: var(--field-h); padding: 4px 9px;`，**直接碾压**了 `.ok-root` 内 `AddPropertyNameField` 的 `w-32 h-7 border-transparent` 工具类，导致属性名输入框撑满整行、把右侧 `flex-1` 值控件挤出滚动条并与 `添加` 按钮重叠。
   - `notes.create` 走 `renderTemplate(template, base)`，当前空白模板不含 `状态: 未完成` frontmatter。
6. **S6 账本总览 · 近六个月收支趋势**（`plugins/ledger/src/ui/ReportCharts.tsx:343-398`、`plugins/ledger/src/ui/ledger.css:507-510`、`plugins/ledger/src/ui/report-chart-options.ts`）：
   - `ReportCharts.tsx:346` 写死 `active.length > 1` 才渲染 `<LedgerChart>`；当近六个月仅有 1 个月有数据（如截图 `2026-12`）时图表完全消失，只剩纯文本和折叠表。
   - `ledger.css:507-510` 仅对 `.ledger-chart-table td` 设 `text-align: end`，而 `thead th` 仍默认左对齐，且 `tbody th[scope="row"]` 沿用了表头灰底，造成列对齐错位与视觉割裂。
7. **S7 知识库附件命名、反链与复制给外部 AI**（`plugins/notes/src/shared/attachments.ts`、`plugins/notes/src/engine/service.ts:381-415`、`plugins/notes/src/engine/archives/service.ts:211`、`apps/desktop/src/preload/index.ts`）：
   - `notes.attach` 当前直接保留原名（如 `image.png`）并按 `名-1.ext` 去重；底层索引已具备 `this.d.index.backlinksTo(notes, assets)` 可直接复用于任意附件的反向引用查询；`window.huhuHost` 当前仅有 `copyText` 尚无富文本 HTML+Text 剪贴板写入接口。
8. **S8 `homecli` 新建 AI CLI 或终端严重抖动**（`packages/ui/src/components/TerminalView.tsx`、`packages/ui/package.json`、`packages/ui/src/styles/base.css`、`plugins/homecli/src/engine/terminal-bridge.ts`；对照 `temp/sources/orca` 固定提交 `f4cacbba06cf64c1c922c9570756f008156562b0`）：
   - **缺失 DEC Mode 2026 同步输出（`\x1b[?2026h` / `\x1b[?2026l`）跨分片帧聚合与防撕裂调度**：`TerminalView.tsx:459` 将每个 WebSocket chunk 直接裸写进 `term.write(bytes)`，未合并 ConPTY 拆分的同步帧、未剥离 ConPTY 瞬态光标显示序列，导致 Pi/Codex/Claude 等 TUI 每次重绘底栏时呈现严重半帧撕裂与高频闪动（视频 `00:03.200` 实锤）。
   - **缺失 `windowsPty: { backend: 'conpty', buildNumber }` 配置**：`TerminalView.tsx:240` 创建 `new Terminal(...)` 未声明 Windows ConPTY 选项，导致 xterm 6 在 Windows 下换行和行定位漂移。
   - **缺失 WebGL 渲染加速（`@xterm/addon-webgl`）、`StableCellFitAddon`、亚像素无变化跳过以及 xterm 6 滚动条/隐藏 textarea 覆盖样式**：DOM 渲染器在 TUI 频繁重绘时闪烁严重；`ResizeObserver` / `displayOptions` 每次直接调用 `fit.fit()` 引发反复重绘与 PTY resize 竞争；缺少 `.xterm-viewport` 原生滚动条屏蔽和 `.xterm-helper-textarea { caret-color: transparent }` 导致 Windows 残影光标与宽度抖动。
9. **S9 账本 · 微信 / 支付宝等账单 CSV/XLSX 导入现状与实质缺口**（`plugins/ledger/src/engine/import-parsers.ts`、`plugins/ledger/src/engine/imports.ts`、`plugins/ledger/src/ui/ImportWizard.tsx`、`plugins/ledger/src/ui/Backups.tsx`）：
   - **现状结论**：Huhu 后端**已有基础账单导入引擎**（`alipay` CSV、`jd` CSV、`wechat` XLSX、`csv` 通用 CSV），但存在 **3 项实质解析缺口 + 1 项严重发现性缺口**：
     1. **微信 CSV 完全不支持**：`import-parsers.ts:242` 写死 `source === "wechat"` 只走 `wechatRows(bytes)`（ZIP/XLSX 校验），`ImportWizard.tsx:51` 也仅把 `.xlsx` 识别为微信；传入微信 `.csv`（UTF-8 BOM + 16 行元数据头 + 11 列标准表头）会被误判为通用 CSV 或直接报 `微信 XLSX 已加密、损坏或超出体积上限`；
     2. **支付宝旧版/新版 CSV 与编码边界缺口**：`textCsv()` 未剥离 UTF-8 BOM (`\uFEFF`) 且缺少 `GB18030` 解码回退；缺少支付宝传统 16 列 CSV 的 `付款时间`/`交易创建时间`/`商品名称`/`交易号` 列名映射；缺少支付宝复合支付方式（如 `招商银行储蓄卡(1234)&红包`）清洗、微信中性交易（`转入零钱通`/`零钱通转出`/`信用卡还款`/`已全额退款`）以及微信/支付宝加密 `.zip` 邮件附件的明确解压引导；
     3. **UI 发现性与批量体验不足**：`ImportWizard.tsx` 步骤 1 在选文件前不展示支持的账单来源（微信 CSV/XLSX、支付宝 CSV/XLSX、京东 CSV、通用/银行 CSV），无导出指引与模板下载，步骤 2 缺少按状态筛选与未匹配账户的一键批量映射。
   - **GitHub 开源参考**：对照 `mayswind/ezbookkeeping`、`deb-sig/double-entry-generator`、`Sitoi/wechat-alipay-merge`、`yann0917/alipay-wechat-merge` 等成熟实现沉淀完整格式兼容与状态映射方案。
10. **S10 远程连接 (SSH) 左侧主机目录栏布局与样式缺陷**（`plugins/ssh/src/ui/HostSidebar.tsx:168-265`、`plugins/ssh/src/ui/workbench.css:73-170`、`packages/ui/src/styles/components/btn.css:88-94`）：
    - **分组头误亮红底**：`HostSidebar.tsx:249` 分组折叠按钮设 `aria-expanded={expanded}`，命中 `btn.css:88-94` 全局规则 `:is([aria-pressed="true"], [aria-expanded="true"]) { background: var(--selection); color: var(--accent-text); }`，把展开态 `未分组` 整条染成选中态暖陶土红；
    - **同一主机双处重复高亮**：`172.16.105.8` 同时出现在 `最近` 与 `未分组` 且均带 `aria-current="true"`，造成 3 条暖红块上下黏连；
    - **右边缘锯齿缺口**：`.ssh-host-row` 内 `<Button>` 与右侧 `IconButton (Play)` 水平并排，隐藏态 `Play` 仍占 28px 宽，导致选中背景右侧缺口 28px、与上方 `未分组` 满宽形成锯齿错位；
    - **信息重复与缺图标/微动效**：当 `host.name === host.host` 时两行重复打印相同 IP（未展示 `user@host:port`）；缺少服务器/文件夹/状态角标语义图标与平滑分组展开过渡；底栏 4 项状态零散折成两行。
11. **S11 全工作台左侧二级导航栏收起/展开位置错位与碎片化**（`packages/workbench/src/shell/AppShell.tsx:769-862`、`packages/workbench/src/shell/shell.css:876-935`、`plugins/notes/src/ui/NoteExplorer.tsx`、`plugins/ssh/src/ui/SshModule.tsx`、`plugins/homecli/src/ui/HomecliModule.tsx`、`plugins/tasks/src/ui/TasksModule.tsx`、`plugins/automations/src/ui/AutomationsModule.tsx`、`plugins/mail/src/ui/MailModule.tsx`、`plugins/versioning/src/ui/VersioningModule.tsx`、`packages/workbench/src/plugins/PluginCenterModule.tsx`）：
    - `AppShell.tsx:769-785` 将 `nav: "shell"` 模块（`账本`、`设置`、`健康中心`）的 `section-nav-button`（`收起导航`）放在 `.hu-breadcrumb-bar`——在宽屏 `data-inline-status` 模式下它位于**顶栏最右侧**，与被控制的**最左侧红色二级导航栏**空间彻底割裂，而 `.hu-nav-heading` 右侧（用户标注黄框）却空置；
    - 自管左侧栏的 8 个模块各自为战：`notes` / `automations` / `mail` / `versioning` / `plugins` 宽屏根本没有收起按钮，`ssh` 仅在活跃终端会话栏可收起，`homecli` / `tasks` 放在中间主区而非左侧栏标题行右上角；唯有右侧辅助面板（知识库检视器、HomeCLI 工具栏、SSH SFTP/监控）用 `PanelRight` 留在右侧。

## 范围与非目标

- **范围**：覆盖 S1–S11 全部引擎、桌面宿主、Web 宿主、共享 UI、工作台壳层、编辑器隔离、插件与自动化回归测试。
- **工程红线**：
  - 严格执行根 `AGENTS.md` 零兼容原则：直接替换旧实现，不保留旧开关或双写逻辑；但**严禁破坏或批量改动用户已有资料库里的历史笔记、历史附件与既有账本流水**。
  - 前端均按 `Modern Web Guidance` 与 `design-system.md` 设计，通过 `node scripts/check-ui-authors.mjs` 与桌面构建 OK 样式碰撞检查。
  - 复用优先：S4 借鉴 `ServerCredentialProtection` KEK/DEK 架构；S7 复用 `index.backlinksTo`；S8 直接复刻适配 `temp/sources/orca`（提交 `f4cacbba06cf64c1c922c9570756f008156562b0`）；S9 增强现有 `plugins/ledger/src/engine/import-parsers.ts` 并借鉴 `ezbookkeeping` / `double-entry-generator` 格式规则；S10 参照 `orca` `FileExplorerRow.tsx` 树行规范与 `dev-ui-motion`；S11 抽象 `@huhu/ui` 共享侧栏开关原语统一壳层与全部插件模块。
- **非目标**：
  - 不对已有历史附件批量自动改名；原笔记重命名时不联动改名旧附件。
  - 不内置破解微信/支付宝加密 ZIP 压缩包密码（仅明确识别 `.zip` 并提示用户先使用官方 6 位密码解压）。
  - 不涉及截图内嵌套的 2026-11-12 旧笔记正文里提到的“任务/自动化架构构想”。

## 成功条件

全部 11 项均定义于 [spec.md](spec.md) 的 AC1.1–AC11.4，须在对应单元、集成、E2E 与实机/视觉对照验收中逐项取得真实证据。

## 待决问题

- 无阻塞性产品歧义：产品决定（D1–D3）与架构/交互决定（D4–D9）已完整定稿；当前交互原型升级至 `v4`（1:1 真实工作台全场景复刻，覆盖 S1/S2/S3/S5/S6/S7/S9/S10/S11），待用户在浏览器走查确认 [prototype/index.html](prototype/index.html) 后按授权进入编码实施。
