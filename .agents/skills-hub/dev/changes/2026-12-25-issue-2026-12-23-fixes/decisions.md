# 决策记录：2026-12-23 实机反馈修复与体验优化

- **日期**：2026-12-25
- **对应 Change**：[brief.md](brief.md) · [spec.md](spec.md)

---

## 产品决策（已由用户确认）

### D1. 新建笔记默认「状态: 未完成」属性的适用范围（S5）

- **决定**：所有通过工作台或 `notes.create` 新建的普通笔记（空白笔记、速记、未显式定义 `状态` 字段的本地模板）默认包含 frontmatter 属性 `状态: 未完成`。若模板本身已显式定义了 `状态` 字段，则保留模板值不覆盖；日记（daily note）与外部导入已有文档保持原样不自动追加。
- **来源**：2026-12-25 用户明确确认（选项 A1）。
- **受影响模块**：`plugins/notes/src/engine/service.ts`、`plugins/notes/src/shared/templates.ts`（或模板渲染函数）。

### D2. 知识库新附件命名规则与历史附件策略（S7）

- **决定**：
  - 编辑器内粘贴或拖入产生的新附件（携带 `notePath`）默认命名为 `YYYYMMDD_<source_name>_<NN>.<ext>`：
    - `YYYYMMDD`：写入当日日期（基于资料库时区，未配置时回退本机日期）；
    - `<source_name>`：来源笔记的文件名主体（去除 `.md`/`.mdx` 扩展名并经安全文件名清洗与长度裁剪）；
    - `<NN>`：两位补零递增序号（`01`、`02`、…；超过 99 自然扩展为 `100`）；同内容复用去重逻辑保留。
  - 仅对新粘贴/拖入笔记的附件生效，**不批量重命名**资料库内既有历史附件。
  - 原笔记后续重命名时，**不联动重命名**已有附件。
- **来源**：2026-12-25 用户明确确认（选项 A2）。
- **受影响模块**：`plugins/notes/src/shared/attachments.ts`、`plugins/notes/src/engine/service.ts`、`plugins/notes/src/ui/documents/NoteEditorSurface.tsx`。

### D3. 复制笔记给外部 AI 工具的双模式交付（S7）

- **决定**：保留原有普通复制原文行为不变，同时提供两种 AI 专用复制动作：
  1. **复制给 AI（含绝对路径）**：将笔记正文及 frontmatter 中指向资料库本地附件/图片的相对路径（Markdown `![](...)`、`<img>`、`![[...]]`）改写为本机绝对路径后写入纯文本剪贴板，便于直接粘贴给 Codex / Claude Code / agy 等 CLI 类 AI 工具。
  2. **连带图片富文本复制**：生成包含内联图片（data URI）的富文本 HTML 以及纯文本 Markdown 回退，桌面端经 `window.huhuHost.copyRich` 写入系统剪贴板（`clipboard.write({ html, text })`），Web 端经 `navigator.clipboard.write([new ClipboardItem(...)])` 写入并在浏览器受限时明确回退提示，便于直接粘贴至网页/桌面端 AI 对话框。
- **来源**：2026-12-25 用户明确确认（选项 A3）。
- **受影响模块**：`plugins/notes/src/engine/`、`plugins/notes/src/ui/`、`apps/desktop/src/preload/index.ts`、`apps/desktop/src/main/index.ts`。

---

## 架构与工程决策（基于代码与实机取证）

### D4. 桌面端模块凭据存储升级为「单主包装密钥 (KEK) + 本地加密数据密钥文件 (DEK)」架构（S4）

- **背景与实证**：当前 `apps/engine/src/module-credential-host.ts` 的 `SystemCredentialProtection` 每创建一个模块凭据密钥就在 OS 凭据库新建一条独立 Generic Credential。实机检测 Windows Credential Manager 已有 470 条通用凭据，其中 436 条为 Huhu 写入，已打满 Windows Credential Locker 配额，导致 `CredWriteW` 稳定报错 `Windows error code 8 (ERROR_NOT_ENOUGH_MEMORY)`，使邮箱保存彻底不可用。
- **决定**：
  1. **主密钥封装（KEK/DEK）**：借鉴仓库现有 `apps/engine/src/server-credential-protection.ts` 的成熟模式，桌面端 `SystemCredentialProtection` 不再为每个 `keyId` 创建独立 OS 凭据条目，改为仅在系统凭据库（或 Windows DPAPI / macOS Keychain / Linux Secret Service）持有**单条固定设备主包装密钥**（如 `HUHU.Workbench.MasterKey.v2`），再通过 HKDF-SHA256 按 `keyId` 派生子包装密钥，用 AES-256-GCM + AAD 封装每个模块数据密钥并原子落盘至 `userData/module-credentials/wrapped-keys/` 下权限受限的私密文件。
  2. **兼容零负担与一次性自愈**：按根 `AGENTS.md` 直接替换旧实现、不写双写兼容分支；同时在 Windows 首次初始化主包装密钥若恰巧撞上历史遗留 `HUHU.Workbench.ModuleCredentials.v1` 占满 Windows CredManager 配额导致 `error code 8` 时，提供明确的回收/诊断机制（仅清理确定不再被当前本地活跃 Vault 使用的孤立旧 `HUHU.Workbench.ModuleCredentials.v1` 条目，或在错误中透传精确 OS 原因而非笼统吞掉），确保用户无需手工去控制面板删 436 条凭据即可立刻恢复保存邮箱！
  3. **测试隔离守护**：确保单测/E2E 绝不向真实系统 Windows Credential Manager 写入持久化测试凭据。
