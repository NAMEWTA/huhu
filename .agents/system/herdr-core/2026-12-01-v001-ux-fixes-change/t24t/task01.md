# Task 01：构建新 Change 的离线可交互确认原型（`prototype/`）

- 协作根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change`
- 执行者：`t24t`（`codex-v001-proto`，`gpt-6.2-sol` `xhigh`，前端/原型实现角色）
- 回执文件：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24t/report01.md`

## 目标

为新 Change `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/` 构建一套**离线双击 `file://` 即可运行、零外部 CDN、高保真沿用 Huhu 真实主题与设计系统、可完整交互走查**的 HTML/CSS/JS 确认原型，覆盖 9 张反馈截图对应的全部 7 个问题簇及 SSH 相邻 5 处高优先面板。

## 必读输入（先读再写）

1. `/home/wta/projects/huhu/AGENTS.md`（特别注意 `zh-modern-web-guidance` 规则：必须先通过 `pnpx modern-web-guidance@latest search/retrieve` 或阅读已检索规范，确保 HTML/CSS/JS 符合现代 Web 最佳实践与回退策略，并在回执末尾输出 `### Modern Web Guidance` 小节）
2. `.agents/skills/dev-prototype/SKILL.md` 与 `.agents/skills/dev-prototype/references/change-prototype.md`
3. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/source/feedback-2026-12-01.md`
4. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/audit.md`
5. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/decisions.md`（严格按 `D01`–`D13` 最终决定实现，绝不偏离！）
6. 风格与 kit 参照：
   - `packages/ui/src/styles/{themes.generated.css,tokens.css,base.css}`（**原样复制**到 `prototype/kit/`，确保 4 套主题 `claude`/`notion`/`apple`/`vercel` + 明暗模式与生产 Huhu 100% 一致）
   - `.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/index.html` 与 `prototype/kit/primitives.css`（参考外壳排版与 Huhu 视觉气质）
   - `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype/files.js`（参考 `#20` 已确认文件面板层次）

## 独占写入范围（严禁越界）

- 仅可写入：`.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype/` 目录下的全部文件（建议组织：`prototype/index.html`、`prototype/kit/{themes.generated.css,tokens.css,base.css,proto-ui.css,proto-ui.js}`、`prototype/app/{app.js,mod-chrome-select.js,mod-timezone-tasks.js,mod-homecli.js,mod-ssh.js}`）。
- **严禁触碰**：`spec.md`、`plan.md`、`tasks/`、`evidences/`（由并行 worker `t24s` 独占）、`prototype-review.md`（由 Lead 实测后撰写）、任何业务源码或旧 Change 目录。
- **严禁运行**：`pnpm build`、`pnpm e2e`、`playwright`、打包或全仓检查（浏览器实测与指纹计算由 Lead 统一在验证锁下串行执行）。

## 必须实现的 5 大可交互演示模块 + 右下角可折叠「演示」控制面板

使用与 Huhu 一致的桌面工作台外壳（顶部 Windows 风格自定义标题栏含右上角 `- □ ×`、次行模块标签栏支持切换 5 个专题模块、底部状态栏含收起的「演示」开关，URL hash `#chrome` / `#timezone` / `#tasks` / `#homecli` / `#ssh` 可直达）：

### 模块 1：`#chrome` 桌面窗控与全仓 `<Select>` 居中（图 1、图 2、图 8、图 9，D02 + D03）

1. **桌面标题栏与模态框遮罩演示（图 1）**：
   - 外壳顶栏模拟 Windows 11 右上角原生窗口控制区（`- □ ×`，支持 hover 高亮与红底关闭悬停）；
   - 点击「打开新建任务模态框」/「打开新建账本模态框」触发**真实原生 `<dialog>` `showModal()`**（按 `dialog` 指南，不加冗余 `role="dialog"`/`aria-modal`，配置 `overscroll-behavior: contain` 与 `::backdrop` 暗化遮罩，支持 `Esc` / 点击外部 `closedby="any"` 及回退）；
   - 展示**修复后透明 `titleBarOverlay` 合成态**（右上角 `- □ ×` 与暗化遮罩自然融合，符号保持清晰对比度，下方第二行按钮与右上角留白清晰无重叠）；并在演示面板提供「对比：修复前不透明亮框」切换开关，方便用户一眼对比差异！
