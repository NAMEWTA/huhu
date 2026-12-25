# UI/UX、可视化与微动效设计规范

- **所属 Change**：[spec.md](spec.md)
- **依据基准**：[design-system.md](../../notes/context/design-system.md)、`dev-ui-design`、`dev-ui-motion`、`Modern Web Guidance`（`branded-select-styling`、`responsive-table`、`copy-button`、`size-aware-styling`）
- **交互确认原型**：[prototype/index.html](prototype/index.html)（v3 真实工作台布局复刻，状态见 [prototype-review.md](prototype-review.md)）

---

## 1. 全局视觉与工程约束

1. **主题与 Token 严格一致**：所有颜色、圆角、字号、间距必须读取 Huhu 共享 CSS 变量（`--bg`、`--panel`、`--sidebar`、`--chrome`、`--muted-bg`、`--text`、`--muted`、`--faint`、`--line`、`--line-strong`、`--accent`、`--accent-soft`、`--success-text`、`--danger-text`、`--fs-*`、`--space-*`、`--radius-*`），严禁硬编码颜色字面量，四套主题（Claude / Apple / Notion / Vercel）浅深模式均须通过对比度校验（正文 ≥ 7:1，次要/控件文字 ≥ 4.5:1）。
2. **层序与作者守护**：遵守 `@layer theme, tokens, base, vendor, components, shell, modules;`，共享控件从 `@huhu/ui` / `@huhu/ui/controls` 导入，通过 `node scripts/check-ui-authors.mjs`、`pnpm lint` 与桌面 `pnpm build`（含 OK 样式碰撞守护）。
3. **无 AI 味核心准则**：
   - 删掉复述操作的装饰文案、多余折叠层（如无必要的“高级选项”）、厚重灰底单元格和无意义的装饰圆点。
   - 按操作关系同行相邻排布（字段与操作相邻、表头与数值对齐统一、卡片标题与主操作分布在头部两侧）。
   - 所有交互与微动效严格遵守 `prefers-reduced-motion` 及 `html[data-motion="reduced"]`。

---

## 2. 逐模块精细设计方案

### 2.1 S1 · 知识库多行标签页顶栏布局

- **核心设计**：多行标签页模式仅改变知识库文档标签条（`DocumentTabs`）的折行行为，**不得改变主工作台顶栏的网格分配**。
- **CSS 布局契约**：
  - `AppShell.tsx` 中 `compactHeader` 移除 `s.tabLayout === "single"` 限制，保持 `railVisible && engineState === "ready" && moduleTabs.some(({ id }) => id === s.activeModule)`。
  - `shell.css` 中 `@media (width > 820px) and (not (pointer: coarse))` 下 `.shell-module-area[data-inline-status]` 始终将 `.hu-tabstrip` 置入 `grid-column: 1`、`.hu-breadcrumb-bar` 置入 `grid-area: 1 / 2`，使专注模式、`+` 快捷新建、主题切换按钮始终固定在顶栏最右侧，消除第 2 行多余空白条。
  - 若主工作台模块标签本身开启了多行折行，`.hu-breadcrumb-bar` 采用 `align-self: start; min-block-size: 38px;` 贴顶对齐第一行，绝不掉到整行下方。

### 2.2 S2 · 设置 · 网页与远程访问

- **信息架构精简**：
  - **去掉「高级选项」`<Disclosure>`**，将「监听地址」「端口」「外部访问域名（HTTPS，可选）」提升为一级直接可见字段。
  - **监听地址选择器**：使用共享 `<Select>`（遵循 Modern Web Guidance `branded-select-styling`，渐进增强 `appearance: base-select`，不支持浏览器平滑回退为原生下拉）展示结构化选项：
    - `仅本机 (127.0.0.1)`
    - `局域网 · 所有网卡 (0.0.0.0)`
    - 动态列出的本机非回环局域网 IPv4（如 `WLAN · 192.168.1.24`、`以太网 · 10.0.0.12`，由引擎 `host.status` 返回）
    - `自定义 IP 地址…`（选中时在下方/紧邻平滑展开单一自定义 IP 输入框，支持 IPv4/IPv6 如 `::1`、`::` 或特定内网 IP）。