- **受影响模块**：`apps/engine/src/module-credential-host.ts`、`packages/kernel/src/credentials/protection.ts`、`plugins/mail/src/engine/account-setup.ts`。

### D5. 解除 `core.css` 对 `.ok-root` 内部表单控件的跨层污染（S5）

- **背景与实证**：`packages/ui/src/styles/components/core.css:37` 处于 `@layer components`（优先级高于 OK 编辑器的 `@layer vendor.ok-utilities`），裸选择器 `input:where(:not(...))` 强制施加 `width: 100%; border: 1px solid var(--line-strong); padding: 4px 9px; min-height: var(--field-h);`，直接碾压了 `AddPropertyNameField` 的 `w-32 h-7 border-transparent`，引发属性行严重撑爆与按钮重叠。
- **决定**：在 `packages/ui/src/styles/components/core.css` 中将针对原生表单元素（`input`、`textarea`、`select`、`button`）的通用规则限定为排除 `.ok-root` 子树（如 `:not(.ok-root *)` 或等效低侵入作用域），并在 `FrontmatterRow.tsx` / `AddPropertyNameField.tsx` 同步核对窄容器 `@container/prow` 折行与按钮 `shrink-0`，彻底根除层间样式污染且通过 `scripts/check-ok-class-collisions.mjs` 与 `pnpm build` 校验。

### D6. `homecli` 终端防抖动全面复刻适配 Orca ConPTY / DEC 2026 / StableCellFit / WebGL 方案（S8）

- **背景与实证**：高帧率录屏显示 Windows 下运行 `pi` 等现代 TUI 时，终端底栏出现 100–300ms 高频半帧撕裂与跳动。对比 `temp/sources/orca` 固定提交 `f4cacbba06cf64c1c922c9570756f008156562b0`，确认 Huhu `TerminalView.tsx` 缺失四大关键能力：DEC Mode 2026 同步帧聚合、`windowsPty` ConPTY 选项、`StableCellFitAddon` + 无变化跳过 fit、以及 WebGL 渲染加速与 xterm 6 DOM 覆盖样式。
- **决定**：按 `dev-huhu-mode` 复用优先原则，直接参考/移植 `temp/sources/orca` (`f4cacbba06cf64c1c922c9570756f008156562b0`) 对应模块到 `packages/ui/src/components/`（按 Huhu 命名规范），一次性消除 Windows ConPTY 与 AI CLI TUI 抖动，同时保持纯 Web 浏览器回退与低内存降级策略。

### D7. 账本账单导入统一按文件魔数与内容特征自动识别，并全面补齐微信 CSV、支付宝新旧版 CSV/XLSX 与开放引导（S9）

- **背景与实证**：经核查 `plugins/ledger/src/engine/import-parsers.ts` 与 `ImportWizard.tsx`，后端已有基础 `alipay`/`jd`/`wechat`/`csv` 解析，但写死了 `wechat` 仅接受 `.xlsx`（拒收微信 `.csv`），缺少 UTF-8 BOM 剥离与 `GB18030` 解码回退、缺少支付宝旧版 16 列 CSV 列名映射、缺少复合支付方式与完整中性转账/退款规则，且向导首屏未明示支持微信/支付宝账单导致用户误认为未实现。
- **决定**：
  1. **格式与来源解耦**：`wechat` 与 `alipay` 均同时支持 `.csv` 与 `.xlsx`，后端依据二进制 ZIP 魔数（`PK\x03\x04` + `xl/workbook.xml`）自动选择 XLSX 或文本解析，不再按扩展名硬限制。
  2. **编码与表头全面覆盖**：文本解析链升级为 `UTF-8`（自动剥离 `\uFEFF` BOM）→ `GB18030`（覆盖 GBK/GB2312 及扩展汉字）；补齐支付宝 12 列 App 新版与 16 列网页旧版列名、微信 11 列 CSV/XLSX、中性交易（零钱通、信用卡还款、花呗还款、余额宝/余利宝存取、全额退款）及复合支付方式清洗；若用户误上传未解压的 `.zip` 加密压缩包，立刻返回明确解压指引。
  3. **向导开放与批量映射**：在步骤 1 首屏显性展示支持平台胶囊、拖拽上传区、自动识别回执、导出步骤折叠指引与标准 CSV 示例模板下载；在步骤 2 增加状态筛选与未匹配账户一键批量映射条。
- **受影响模块**：`plugins/ledger/src/shared/imports.ts`、`plugins/ledger/src/engine/import-parsers.ts`、`plugins/ledger/src/engine/imports.ts`、`plugins/ledger/src/ui/ImportWizard.tsx`、`plugins/ledger/src/ui/Backups.tsx`、`plugins/ledger/src/ui/ledger.css`。

