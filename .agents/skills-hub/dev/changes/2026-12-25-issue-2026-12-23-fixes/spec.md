# 行为规格：2026-12-23 实机反馈修复与体验优化（含 homecli 终端抖动修复）

- **Change 目录**：`.agents/skills-hub/dev/changes/2026-12-25-issue-2026-12-23-fixes/`
- **需求简报**：[brief.md](brief.md)
- **决策记录**：[decisions.md](decisions.md)
- **UI/UX 与微动效设计**：[design.md](design.md)
- **实施计划**：[plan.md](plan.md)
- **交互确认原型**：[prototype/index.html](prototype/index.html)（v3 真实工作台布局复刻，SHA-256 `d841f34c...`，确认状态见 [prototype-review.md](prototype-review.md)）

---

## 1. 概述与全局不变量

本规格定义 8 个独立垂直切片（**S1–S8**）的完整行为契约、接口语义、边界条件与可观察验收标准。

**全局不变量**：
1. **直接替换旧实现、保留现有能力**：不留旧开关、双写或过渡分支；所有既有功能（开启/关闭、授权/撤销、下钻、编辑保存、终端输入控制）必须完整保留并经实测回读。
2. **保护用户既有资料库资产**：不自动批量改名或修改用户已有笔记、历史附件与外部系统凭据。
3. **双宿主与四主题兼容**：共享前端须在 Electron 桌面与独立浏览器均可运行，四套主题（Claude / Apple / Notion / Vercel）浅深模式及三档密度、窄屏、键盘和 `prefers-reduced-motion` 下均可用。

---

## 2. 分切片行为契约

### S1. 知识库多行标签页顶栏布局修复

- **来源**：[image-13.jpg](source/image-13.jpg)、[image-14.jpg](source/image-14.jpg)
- **现状证据**：`packages/workbench/src/shell/AppShell.tsx`（`compactHeader` 限定了 `s.tabLayout === "single"`）、`packages/workbench/src/shell/shell.css`（`.shell-module-area[data-inline-status]`）。
- **目标行为**：
  1. 当桌面宽屏（`width > 820px` 且非粗指针、非触摸密度）、功能栏可见、引擎就绪且当前激活模块在主工作台标签栏中时，无论 `s.tabLayout` 是 `"single"` 还是 `"multi"`，`compactHeader` 均保持 `true`（`data-inline-status` 保持设置）。
  2. `.hu-breadcrumb-bar`（专注模式、`+` 快捷新建、主题切换等 `statusSlot`）始终内联固定在主工作台顶栏第 1 行右侧（`grid-area: 1 / 2; align-self: start;`），绝不在主标签栏下方渲染独立空白行。
  3. 开启多行标签页仅使知识库文档标签条（`DocumentTabs`）向下多行折行，顶部主工作台区域结构与单行模式保持一致。
  4. 窄屏（`<= 820px`）和触摸模式下的响应式下拉与导航抽屉行为保持不变。
- **验收标准**：
  - **AC1.1**：宽屏开启多行标签页并打开 6+ 篇知识库文档，主工作台标签栏与文档标签栏之间无额外空白行；专注模式、`+` 与主题按钮位于顶栏右侧（与单行模式纵坐标一致）。
  - **AC1.2**：在单行与多行模式间切换时，顶栏高度不变、右侧控件不位移；窄屏（`<= 820px`）仍可正常通过下拉切换标签。

---

### S2. 设置 · 网页与远程访问：局域网监听地址与紧凑表单布局

- **来源**：[image-15.png](source/image-15.png) · **原型定位**：`prototype/index.html#view-s2`
- **现状证据**：`packages/workbench/src/settings/HostAccessPage.tsx`、`packages/workbench/src/settings/host-access.css`、`packages/kernel/src/server/web-listener.ts`、`packages/contracts/src/public-host.ts`。
- **接口与契约补充**：
  - 扩展 `HostAccessStatus`（`packages/contracts/src/public-host.ts`）与引擎 `host.status` 返回可选字段 `availableInterfaces?: { address: string; interfaceName: string; family: "IPv4" | "IPv6" }[]`（复用 `node:os` `networkInterfaces()` 过滤掉回环与 link-local IPv6，按稳定顺序去重返回当前主机可用非回环局域网地址）。