2. **全仓 `<Select>` 居中陈列（图 2、8、9）**：
   - 使用 Huhu 真实修复后的 CSS（`@supports (appearance: base-select)` + `display: inline-flex; align-items: center; gap: 8px; padding-block: 0; padding-inline: 10px;` + `::picker-icon { display: inline-flex; align-items: center; margin-inline-start: auto; flex: none; }`，并保留非 `base-select` 原生回退）；
   - 同屏可交互测试：
     - 任务执行方式（`个人待办` / `Agent 任务`）
     - 账本页头选择器（`选择账本` / `20261201 个人账本` / `家庭日常`）
     - 账本新建币种（`CNY` / `USD` / `EUR` / `JPY`）
     - 紧凑密度（30px）、窄宽截断长标签、中英文混排、禁用态、聚焦态；
   - 确保所有 `<select>` 都是真实可展开选中的原生 `<select class="hu-select">`，肉眼与像素坐标均严格垂直居中！

### 模块 2：`#timezone` 全局统一时区与账本/自动化联动（图 3、图 9，D04 + D09）

1. **工作台「设置 → 日期与时间」实时切换卡**：提供可切换的全局时区 `<select class="hu-select">`（`Asia/Taipei`、`Asia/Shanghai`、`UTC`、`America/New_York`、`Europe/London`、`Asia/Tokyo`）与「恢复系统时区」按钮。
2. **下游全模块联动展示（切换全局时区立即同步重算）**：
   - **任务提醒 & 自动化规则编辑卡片**：显示清晰的一句话时间摘要（如 `一次性 · 2026年12月1日 00:00（Asia/Taipei）`、`每天 09:00（Asia/Taipei）`）与下次触发预览，**彻底无「修改时区」折叠和局部时区输入框**；支持模拟 DST 跳时/重叠提示；
   - **账本新建弹窗 & 账本流水归集表**：
     - 「新建账本」模态框仅含「账本名称」「默认币种」「首个资金账户」，**彻底无「业务时区」字段**；
     - 下方展示一笔跨午夜 UTC 时间戳流水（如 `2026-12-01T16:30:00Z`），切换全局时区（例如 `UTC` ↔ `Asia/Taipei` ↔ `America/New_York`）时，**该已有账本的归集业务日（如 `2026-12-01` vs `2026-12-02`）与月度统计实时动态重算**，并弹出简洁 toast 提示；
   - **外部数据导入例外区（CSV / HomiBook 导入）**：展示唯一合法保留的「导入数据来源时区」选择器（默认跟随全局时区，附一行清晰说明「仅用于解释外部无时区原始记录」）。

### 模块 3：`#tasks` 任务列表单一状态入口与新建表单（图 2、图 4，D03 + D05）

1. 紧凑分组任务列表（`进行中 · 2`、`未开始 · 2`、`已完成 · 1`），**每行行首仅有单一状态图标下拉触发器 `TaskStatusMenu`**，彻底无左侧冗余空心圆圈！
2. 点击或键盘操作（`Enter`/`Space`/`ArrowDown`/`ArrowUp`/`Home`/`End`/`Esc`）打开三态菜单（`未开始` / `进行中` / `已完成`，带勾选标识），切换状态后任务自动移动分组并显示轻量 toast；包含 1 条只读态任务（禁用打开）与 1 条未开始 Agent 任务（禁止直接切到「进行中」并有清晰禁用态说明）。
3. 「新建任务」按钮打开真实两栏 `<dialog>` 表单，包含垂直居中的「任务执行方式」下拉框、截止日期、标签与提醒摘要（无「修改时区」），表单提交可真实新增任务到列表，空名称有字段旁报错。

### 模块 4：`#homecli` 动态派生 Space 与点击 Agent 直开真实交互终端（图 5、图 6，D06 + D10 + D11 + D13）