- **容器自适应网格（Modern Web Guidance `size-aware-styling`）**：
  - 表单容器启用 `container-type: inline-size;`。
  - 宽容器（`>= 40rem`）：三列同行排布 `grid-template-columns: minmax(12.5rem, 1.15fr) minmax(6.5rem, 0.55fr) minmax(13.5rem, 1.3fr)`，彻底消除原界面右侧大片红框空白。
  - 中等容器（`26rem ~ 40rem`）：监听地址 + 端口同行，外部访问域名自动占满下一行。
  - 窄容器（`< 26rem`）：单列堆叠，所有输入控件 `min-inline-size: 0; inline-size: 100%`。
- **操作行与访问地址区**：
  - 表单底部操作条左侧放精炼的场景提示（如“局域网监听开启后，同网段设备可通过下方地址访问”），右侧紧靠「取消更改」「应用设置」。
  - 下方地址区（本机地址 / 局域网地址 / 外部域名 / 外部 MCP 地址 / 本机 MCP 地址）采用紧凑等高行：左侧固定宽度语义标签 + 中间单行截断 `<code>`（保留 `title` 完整提示）+ 右侧 `CopyFeedbackButton`（遵循 `copy-button` 指南：点击不禁用按钮，icon 切换为 Check 保留 1000ms，独立 `role="status"` 气泡播报）。

### 2.3 S3 · MCP 管理页面 UI/UX 与微动效

- **设计诊断与重构重点**：
  1. **`Vault SSH 配置管理权` 卡片（`SshHostGrants.tsx`）**：
     - 头部改用规范 `.hu-card-head`：左侧为标题（`--fs-page-title`）与精简说明（`--fs-list`、`--muted`），右侧放置主操作按钮 `授予管理权`（主按钮药丸圆角 `--radius-button-primary`），不再孤立堆在文字下方。
     - 授权列表区：有授权时每条 `SwipeActionRow` 采用统一圆角行框（1px `--line` 边框 + `--bg` 底色），主名称 + 语义 `Badge`（有效 `success` / 已到期 `warning` / 已撤销 `neutral`）+ 到期时间 + 右侧幽灵撤销按钮排在同一行；无授权时改用虚线边框紧凑空态框（左侧说明 + 右侧 `未授权` 中性徽标），不再用裸 `<p>` 文本。
     - `各主体的实际权限` 分区：以 `1px solid var(--line)` 上分隔线清晰区隔，标题用 `--fs-section`（12px、600 字重、`--muted`），表格放入圆角边框容器内，状态列使用清晰语义徽标替代冰冷纯文本。
     - 撤销后支持即时恢复条（inline undo banner），动效采用共享 `MOTION_TOKENS` 高度与透明度平滑过渡（参考 `dev-ui-motion` 日常微交互 `everyday-actions` 与 `disclosure` 折叠过渡，降动效模式切换为瞬时切换）。
  2. **`外部 MCP 服务` 卡片（`McpSourcesPanel.tsx`）**：
     - 卡片头部左侧标题 + 一行短说明，右侧工具栏明确主次：`添加服务` 用主操作样式（或高强调），`导入 JSON` 与 `脱敏导出` 用次级按钮，按钮间距统一 `var(--space-2)`。
     - 表格严格遵守 `DataTable` 规范与 `responsive-table`（表头 40px、横向滚动归容器、`tabIndex={0}` 键盘可滚）；空态居中带明确行动引导。
  3. **底部安全策略提示条**：
     - 升级为圆角语义说明条（`--info-bg` 柔和底色、`1px solid var(--line)` 边框、左侧 ShieldCheck 图标 + `安全策略` 语义标签 + 精炼说明文字），与上方卡片外沿完全齐平。