- **目标行为**：
  1. **监听地址选择器**：移除原生 `<datalist>` 方案，改为结构化 `<Select>` 选项：
     - `127.0.0.1` — 仅本机 (`127.0.0.1`)
     - `0.0.0.0` — 局域网 · 所有网卡 (`0.0.0.0`)
     - 本机检测到的非回环局域网 IPv4（如 `192.168.x.x (WLAN)`）
     - `custom` — 自定义 IP 地址…（选中时展开自定义 IP 输入框，支持任意合法 IPv4/IPv6 如 `::1`、`::` 或特定网卡地址；回读到非预设地址时自动回显到自定义模式并填入原值）。
  2. **扁平化三列紧凑排布**：直接删除 `<Disclosure label="高级选项">`，将「监听地址」「端口（0 自动）」「外部访问域名（HTTPS，可选）」置于启用 `container-type: inline-size` 的网格中：宽容器单行三列并排，中容器两行自适应，窄容器单列堆叠，彻底消除右侧大面积空白。
  3. **访问地址列表整理**：下方运行中访问地址（本机地址、各局域网网卡地址、外部域名、外部/本机 MCP 地址）采用同对象同行紧凑排布，长地址单行截断保留 `title`，右侧配 `CopyFeedbackButton`。
  4. **行为完整保留**：开关关闭确认弹窗、端口 `0–65535` 与禁用 HTTP 端口校验、`publicOrigin` 校验、取消更改、应用设置及刷新回读全部保持一致。
- **验收标准**：
  - **AC2.1**：默认 `127.0.0.1` 状态下点击监听地址选择器无需清空即可直接看到并选择「局域网 (`0.0.0.0`)」及本机局域网 IP 或切换为自定义 IP。
  - **AC2.2**：页面无“高级选项”折叠控件；宽屏下三字段同行紧凑对齐、右侧无大片留白；窄屏不溢出不挤压；与确认原型 `view-s2` 一致。
  - **AC2.3**：选择 `0.0.0.0` 应用设置后，服务重新监听并在下方列出实际局域网可访问 URL；刷新页面配置回读一致；非法域名或禁用端口提交时给出明确错误并聚焦出错字段。

---

### S3. MCP 管理页面 UI/UX 与微动效全面精修