1. 高度还原 Huhu `homecli` / `herdr-app` 风格双栏布局：
   - **左侧边栏上半区 `Spaces`**：
     - `本机`（在线绿点）：已保存 Space `Vault`
     - `ubuntu26`（在线绿点）：**自动显示动态派生 Space `huhu`**（路径 `/home/wta/projects/huhu`，带轻量「运行中」标记与活跃终端计数 `1`，下方保留 `+ 在这里新建 Space`），直观回应图 6「为什么之前没有 Space」；
   - **左侧边栏下半区 `Agents`**：
     - `运行中 2`：
       - `Herdr-core workbench wave report02` · `ubuntu26` · `huhu`（对应 `ubuntu26/t23z`）
       - `codex-ux-check` · `本机` · `Vault`（对应 `local/t12a`）
     - **彻底无底部只读 `AgentPeek` 预览卡，彻底无「固定」「标为已读」按钮或菜单项！**
2. **真实交互路径**：
   - 点击 `Agents` 中的 `ubuntu26 / Herdr-core workbench wave report02` 或点击 `Spaces` 中 `ubuntu26 → huhu`：**立即切入 `ubuntu26 / huhu` 空间，主工作区不再空白，而是直接打开并自动聚焦交互式模拟终端**（带真实命令行输入行：用户可直接键入 `ls`、`pwd`、`git status`、`help` 等命令并回车看到即时输出！）；
   - 派生 Space 顶栏清晰展示机器/路径徽标、`已附着 · 可交互输入` 状态、一键 **「保存为常用 Space」** 按钮（点击后转为持久 Space，徽标消失并可持久化保留）以及「关闭视图（仅断开附着，不结束远端进程）」按钮（点击弹出轻量说明或回到空间总览，左侧运行中 Agent 依然在线！）；
   - 演示控制面板提供场景按钮：
     - **「模拟 ubuntu26 终端全部退出」**：未保存的派生 Space `huhu` 自动从 `ubuntu26` 下收起消失（若已点击「保存为常用 Space」则保留！），终端内联显示「进程已退出」而非崩溃白屏；
     - **「模拟远端断线 / 重连」**：主终端栏内联展示断线横幅与「重新附着」按钮；
     - **「恢复初始状态」**。

### 模块 5：`#ssh` SSH 文件抽屉与相邻 5 处高优先面板重构（图 7，D07 + D12）

完整展示已连接 SSH 工作台（左侧模拟 SSH 终端 + 右侧可切换抽屉：`文件` / `隧道` / `监控` / `传输`，顶部可切 `独立文件页签`、`工作区运行配置`、`SSH 共享工具`）：
1. **右侧抽屉「文件」页签 & 顶部「独立文件页签」**（彻底消灭图 7 按钮墙与嵌套裸 `<details>`）：
   - **单行地址栏**：`← 后退` `→ 前进` `↑ 上级`（紧凑 28px 图标按钮，不可用时禁用）+ **可点击切换编辑的面包屑路径**（默认显示 `/ · home · wta · projects · huhu`，过长自动折叠中间段；点击空白/编辑按钮切换单行文本输入，Enter 跳转、Esc 取消）+ `↻ 刷新`；
   - **单行紧凑操作栏（`role="toolbar"`）**：`上传`、`新建文件夹`、`搜索`（切换下方单行递归搜索条，带实时过滤与取消按钮）、`书签`（轻量 `popover="auto"` 收藏列表，支持添加/删除当前目录）、`⋮ 更多`（真实 `popover="auto"` 溢出菜单，使用 `@supports (position-area: block-end)` 锚点定位 + JS 位置回退）；
   - **`⋮ 更多` 溢出菜单内容**：`新建文件`、`新建符号链接`、`回到登录目录` / `<hr>` / 可勾选 `显示隐藏文件`（真实过滤 `.env` / `.git`）、可勾选 `终端与目录跟随` / `<hr>` / `远端 ZIP 归档…`（打开简洁二级模态框，支持打包当前目录/列出归档/解压确认）、`文件后端与权限…`（打开简洁二级模态框，支持 SFTP / 桌面 sudo 切换）、`在新页签打开独立文件视图`（点击切换到完整独立文件页签视图）；
   - **文件列表**：在 380px–420px 宽右侧抽屉中占据 ≥75% 高度！支持点文件夹进入、勾选多行在原位出现紧凑批量工具栏（下载/归档/删除并可撤销）、单行悬停操作菜单（重命名/属性/删除）。