### D8. 远程连接 (SSH) 左侧主机目录栏按 Orca 树形层次与整行悬浮操作重设计（S10）

- **背景与实证**：`HostSidebar.tsx` 分组头使用 `aria-expanded` 误触发 `btn.css` 全局 `--selection` 暖红选中态；同一主机在 `最近` 和 `未分组` 同时标 `aria-current="true"`；行内右侧隐藏的 `Play` 按钮仍占 28px 导致选中块右侧锯齿缺口；`name === host` 时重复打印 IP 且缺少专业主机/分组图标与展收动效。
- **决定**：
  1. **语义与层级分离**：分组头改用树折叠按钮（`ChevronRight` 平滑旋转 90° + `Folder`/`FolderOpen` + 右对齐计数徽标），严禁在展开态渲染 `--selection` 选中底色；子列表配缩进与细引导线，采用 `grid-template-rows: 0fr -> 1fr` 平滑展收（降动效瞬时切换）。
  2. **去重高亮与通栏悬浮操作**：选中态统一施加于整行 `.ssh-host-row`（100% 宽度 + 左侧 2.5px `--accent-strong` 指示条），唯一主选中落于主目录树（主机总数 ≤ 3 时不重复渲染与分组完全重合的「最近」区，或「最近」区仅作轻量快捷入口不与主树双高亮）；行尾 `Play`/`Ellipsis` 悬浮叠层呈现（悬停、键盘聚焦与 `@media (hover: none)` 触控设备可见），消除 28px 右侧缺口。
  3. **信息与图标提纯**：每台主机配 24×24 柔底图标胶囊（`Server` / `Terminal`）+ 右下角带描边连接状态圆点（连接中脉冲）；副行智能去重显示 `user@host:port`（绝不重复打印相同 IP）；底部引擎状态条收敛为单行紧凑底栏。
- **受影响模块**：`plugins/ssh/src/ui/HostSidebar.tsx`、`plugins/ssh/src/ui/SshModule.tsx`、`plugins/ssh/src/ui/workbench.css`。

### D9. 全工作台统一左侧二级导航收起/展开按钮空间对应规范（S11）

- **背景与实证**：2026-12-25 用户明确指出：位于右侧的按钮应只控制右侧面板，控制左侧二级导航栏的收起按钮应统一放置在左侧二级导航栏顶部右侧（红框内的黄框位置）。经全仓核查，`AppShell.tsx` 将 `nav: "shell"` 模块（账本/设置/健康中心）的 `收起导航` 误放进宽屏顶栏最右侧的 `.hu-breadcrumb-bar`，而知识库、SSH、HomeCLI、任务、自动化、邮件、版本历史、插件中心 8 个自管侧栏模块各自为战、有的甚至无法在宽屏收起。
- **决定**：
  1. **严格空间对应原则**：
     - **展开态**：全系统所有左侧二级导航栏均在自身顶部标题栏最右端放置统一的 `PanelLeftClose` 收起按钮（`aria-label="收起导航"` / 模块具体名）。顶栏最右侧（`.hu-breadcrumb-bar` 宽屏内联区）**彻底移除**左侧导航开关，右侧按钮仅服务于右侧面板（`PanelRight` / `PanelRightClose`）与全局工具（专注模式、`+`、主题切换）。
     - **收起态**：左侧二级导航收起后，在紧邻左侧边线的主内容区首行**最左端**（与原收起按钮同一水平高度）出现统一的 `PanelLeftOpen` 展开按钮，点击即刻恢复侧栏并归还焦点。
     - **窄屏（`<= 820px`）**：保留位于顶部左侧的抽屉打开触发器（`PanelLeftOpen`，`data-testid="section-nav-button"`），行为与可访问名称保持一致。
  2. **共享原语与壳层协同**：
     - 在 `@huhu/ui` 提供共享的 `<SidebarToggleButton>`（统一 `PanelLeftClose` / `PanelLeftOpen` 图标、尺寸、按压反馈与 tooltip）及壳层 `ShellSidebarContext`（使 `PageLayout` 在 `nav: "shell"` 侧栏收起时自动在其页头最左端挂载 `data-testid="section-nav-button"` 展开按钮，兜底非 `PageLayout` 页面由 `AppShell` 在主区左上角挂出，确保全部既有 16 处 `section-nav-button` 测试契约与焦点归还零断裂）。
     - 全量覆盖 `nav: "shell"`（账本、设置、健康中心）与 8 个自管左侧二级栏模块（知识库、远程连接、HomeCLI、任务、自动化、邮件、版本历史、插件中心）。
- **受影响模块**：`packages/ui/src/components/`、`packages/workbench/src/shell/AppShell.tsx`、`packages/workbench/src/shell/shell.css`、`packages/ui/src/components/PageLayout.tsx`（或等效布局组件）、以及 `plugins/{notes,ssh,homecli,tasks,automations,mail,versioning}`、`packages/workbench/src/plugins/PluginCenterModule.tsx`。