- **来源**：[image-16.png](source/image-16.png) · **原型定位**：`prototype/index.html#view-s3` · **设计规范**：[design.md §2.3](design.md#23-s3--mcp-管理页面-uiux-与微动效)
- **现状证据**：`packages/workbench/src/gateway/SshHostGrants.tsx`、`plugins/mcp/src/ui/McpSourcesPanel.tsx`、`packages/workbench/src/gateway/GatewayModule.tsx`。
- **目标行为**：
  1. 重构 `Vault SSH 配置管理权` 卡片：规范 `.hu-card-head`（标题 + 说明在左，`授予管理权` 主按钮在右）；已授权项同行展示主体、语义状态 `Badge`、有效期与撤销按钮；无授权时使用紧凑虚线空态框；`各主体的实际权限` 分区加分隔线与规范字阶，表格状态列使用语义 `Badge`；撤销后内联恢复条平滑过渡。
  2. 重构 `外部 MCP 服务` 卡片：头部标题+说明与右侧操作组（`添加服务`、`导入 JSON`、`脱敏导出`）主次清晰对齐；空态居中优雅展示；连接状态与认证使用语义 `Badge`；长地址单行截断留完整 `title`。
  3. 底部权限说明条升级为柔和语义提示条（图标 + 标签 + 说明），与上方卡片齐平。
  4. 按 `dev-ui-motion` 与 `@huhu/ui` 共享 `MOTION_TOKENS` 接入克制微动效，降动效模式自动退化。
- **验收标准**：
  - **AC3.1**：视觉排版、间距、组件层次与确认原型 `view-s3` 一致；四套主题浅/深模式通过对比度与 `node scripts/check-ui-authors.mjs` 检查。
  - **AC3.2**：授予管理权、撤销、恢复管理权、SSH 主机授权保存、外部 MCP 添加/导入/脱敏导出/详情查看全部原有功能可用且键盘完整可达。

---

### S4. 邮件模块：添加邮箱本机凭据保存失败修复（P0 严重缺陷）

- **来源**：[image-17.png](source/image-17.png) · **决策**：[decisions.md D4](decisions.md#d4-桌面端模块凭据存储升级为单主包装密钥-kek--本地加密数据密钥文件-deks4)
- **现状与实机铁证**：
  - `apps/engine/src/module-credential-host.ts` 中 `SystemCredentialProtection` 每创建一个模块密钥就在 Windows Credential Manager 新建一条独立 Generic Credential。
  - 实机检测 Windows CredManager 共 470 条通用凭据中 436 条为 `HUHU.Workbench.ModuleCredentials.v1`，触发配额上限导致 `@napi-rs/keyring` 100% 抛出 `Platform failure: Windows error code 8 (ERROR_NOT_ENOUGH_MEMORY)`。
  - `module-credential-host.ts:44` 吞掉原始错误，`plugins/mail/src/engine/account-setup.ts:291` 统一提示模糊文案。
- **目标行为**：
  1. **主密钥封装架构（KEK/DEK）**：重写桌面端 `SystemCredentialProtection`（参考同仓 `apps/engine/src/server-credential-protection.ts`）：
     - 整个设备仅在系统凭据库（`@napi-rs/keyring`）保存 **1 条固定设备主包装密钥**（`service = "HUHU.Workbench.MasterKey.v2"`, `account = "default"`，32 字节随机密钥，仅首次初始化时创建一次并持久化复用）。
     - 每个模块数据密钥（`keyId`）经 `HKDF-SHA256(masterKey, salt=keyIdHash, info="HUHU.Workbench.ModuleCredentials.v2")` 派生独立子包装密钥，使用 `AES-256-GCM`（12B 随机 nonce + 16B tag + AAD 绑定 `namespace + keyId`）封装后原子写入 `localRoot/wrapped-keys/<sha256(keyId)>.json`（权限 `0o600`，`wx` 原子重命名防并发损坏，创建时防覆盖）。
     - `read` / `create` / `remove` 完整遵守 `LocalCredentialProtection` 接口契约（与 `ModuleCredentials` 现有调用链和并发锁零摩擦）。
  2. **Windows 配额自愈与精确错误诊断**：
     - 首次初始化主包装密钥时，若 Windows `CredWriteW` 因历史上旧版 Huhu 遗留的大量 `HUHU.Workbench.ModuleCredentials.v1` 条目占满配额而报 `Windows error code 8`，自动扫描并仅回收已无对应本地活跃文件的孤立旧 `HUHU.Workbench.ModuleCredentials.v1` 遗留条目（绝不触碰任何非 Huhu 凭据），再重试创建单条主包装密钥。
     - 保留底层错误诊断信息到日志；`LocalProtectionError` 区分 `unavailable` / `quota-exceeded` / `permission-denied`，前端在确实无法访问系统凭据库时展示可操作的明确原因。
  3. **测试隔离**：确认所有引擎/邮件单测与 E2E 均注入临时内存/文件 `TestProtection`，绝不污染宿主真实 OS Credential Manager。
- **验收标准**：
  - **AC4.1**：编写回归单测覆盖：创建/读取/删除多个不同 Vault 与模块的 50+ 个数据密钥，仅向 OS keyring 写入 **1 条** 主密钥，全部加解密回读准确且 AAD 篡改校验拒绝。
  - **AC4.2**：编写回归单测模拟 Windows CredManager 满溢（`error code 8`）含孤立旧 `HUHU.Workbench.ModuleCredentials.v1` 条目场景，验证自愈清理后成功初始化并保存邮箱账号。
  - **AC4.3**：在当前 Windows 实机上验证 IMAP 测试成功后点击“保存邮箱”成功落盘、账号出现在列表且重启/重开后凭据状态正常。

---

### S5. 知识库笔记属性：新建属性行修复 + 新建笔记默认「状态: 未完成」

- **来源**：[image-18.png](source/image-18.png) · **决策**：[decisions.md D1, D5](decisions.md) · **原型定位**：`prototype/index.html#view-s5`
- **现状证据**：`packages/ui/src/styles/components/core.css:21-47`、`packages/editor/src/vendor/open-knowledge/app/src/components/FrontmatterRow.tsx:498-585`、`AddPropertyNameField.tsx:130`、`plugins/notes/src/engine/service.ts:355-378`。
- **目标行为**：
  1. **解除跨层 CSS 污染与精修新建属性行**：
     - 修正 `packages/ui/src/styles/components/core.css` 对裸 `input` / `textarea` / `select` / `button` 的全局样式作用域，排除 `.ok-root` 子树（保证 `@layer components` 不覆盖 `.ok-root` 内 `@layer vendor.ok-utilities` 工具类）。
     - 核对并微调 `AddPropertyRow` 与 `AddPropertyNameField` 的 flex/容器查询规则：属性名输入限合理宽度（`w-36 max-w-[13rem] shrink-0`），值控件 `min-w-0 flex-1`，右侧 `添加` 与 `×` 按钮 `shrink-0` 永不重叠；窄容器（`@max-[28rem]/prow`）自动两行整齐排布。
     - 保留全部既有键盘交互（类型切换后焦点保留、字段建议补全、Enter 提交、Esc 取消）。
  2. **新建普通笔记默认自带 `状态: 未完成`（决策 D1）**：
     - 在 `plugins/notes/src/engine/service.ts`（`create`）与模板渲染逻辑中：
       - 空白笔记与内置普通模板默认生成 frontmatter：`---\n状态: 未完成\n---\n\n# <标题>\n`。
       - 若调用方传入 `templatePath`（本地模板）或自定义 `body`：解析 frontmatter，若已显式包含 `状态` 键则原样保留；若无 frontmatter 或 frontmatter 未含 `状态` 键，则自动注入 `状态: 未完成` 并保留原有其他属性与正文。
       - 日记创建路径（`daily`）与外部文件导入路径**不自动追加** `状态` 属性。
- **验收标准**：
  - **AC5.1**：在 360px / 640px / 1080px 三种编辑器宽度下点击「添加笔记属性」，类型图标、属性名输入框、值控件、`添加`、`×` 按钮均分离清晰无任何重叠或微型滚动条；通过 `pnpm build` 的 OK 样式碰撞守护。
  - **AC5.2**：通过工作台新建空白笔记及无 `状态` 字段的模板笔记后，属性面板立即显示 `状态: 未完成`，源码 frontmatter 含 `状态: 未完成`，修改并保存后可正确回读。
  - **AC5.3**：模板已有 `状态: 进行中` 时不被覆盖；新建日记与导入外部 Markdown 文件不自动增加 `状态` 字段。

---

### S6. 账本总览 · 近六个月收支趋势 BI 可视化优化

- **来源**：[image-19.png](source/image-19.png) · **原型定位**：`prototype/index.html#view-s6` · **设计规范**：[design.md §2.5](design.md#25-s6--账本总览--近六个月收支趋势-bi-可视化)
- **现状证据**：`plugins/ledger/src/ui/ReportCharts.tsx:300-400`、`plugins/ledger/src/ui/report-chart-options.ts`、`plugins/ledger/src/ui/ledger.css:484-525`。
- **目标行为**：
  1. **单月有数据也始终展示 BI 趋势图**：修改 `MonthlyTrend`（`ReportCharts.tsx:346`），只要近六个月中 `active.length >= 1`（存在至少 1 条收入或支出），即展示「3 格紧凑 KPI 摘要（期间总收入 / 总支出 / 净结余）+ ECharts 分组圆角柱状趋势图（带柔和网格、清晰坐标轴与悬浮 Tooltip）」。仅当 6 个月全为 0 且无转账/仅转账时展示紧凑空态提示。
  2. **月度趋势明细表彻底精修**：
     - 新增/完善 `净结余` 列（按总览和报表保持一致语义）并严格对齐列头与单元格：首列 `月份` 表头与行值均左对齐（`text-align: start`），所有金额列（`收入`、`支出`、`净结余`）表头与单元格均右对齐（`text-align: end`）且强制 `font-variant-numeric: tabular-nums`。
     - 去除 `tbody th[scope="row"]` 的厚重表头灰底，改为统一干净数据行底色 + 温和 hover 高亮，点击任意月份柱条或明细数值按钮仍可下钻查看对应月份收支流水明细。
- **验收标准**：
  - **AC6.1**：仅 `2026-12` 单月有 1 笔支出（复现截图数据）与多月均有收支两种数据状态下，总览卡片均优雅展示 KPI 摘要 + ECharts 图表，点击柱条可下钻流水。
  - **AC6.2**：展开 `月度趋势数据` 表格后，所有列头与对应列数值沿对齐基线严格齐平、无灰底块、无 AI 味，与确认原型 `view-s6` 一致，点击金额可下钻。

---

### S7. 知识库附件命名、反向引用追踪与复制给外部 AI 工具

- **来源**：[image-20.jpg](source/image-20.jpg) · **决策**：[decisions.md D2, D3](decisions.md) · **原型定位**：`prototype/index.html#view-s7`
- **现状证据**：`plugins/notes/src/shared/attachments.ts`、`plugins/notes/src/engine/service.ts:381-415`、`plugins/notes/src/engine/archives/service.ts:211`、`plugins/notes/src/ui/NoteInspector.tsx`、`apps/desktop/src/preload/index.ts`。
- **目标行为**：
  1. **新附件自动命名（决策 D2）**：
     - 当 `notes.attach` 收到 `notePath`（编辑器粘贴/拖入场景）时，按 `YYYYMMDD_<source_name>_<NN>.<ext>` 生成目标文件名：
       - `YYYYMMDD`：按资料库时区（缺省本机）格式化当日 8 位日期；
       - `<source_name>`：取 `notePath` 文件名主体（去 `.md`/`.mdx`），经 `sanitizeAttachmentName` 清洗并限制合理长度（如 ≤ 64 字符）避免超长路径；
       - `<NN>`：同目标目录中从 `01` 开始两位补零递增（超过 99 自然延展为 `100`）；
       - **同内容去重**：先扫描目标目录内同前缀/或同哈希已存在附件，若发现与写入字节完全相同的同笔记附件则复用并返回 `deduped: true`，避免重复粘贴同一张图产生冗余文件。
     - 文件树直接拖入指定目录（仅传 `dir` 无 `notePath`）保持原文件名 + `uniqueName` 去重逻辑。
     - 历史旧附件不批量改名；笔记后续重命名不联动改名旧附件。
  2. **附件反向引用查询**：
     - 在引擎层新增/扩展能力 `notes.attachmentBacklinks`（或扩展 `notes.backlinks` 支持非 Markdown 附件路径），直接复用现有 `this.d.index.backlinksTo([], [rel])`（同步核对 Markdown `![](...)`、HTML `<img src="...">` 与 Wiki `![[...]]` 三种引用形态均被索引命中），返回 `{ path: string; title: string }[]`。
     - 在 UI 层：用户选中/打开附件预览页或在文件树右键附件选择「查看引用笔记」时，展示清晰的反向引用列表（含引用总数徽标、每条引用笔记标题与相对路径、一键点击打开笔记；0 引用时显示空态）。
  3. **复制笔记给外部 AI 工具（决策 D3）**：
     - **引擎辅助能力 `notes.resolveForAiCopy`**：输入 `{ path: string; mode: "absolute-paths" | "rich-html" }`：
       - `absolute-paths` 模式：解析笔记文本中所有指向 Vault 内合法可读文件的相对引用（Markdown `![alt](rel)`、`[text](rel)`、HTML `<img src="rel">`、Wiki `![[rel]]`），通过路径守卫校验后改写为规范本机绝对路径（统一正斜杠或平台原生路径，保留外链 URL 与不存在路径原样），返回 `{ text, convertedCount, missingCount, localPathsAvailable }`。
       - `rich-html` 模式：渲染干净 HTML 并将引用的本地图片（在安全体积上限内，如单图 ≤ 8 MiB、总计 ≤ 25 MiB）转为 `data:<mime>;base64,...` 内联，同时返回对应的纯文本 Markdown 回退与统计（`embeddedCount`、`skippedCount`）。
     - **桌面宿主剪贴板能力**：在 `apps/desktop/src/preload/index.ts` 与主进程新增 `window.huhuHost.copyRich(payload: { text: string; html: string }): Promise<void>`（调用 Electron `clipboard.write({ text, html })`）。Web 端使用 `navigator.clipboard.write([new ClipboardItem({ "text/html": ..., "text/plain": ... })])`，若浏览器不支持/拒绝权限则降级写入纯文本并给出明确提示。
     - **UI 入口**：在笔记编辑器工具栏/更多菜单及命令面板中提供：
       - `复制给 AI（含绝对路径）`
       - `连带图片富文本复制`
       保留原有普通复制功能不变。
- **验收标准**：
  - **AC7.1**：在 `10_项目/huhu/2026-12-23-ISSUE.md` 中连续粘贴两张不同截图，落盘为 `10_项目/huhu/attachments/YYYYMMDD_2026-12-23-ISSUE_01.png` 与 `_02.png`；再次粘贴与 `_01.png` 相同内容的截图返回 `deduped: true` 复用原文件；既有历史 `image-13.png` 不受影响。
  - **AC7.2**：查看被 2 篇笔记（分别用 `<img>` 与 `![]()` 引用）引用的附件，反向引用列表精确显示这 2 篇笔记，点击可跳转打开；从其中一篇移除引用保存后，列表实时更新为 1 篇。
  - **AC7.3**：执行「复制给 AI（含绝对路径）」后，剪贴板内所有本地附件相对路径均变为真实有效的磁盘绝对路径，正文无损，Toast 提示转换数量。
  - **AC7.4**：执行「连带图片富文本复制」后，桌面端 `clipboard.write` 写入含内联 `data:image/...` 的 HTML 与纯文本 Markdown，Web 端在不支持时有清晰降级提示。

---

### S8. `homecli` 新建 AI CLI 或终端严重抖动修复（P0 严重缺陷）

- **来源**：[homecli-terminal-jitter.mp4](source/homecli-terminal-jitter.mp4)（2026-12-25 10 FPS 逐帧分析） · **决策**：[decisions.md D6](decisions.md#d6-homecli-终端防抖动全面复刻适配-orca-conpty--dec-2026--stablecellfit--webgl-方案s8)
- **现状证据**：`packages/ui/src/components/TerminalView.tsx`、`packages/ui/package.json`、`packages/ui/src/styles/base.css`、`plugins/homecli/src/ui/WorkspaceCanvas.tsx`、`plugins/homecli/src/ui/ScopedTerminal.tsx`、`plugins/homecli/src/engine/terminal-bridge.ts`。
- **复刻参考（固定提交 `f4cacbba06cf64c1c922c9570756f008156562b0`）**：
  - DEC 2026 扫描器：`https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/shared/terminal/protocol/escape/terminal-synchronized-output-scan.ts`
  - ConPTY 同步输出与聚合写入：`https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/terminal-pane/pty-connection/output/write-pty-output-to-xterm.ts`
  - Windows ConPTY 选项：`https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/shared/terminal/pty/native-process/xterm-conpty-options.ts`
  - 稳定单元格尺寸 FitAddon：`https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/lib/pane-manager/terminal-fit/terminal-stable-cell-fit-addon.ts`
  - 无变化跳过 fit：`https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/lib/pane-manager/terminal-fit/pane-fit.ts#L109-L115`
  - xterm 6 DOM 覆盖样式：`https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/terminal-pane/terminal-xterm-overrides.css`
- **目标行为**：
  1. **DEC Mode 2026 同步输出跨分片聚合与防撕裂写入**：
     - 在 `packages/ui/src/components/` 新增 Huhu 命名的同步输出扫描器与输出聚合队列（移植 Orca `scanSynchronizedOutput` 核心状态机）：
       - 跨 WebSocket 二进制分片携带尾部缓冲（`markerTail`），准确识别被 Windows ConPTY 切分的 `\x1b[?2026h`（开始同步帧）与 `\x1b[?2026l`（结束同步帧）。
       - 当同步帧处于打开态（`active === true`）时，在短预算窗口内（如交互窗口 16–32ms / 兜底超时上限 250ms–1000ms 防永久卡死）暂存分片不触发中间态重绘；当收到闭合标记 `\x1b[?2026l` 或超时时，合并整帧字节一次性写入 `term.write(...)`，彻底杜绝半帧撕裂（如底栏与输入框横线闪没）。
       - 在 Windows ConPTY 同步帧内过滤冗余瞬态光标显示切换，防止空闲/重绘期光标乱跳。
  2. **正确的 Windows ConPTY `windowsPty` 配置**：
     - 当目标终端宿主为 Windows（通过宿主信息或服务端终端元数据获知 `platform === "win32"` 及 Windows build number）时，向 `new Terminal(...)` 传入 `windowsPty: { backend: "conpty", buildNumber }`（buildNumber < 21376 时省略 buildNumber），避免 ConPTY 换行与光标位置错乱。
  3. **稳定尺寸测量与消除启动/无变化 resize 抖动**：
     - 实现 `StableCellFitAddon`（按宿主盒尺寸与稳定单元格像素直接计算 `cols`/`rows`，不依赖当前 grid 避免 ±1 震荡）。
     - 在 `measure()` 中先对比 `proposed.cols === term.cols && proposed.rows === term.rows`，**行列未变化时直接跳过 `fit.fit()` / `term.resize()` 与 `syncSize()`**，消除亚像素或无关重渲染引发的整屏 clear/refresh 抖动。
     - 避免 `displayOptions` 引用变化但内容未变时误触发 `term.options = ...` 与反复 `scheduleFit()`（按字段浅比较仅在真实选项变化时应用）。
     - 新建终端连接时确保先完成一次可测量 `measure()` 再发起 WebSocket 附着（保留 `attachWhenHidden` 特例），减少首屏连续多次无意义 PTY resize。
  4. **WebGL 渲染器加速与安全回退 + xterm 6 CSS 覆盖**：
     - 在 `@huhu/ui` 引入 `@xterm/addon-webgl`，对可见活动终端默认启用 WebGL 渲染并在 `onContextLoss` 或不支持 WebGL（如无头/软件环境）时自动安全回退到 DOM 渲染器，隐藏/销毁时释放 WebGL 上下文防止超额。
     - 在 `packages/ui/src/styles/base.css` 引入 xterm 6 覆盖样式：抑制 `.xterm .xterm-viewport` 遗留原生滚动条、设置 `.xterm .xterm-helper-textarea { caret-color: transparent; }`、规范 `.xterm` 尺寸占满与圆角滑块。
- **验收标准**：
  - **AC8.1（单测 — DEC 2026 帧同步）**：模拟 ConPTY 将一对 `\x1b[?2026h ... \x1b[?2026l` 拆成 4 个跨 marker 分片连续送达，验证同步帧未闭合前不触发半帧 `term.write`（或仅在闭合时一次性原子提交整帧），且超时兜底机制可防止畸形未闭合流永久卡死。
  - **AC8.2（单测 — 稳定 fit 与防重入）**：验证容器亚像素变化或 `displayOptions` 值未变重新渲染时，不重复调用 `term.resize()` 也不发送冗余 WS `{ type: "resize" }` 帧；验证 WebGL 不可用或 context loss 时平滑回退 DOM 渲染且不抛错。
  - **AC8.3（单测 — Windows ConPTY 选项）**：验证 Windows 宿主终端初始化正确携带 `windowsPty: { backend: "conpty", buildNumber }`，非 Windows 远程终端不误启 `windowsPty`。
  - **AC8.4（Windows 实机录屏/目视验收）**：在 Windows 桌面端 `homecli` 新建 `pi`、`codex`、`claude` 与普通 PowerShell 终端并静置 10 秒 + 连续输入，底部输入框横线、光标、状态栏（工作目录、`0.0%/262k`、模型名）全程稳固，零闪烁、零半帧撕裂、零高度/列宽抖动。

---

## 3. 验证策略

- **开发期定向单测（每票串行单文件运行）**：
  - S1：`packages/workbench` AppShell 顶栏单测
  - S2：`packages/workbench` `HostAccessPage` + `packages/kernel` `WebListener` / `PublicHostConfigService` 单测
  - S3：`packages/workbench` `SshHostGrants` + `plugins/mcp` `McpSourcesPanel` 单测
  - S4：`apps/engine` `module-credential-host`（KEK/DEK + Windows error code 8 自愈）+ `plugins/mail` `account-setup` 回归单测
  - S5：`packages/editor` `AddPropertyRow` + `plugins/notes` `notes.create` 默认「状态: 未完成」单测
  - S6：`plugins/ledger` `ReportCharts` 单月/多月渲染与表格对齐单测
  - S7：`plugins/notes` `attachments` 命名 + 反向引用 + AI 复制解析单测
  - S8：`packages/ui` `TerminalView` + DEC 2026 同步帧聚合 + `StableCellFitAddon` + WebGL 回退单测
- **静态与构建守护（由 Lead 串行执行）**：
  - `node scripts/check-ui-authors.mjs`
  - `pnpm build`（含桌面渲染与 OK 编辑器 CSS 碰撞检查 `scripts/check-ok-class-collisions.mjs`）
- **E2E 与视觉对照验收（由 Lead 串行执行）**：
  - 受影响 Playwright spec（按 spec 路径 + `-g` 精准运行，最终整合跑完整受影响集）
  - S2/S3/S5/S6/S7 渲染截图与已确认原型 [prototype/index.html](prototype/index.html) 并排对照；S4 与 S8 在 Windows 实机验证闭环。
  - 全部验证通过后汇总至本 Change 根 `evidence.md`。