### 2.4 S5 · 知识库笔记属性新建行

- **根因彻底解除**：解除 `packages/ui/src/styles/components/core.css` 对 `.ok-root` 子树内 `<input>`/`<textarea>`/`<select>`/`<button>` 的跨层侵入，恢复 OK 原生 Tailwind 工具类优先级。
- **新建属性行自适应布局**：
  - 容器维持 `@container/prow`，默认宽/中屏下采用清晰四段同行：
    1. 类型图标切换按钮（固定 28px、`shrink-0`）
    2. 属性名输入框（合理限宽 `w-36 sm:w-40 max-w-[13rem] shrink-0`，聚焦柔和浅底提示，绝不撑满整行）
    3. 属性值输入控件（`min-w-[8rem] flex-1`，随剩余空间平滑伸缩）
    4. 操作区（`添加` + `×` 取消按钮包裹于 `flex items-center gap-1 shrink-0`，永不换行重叠或被挤压）。
  - 窄容器（`@max-[28rem]/prow`）：第一行「类型图标 + 属性名（`flex-1`）+ 添加/取消按钮」，第二行「属性值控件占满整行并左对齐属性名起点」，层次清晰协调。

### 2.5 S6 · 账本总览 · 近六个月收支趋势 BI 可视化

- **去除 AI 味、升级为专业财务 BI 卡片**：
  1. **顶部 3 格紧凑 KPI 指标条**（容器查询自适应：宽屏 3 列、窄屏单列）：
     - `近六个月总收入`（`--success-text`、`tabular-nums`）
     - `近六个月总支出`（`--danger-text`、`tabular-nums`）
     - `期间净结余`（正值 `--success-text` / 负值 `--danger-text` / 零值 `--muted`、`tabular-nums`）
  2. **ECharts 专业组合可视化（单月有数据也始终展示！）**：
     - 采用**分组圆角柱状图（收入 + 支出）叠加柔和虚线净结余趋势线**（或总览紧凑模式下清爽分组柱状图）：
       - 细虚线水平辅助网格（极低透明度 `--line`），去除多余竖线与杂乱轴线；
       - 柱顶小圆角 `[4, 4, 0, 0]`，最大柱宽 18px，零值月份留极淡占位基准或清晰刻度，使单月数据（如 `2026-12` 支出 162.00）在 6 个月时间轴上依然直观呈现节奏与占比；
       - 交互式悬浮 Tooltip 显示该月精确 `收入 / 支出 / 净结余`（全等宽数字），点击任意月份柱条直接下钻打开当月收支流水明细。
     - 严守 `scripts/ui-author-policy.mjs` 绘图色与动效策略（使用 `MOTION_TOKENS`，`prefers-reduced-motion` 时关闭动画）。
  3. **精修可折叠 `月度趋势数据` 表格（遵循 `responsive-table`）**：
     - **彻底消除错位**：月份列（表头 + 数据）统一 `text-align: start`；收入、支出、净结余列（表头 + 数据）**统一 `text-align: end` + `font-variant-numeric: tabular-nums`**（确保表头文字与下方数字右沿垂直齐平！）。
     - **去掉厚重灰底**：`tbody th[scope="row"]` 不再用表头灰底，改为与普通数据行统一的透明底色 + 常规 500 字重等宽月份文本；表头仅用柔和 `--muted-bg` 底色与 1px 底边线；行悬停采用柔和浅底过渡，点击数值按钮带轻微强调色反馈并下钻明细。

### 2.6 S7 · 知识库附件反链与 AI 复制交互

- **附件反向引用展示**：
  - 在附件预览视图顶部/信息面板（及文件树右键“查看引用笔记”动作触发的检查器面板）展示「被引用情况」卡片：
    - 头部显示附件名、Vault 相对路径、以及语义计数徽标（`被 N 篇笔记引用`）。
    - 列表每行展示引用笔记标题与相对路径，右侧「打开笔记」按钮一键跳转（或整行 `ContentButton` 点击跳转）。
    - 0 引用时显示清晰紧凑空态（“暂无笔记引用此附件”），方便用户辨别孤立附件。