2. **相邻 5 处 SSH 高优先面板重构（全部真实可切换、可交互，零按钮墙、零裸 `<details>`）**：
   - **隧道（`ForwardingPanel`）**：紧凑转发规则行（名称、本地→远端端口、单一启停开关、`⋮` 溢出菜单收纳自动端口/计划/指纹/编辑/删除）+ 「新建转发」简洁按钮；
   - **监控（`MonitorSidebar`）**：紧凑分段周期切换（`15m / 1h / 6h`）+ CPU/内存/磁盘/网络精简指标卡 + 「详细采样」按需弹层；
   - **传输（`TransferCenter`）**：状态筛选胶囊（`全部 / 进行中 / 已完成 / 失败`）+ 精简单行进度条 + 行末单一主操作（暂停/重试/清除）与溢出菜单；
   - **工作区运行配置（`WorkspaceRunView`）**：紧凑预设分段切换 + 「编辑布局与启动项」模态框（取代裸 `<details>` 表单堆叠）；
   - **SSH 共享工具（`SshSharedTools`）**：分段页签（`能力目录` / `客户端配置` / `网关活动`）取代 3 个堆叠裸 `<details>`。

### 通用品质与现代 Web 规范要求

- 严格遵守 `zh-modern-web-guidance`（`branded-select-styling`、`dialog`、`toolbar`、`menu`、`viewport-aware-dropdowns`、`content-first-noise-reduction`）：
  - 原生 `<dialog>` 不写冗余 `role="dialog"` / `aria-modal`，配合 `dialog:modal { overscroll-behavior: contain }` 与 `dialog::backdrop { overflow: hidden; overscroll-behavior: contain }`；
  - 工具栏 `role="toolbar"`，图标按钮 `min-inline-size: 28px; min-block-size: 28px;`，均带 `aria-label` 与 `title`，清晰 `:focus-visible` 轮廓；
  - 溢出菜单使用 `popover="auto"` + `@supports (position-area: block-end)` 锚点定位 + `@supports not (position-area: block-end)` 的 `toggle` 坐标脚本回退；菜单内用 `<hr>` 分组，勾选项用 `role="menuitemcheckbox"` 与 `aria-checked`；
  - 仅在 `prefers-reduced-motion: no-preference` 下应用轻微过渡动效；
- 响应 `1920×1080`、`1280×800`、`800×600` 均无横向溢出；
- 右下角「演示」抽屉默认收起，打开后提供：走查清单跳转、主题切换（`claude` / `notion` / `apple` / `vercel`）、明/暗模式切换、图 1 修复前/后对比、homecli 终端退出/断线模拟、全局重置；
- 全中文界面，内容真实贴近用户截图场景（如任务 `123`、账本 `20261201`、`ubuntu26/t23z`、`Herdr-core workbench wave report02`、`/home/wta/projects/huhu` 等），代码整洁无控制台错误，纯 `file://` 可打开（不使用 ES module `import` 防止 `file://` CORS 报错！使用普通 `<script defer>` 挂载全局命名空间，与 `2026-11-30-workbench-ux-repair/prototype/index.html` 一致）。

## 交付与回执格式

完成后将结果写入 `report01.md`，包含：
- 创建的 `prototype/` 全部文件清单与各模块定位（选择器/函数名，方便 Lead 写 `prototype-review.md`）；
- 静态语法检查结果（例如 `node --check prototype/app/*.js prototype/kit/*.js`，不跑 Playwright/build）；
- `### Modern Web Guidance` 小节（按指南第 4 步格式列出实际应用到的 `<id>` 与原文依据）；
- 预留 `## Lead 验收` 小节。
