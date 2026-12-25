# 需求简报：2026-12-23 实机反馈修复与体验优化（含 homecli 终端抖动修复）

## 用户目标

基于用户 2026-12-23 实机使用 Huhu 工作台整理的 8 张批注截图（`2026-12-23-ISSUE`）以及 2026-12-25 追加提交的 `homecli` 终端实机录屏，彻底修复 3 项高优严重缺陷（多行标签页顶栏异常空白、Windows 邮箱凭据保存失败、`homecli` 新建 AI CLI/终端严重抖动）并全面精修 5 项界面与工作流体验（网页与远程访问设置、MCP 管理页面、知识库笔记属性、账本近六个月收支趋势 BI 可视化、知识库附件管理与外部 AI 复制工作流）。

按 `dev-huhu-mode` 新实机反馈单开 Change，要求所有规格、设计、任务票据与交互原型达到可直接交付独立实施、审查与验收的完整标准。

## 来源与已有决定

全部 9 份用户原始附件均已完整留存于本 Change 的 `source/` 目录：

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

- 正式行为规格：[spec.md](spec.md)
- UI/UX 与微动效设计文档：[design.md](design.md)
- 产品与架构决策记录：[decisions.md](decisions.md)
- 实施计划与 8 张票据：[plan.md](plan.md)
- 可交互确认原型：[prototype/index.html](prototype/index.html)（确认状态见 [prototype-review.md](prototype-review.md)）

## 当前事实（源码与实机逐项核实）

8 项议题全部已完成代码级/运行级根因定位：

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

## 范围与非目标

- **范围**：覆盖 S1–S8 全部引擎、桌面宿主、Web 宿主、共享 UI、编辑器隔离、插件与自动化回归测试。
- **工程红线**：
  - 严格执行根 `AGENTS.md` 零兼容原则：直接替换旧实现，不保留旧开关或双写逻辑；但**严禁破坏或批量改动用户已有资料库里的历史笔记与历史附件**。
  - 前端均按 `Modern Web Guidance` 与 `design-system.md` 设计，通过 `node scripts/check-ui-authors.mjs` 与桌面构建 OK 样式碰撞检查。
  - 复用优先：S4 借鉴 `ServerCredentialProtection` KEK/DEK 架构；S7 复用 `index.backlinksTo`；S8 直接复刻适配 `temp/sources/orca`（提交 `f4cacbba06cf64c1c922c9570756f008156562b0`）经过验证的 ConPTY/DEC 2026/StableCellFit/WebGL/xterm 6 覆盖方案。
- **非目标**：
  - 不对已有历史附件批量自动改名；原笔记重命名时不联动改名旧附件。
  - 不涉及截图内嵌套的 2026-11-12 旧笔记正文里提到的“任务/自动化架构构想”。

## 成功条件

全部 8 项均定义于 [spec.md](spec.md) 的 AC1.1–AC8.4，须在对应单元、集成、E2E 与实机/视觉对照验收中逐项取得真实证据。

## 待决问题

- 无未决项：产品取舍（D1–D3）与架构决策（D4–D6）已定稿；用户已于 2026-12-25 确认本 Change 与交互原型 [prototype/index.html](prototype/index.html)（v2），当前等待用户进一步授权启动各切片实施。