- **复制给外部 AI 工具入口**：
  - 保留原有默认复制行为；在笔记编辑器右上角「更多/复制」菜单与命令面板中提供两项清晰具名操作（配明确图标与微文案）：
    - `复制给 AI（含绝对路径）`：附短说明“将图片与附件转为本机绝对路径，适合 Codex / Claude / agy”
    - `连带图片富文本复制`：附短说明“内联图片为富文本，适合直接粘贴到网页/桌面 AI 对话框”
  - 复制完成后通过 `useWorkbenchFeedback` / `CopyFeedbackButton` 反馈具体结果（例如“已复制给 AI（已转换 3 个附件绝对路径）”、“已连带 3 张图片复制为富文本”），失败或超限时明确说明原因（如纯 Web 远程无本机路径、单张图片过大已跳过内联）。

### 2.7 S8 · `homecli` 终端稳态渲染与视觉覆盖

- 移植 Orca `terminal-xterm-overrides.css`（固定提交 `f4cacbba06cf64c1c922c9570756f008156562b0`）：
  - 屏蔽 `.xterm .xterm-viewport` 的遗留原生滚动条，防止滚动条宽度变化导致列数 ±1 抖动；
  - 设置 `.xterm .xterm-helper-textarea { caret-color: transparent; }` 消除 Windows 隐藏输入框的重绘残影光标；
  - 统一 `.xterm` 占满容器（`width: 100%; height: 100%`）与 `.xterm-scrollable-element > .xterm-scrollbar > .xterm-slider` 圆角样式。

---

## 3. 状态与可达性矩阵

| 模块 | 空态 | 加载态 | 错误/恢复态 | 窄屏 (`<= 520px`) | 键盘与读屏 | 降动效 |
| --- | --- | --- | --- | --- | --- | --- |
| S1 顶栏 | 无打开模块显示空态 | 引擎启动中显示状态徽标 | — | 折叠至 `[data-phone-tabs]` 下拉 | Tab 顺序与焦点完整 | 瞬时切换 |
| S2 网页访问 | 关闭开关时灰显/收起配置 | 应用中按钮 `loading` | 字段就地报错 + 聚焦非法字段 | 三列退化为单列堆叠 | `<label for>` 全绑定，复制不禁用 | 无位移动画 |
| S3 MCP 管理 | 紧凑虚线空态框 / 表内引导 | `role="status"` 读取态 | 红色 `Banner` + 重试按钮 | 卡片头部换行、表格容器横滚 | 按钮、菜单、撤回、对话框焦点全可达 | 关闭高度/位移过渡 |
| S5 笔记属性 | 仅展示默认 `状态: 未完成` | — | 行下方 `role="alert"` 红字 | `@max-[28rem]/prow` 两行清晰折行 | 类型切换回焦、Enter 提交、Esc 取消 | 瞬时展开 |
| S6 账本趋势 | 0 收支显示紧凑提示 | 图表懒加载透明占位 | 沿用报表错误回退 | KPI 3→1 列、表格容器横滚 | 表格 `role="region" tabIndex={0}`、下钻按钮具名 | ECharts `animation: false` |
| S7 附件/AI复制 | “暂无笔记引用此附件” | 索引刷新中状态 | 剪贴板拒绝/超限明确提示 | 面板上下堆叠 | 菜单方向键/Esc 完整、Toast `role="status"` | 瞬时反馈 |
| S8 终端 | — | `正在附着` 状态徽标 | 断线遮罩 + 重新附着按钮 | 稳定重测网格无震荡 | 保持 xterm 焦点与右键菜单 | 仅同步帧聚合，无装饰动画 |
