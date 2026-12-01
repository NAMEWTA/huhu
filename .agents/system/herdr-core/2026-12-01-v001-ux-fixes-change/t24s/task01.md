# Task 01：编写新 Change 完整行为规格、实施计划、独立票据与同名验收占位报告

- 协作根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change`
- 执行者：`t24s`（`codex-v001-spec`，`gpt-6.2-astra` `max`，架构/规格设计角色）
- 回执文件：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24s/report01.md`

## 目标

为全新独立 Change `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/` 编写完整、可执行、可独立验收的规格与计划体系。所有产品取舍已在 2 轮 `dev-grill` 中由用户明确锁定，不得擅自更改决定，也不得写任何业务代码。

## 必读输入（先读再写）

1. `/home/wta/projects/huhu/AGENTS.md`（未发布不做兼容、资源硬限制、测试职责分工、复用优先、`zh-modern-web-guidance`）
2. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/source/feedback-2026-12-01.md`
3. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/brief.md`
4. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/audit.md`
5. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/decisions.md`（重点逐条核对 `D01`–`D13` 与 `Q01`–`Q05` 最终答复！）
6. `.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md`（含全仓 82 文件 `<Select>`/`<select>` 逐行索引与上游参考固定提交 URL）
7. `.agents/skills/dev-spec/SKILL.md`、`.agents/skills/dev-plan/SKILL.md`、`.agents/skills/dev-verify/scripts/check-evidence.mjs`
8. 格式参照：`.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/{spec.md,plan.md,tasks/U01-shared-layout.md}`

## 独占写入范围（严禁越界）

仅可创建/写入以下路径：
1. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md`
2. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/plan.md`
3. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/` 下的 7 份实施票：
   - `P00-prototype-confirmation.md`
   - `P01-window-chrome-and-select.md`
   - `P02-unified-global-timezone.md`
   - `P03-tasks-single-status-entry.md`
   - `P04-homecli-derived-spaces-live-terminal.md`
   - `P05-ssh-files-and-panels-redesign.md`
   - `P06-linux-candidate-acceptance.md`
4. `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/` 下**与 `tasks/` 逐字同名的 7 份 `.md` 占位验收报告**（首段明确标注 `**未验证。**`；**绝不要创建根目录 `evidence.md`**，且 `evidences/` 内不得出现多余文件）。

严禁触碰：`prototype/`（由并行 worker `t24t` 独占）、`prototype-review.md`（由 Lead 浏览器实测后编写）、任何已有旧 Change 目录、任何业务源码或测试文件。

## 规格与票据核心要求

### 1. `spec.md` 必须完整定义的行为契约（全部编号 R1–R7，与 `decisions.md` 一一对应）

- **§1 公共验收条件与工程约束**：未发布不做兼容（直接删除旧实现/旧组件/旧样式/旧 RPC）；Electron（Chromium 152）与 Web 端共享前端兼容性（遵循 `zh-modern-web-guidance` 的特性检测与回退）；实施者仅跑定向单测每次 1 文件，E2E 只写不跑，Lead 串行验收；Windows/macOS 实机、真实 SSH 主机与密钥、真实远端实机单列留待用户自测。
- **§2 R1 · 桌面标题栏叠层与模态遮罩和谐显示（图 1，D02）**：
  - 主方案：Windows/Linux `titleBarOverlay.color` 改为透明 `#00000000`（并保持 `symbolColor` 随主题/窗口焦点/模态暗化满足对比度），由 WebContents 顶栏与原生 `<dialog>::backdrop` 统一渲染底色；明确列出若 Windows 实机 DWM 合成/悬停异常时的二号方案（Main 进程按模态引用计数经白名单校验 IPC 动态调用 `win.setTitleBarOverlay`，处理嵌套/异常关闭/主题切换）。
  - 核查顶栏 `env(titlebar-area-*)` 安全盒与下排标签栏右侧按钮边界，确保无热区重叠，覆盖亮/暗主题、最大化、全屏、窄窗与 Linux/macOS/Web 回归。
- **§3 R2 · 全仓 `<Select>` / `<select>` 垂直居中与统一外观（图 2、8、9，D03）**：
  - 在 `packages/ui/src/styles/components/view-etc.css` 与 `core.css` 中对 `@supports (appearance: base-select)` 分支显式声明关闭态 `display: inline-flex; align-items: center; gap: 8px; padding-block: 0; padding-inline: 10px;` 与 `::picker-icon { display: inline-flex; align-items: center; margin-inline-start: auto; flex: none; }`；移除 `base-select` 分支上遗留的 `padding-right: 25px`（仅保留在原生回退分支）。
  - 明确覆盖全仓 82 个第一方 TSX 文件（90 处 `<Select>` + 104 处裸 `<select>`）及 9 处插件局部样式覆盖（`ledger.css`、`inbox.css`、`versioning.css`、`tasks.css`、`automations.css`、`notes.css`、`homecli.css`、`safe.css`、`shell.css`）；明确 `DateFields.tsx:144` 日历月/年选择器的独立校验；给出量化对齐验收标准（关闭态文字与箭头中线与控件盒中线偏差 ≤ 1px，覆盖默认/紧凑/窄宽/中英文/禁用/焦点/展开态）。
- **§4 R3 · 彻底单一全局时区（图 3、9，D04、D09）**：
  - 全局唯一时区真源为工作台设置 `settings.dateTime.zone`（`packages/workbench/src/settings/SettingsModule.tsx`）。
  - 彻底删除 `ScheduleSummary.tsx` 的 `onTimeZoneChange` 与 `<details className="hu-schedule-zone">修改时区</details>` 及相关样式；移除提醒、跟进、自动化规则/计划编辑表单中的局部时区编辑；修复 `TaskReminderPlans.tsx:49` 裸 `toLocaleString()` 显式传入全局时区；保留 DST 跳时（gap）报错与重叠（fold）选择。
  - 彻底删除账本新建弹窗（`plugins/ledger/src/ui/index.tsx`）和账本设置中的「业务时区」输入与硬编码 4 时区列表；`apps/engine/src/boot.ts` 将动态 `settingsZone` getter 注入 Ledger 引擎与 Automations 调度器。
  - 修改 `settings.dateTime.zone` 后的确定性行为：
    - 自动化 Cron 与任务扫描规则立即按新全局时区重建未来调度时间（已记录的历史执行发生项不可篡改；明确跨午夜与漏跑补跑边界）；
    - 账本全部既有账本与历史记录动态按新全局时区重算自然日归集，并失效刷新账本查询缓存（总览、流水、账户余额、对账、预算、报表、固定收支）；
    - 已打开表单在设置加载失败时明确提示重试，不默默退回浏览器本地时区提交；
    - 仅第三方账单导入（`ImportWizard.tsx`）与 HomiBook 备份导入（`Backups.tsx`）保留「导入数据来源时区」（默认预填全局时区），用于解释外部无偏移量原始数据。
- **§5 R4 · 任务列表行首去除冗余完成圆圈（图 4，D05）**：
  - 删除 `TaskViews.tsx:132–139` 的 `CompletionCircle` 与 `readOnly` 仿圆 `span`；删除无引用的 `packages/ui/src/components/ui.tsx` `CompletionCircle` 导出及 `tasks.css` 对应列/圆圈样式。
  - 仅保留三态 `TaskStatusMenu`（`未开始` / `进行中` / `已完成`），保留完整键盘导航（`ArrowDown/Up`、`Home/End`、`Enter/Space`、`Esc` 回焦）、`readOnly`/`pending` 禁开与 Agent 任务未开始禁直选「进行中」；看板、月历、详情与首页小组件快捷完成保持各自现行语义不变。
- **§6 R5 + R6 · `homecli` 活跃终端自动派生 Space 与直接打开真实交互终端（图 5、6，D06、D10、D11、D13）**：
  - **不读写 `herdr-app` 文档**：彻底排除跨客户端写 `docs.json` 协作。
  - **彻底删除只读预览卡与「固定 / 标为已读」**：删除 `AgentPeek` 组件与样式、`pinned`/`read` 状态、动作、后端能力与旧测试断言。
  - **统一 Space 归属与动态派生规则（R6）**：
    - 每台已连接机器（本机与远端如 `ubuntu26`）下，先列 Vault 已保存绑定的 Space；
    - 对该机器上所有运行中的 `hc` 终端，先按规范路径（去除尾部斜杠，必要时区分大小写与 POSIX/Windows 路径边界）匹配同机已保存 Space 的最长祖先路径；
    - 未匹配到任何已保存 Space 的运行中终端，按规范 `cwd` 归组并在 `Spaces` 该机器下**动态派生 Space**（名称取目录末段如 `huhu`，副标题/提示展示完整路径，带轻量「运行中」标记；同机相同 `cwd` 的多个运行中终端归入同一派生 Space；无 `cwd` 或根路径 `/` 时以机器名或 `/` 兜底展示）；
    - 派生 Space 顶部操作栏提供一键 **「保存为常用 Space」**，确认后写入当前 Vault `SpaceStore` 转为持久 Space；
    - 若派生 Space 未手动保存，且归属该 Space 的全部运行中终端均已退出，则自动从 `Spaces` 列表收起消失（若用户当前停留在其视图中，显示内联「终端已结束，可关闭或保存此目录为 Space」而不白屏崩溃）。
  - **点击运行中 Agent 直接打开真实交互终端（R5）**：
    - 点击左侧 `Agents` 中任意运行中条目（或点击 `Spaces` 中的已保存/派生 Space）：立即切换到对应 Space（已保存或派生），若该会话已在布局中则聚焦对应终端窗格，若尚未入布局则在主工作区立即挂载并聚焦真实可交互的 `TerminalView`（复用 `/ws/terminal/:id` 与 `attachTerminal` 远端中继）；主工作区绝不出现空白！
    - **默认允许键盘输入与安全边界**：替换 `hc-machines.ts` 中对外部运行中终端一刀切的 `observed: true` 输入阻断，改为经 Core 身份 + 机器身份 + 进程代次（generation）校验的受控交互附着授权，沿用单输入控制者租约；关闭临时终端标签/视图仅执行 `detach`，绝不自动 `kill` 外部进程，也不在外部终端头部暴露一键误触 kill 按钮；终端退出、断线或进程代次失效时在主工作区终端栏内联提示状态与重连/移除视图入口。
- **§7 R7 · SSH 文件面板与相邻 5 处高优先面板审美重构（图 7，D07、D12）**：
  - 引用上游参考固定提交（本仓 `#20` 原型、`termix-file-manager@5ce2d165`、`netcatty@9d579c10`、`electerm@43ba6c79`）与 `zh-modern-web-guidance`（`toolbar`、`menu`、`viewport-aware-dropdowns`、`content-first-noise-reduction`、`dialog`）。
  - **SSH `FilesPanel`（抽屉紧凑版 + 独立页签完整版）与 `ArchiveTools`**：
    - 彻底删除 `<details className="ssh-file-tools">更多文件工具</details>`、内嵌 `<details>远端 ZIP 归档</details>`、内嵌 `<details>文件后端</details>`、重复整段路径显示和超大换行按钮墙；
    - **地址栏（单行）**：后退 / 前进 / 上级图标按钮 + 可编辑面包屑（长路径折叠中间段，点击空白或编辑按钮切换单行输入，Enter 跳转、Esc 取消）+ 刷新图标按钮；
    - **紧凑操作栏（单行 `role="toolbar"`）**：按钮 `min-inline-size/min-block-size >= 24px`、高 `28px–32px`、`aria-label` + `title`，包含高频操作「上传」「新建文件夹」「搜索（切换内联搜索条）」「书签（popover）」「`⋮ 更多`（溢出菜单 popover）」；
    - **`⋮ 更多` 溢出菜单**：采用 `popover="auto"` + `@supports (position-area: block-end)` 锚点定位（及不支持时的脚本回退，支持 `Esc` 关闭与焦点回退），收纳「新建文件」「新建符号链接」「回到登录目录」/ 分隔线 / 勾选项「显示隐藏文件」「终端与目录跟随」/ 分隔线 / 「远端 ZIP 归档…」（打开轻量模态/弹层）、「文件后端与权限…」（桌面端可用，打开轻量弹层）、「在新页签打开独立文件视图」（抽屉态）；
    - **按需递归搜索条**：默认折叠，点击搜索图标后在工具栏下方展开单行输入 + 递归开关 + 取消按钮；
    - **文件列表**：在右侧抽屉默认态占据 ≥75% 可视高度，勾选文件后在原位显示紧凑批量栏，行操作保留在行末/右键菜单，保留无 SFTP 时 SCP 回退、拖放上传、覆盖/删除确认与 Web/桌面能力边界。
  - **相邻 5 处 SSH 高优先面板统一治理**：
    1. `MonitorSidebar`：去除密集控制行与裸折叠堆叠，改为分段周期切换 + 紧凑指标卡 + 按需详情弹层；
    2. `TransferCenter`：状态筛选胶囊 + 单行精简进度项 + 行末主操作与溢出菜单；
    3. `ForwardingPanel`：紧凑规则列表 + 行内单一启停开关 + `⋮` 溢出菜单收纳自动端口/计划/指纹/编辑/删除；
    4. `WorkspaceRunView`：移除裸 `<details>` 表单堆叠，改为紧凑布局选择器与按需配置弹层/对话框；
    5. `SshSharedTools`：将 3 个堆叠裸 `<details>`（能力/客户端配置/网关活动）改为紧凑分段页签或结构化卡片。
  - **验收与原型对照**：明确原型为确认基线（`prototype-review.md`），写清测试/E2E 需更新的旧断言定位。

### 2. `plan.md`、`tasks/*.md`、`evidences/*.md` 要求

- `plan.md`：包含总表（`P00`–`P06` 票据链接、直接前置、交付物）、并行归属与共享文件互斥说明、与旧 Change 的边界、实施者与 Lead 验证责任分工。
- 每份 `tasks/P0x-*.md` 必须包含：一句摘要、规格范围、直接依赖、独占实施范围（具体文件/符号链接）、可勾选验收清单（全部 `- [ ]` 未勾选）、验证入口（区分实施者定向单测与 Lead E2E 用例）、底部指向同名 `evidences/P0x-*.md` 的链接。
- 每份 `evidences/P0x-*.md` 与 `tasks/P0x-*.md` **文件名完全一致**，首段写 `**未验证。** 本轮仅交付规格、原型与计划文档，待用户确认原型并完成实施后按实施票逐项填报实测证据。` 并链接回对应 `tasks/P0x-*.md`。
- 完成后只读运行 `node -e 'import("./.agents/skills/dev-verify/scripts/check-evidence.mjs").then(m => console.log(JSON.stringify(m.checkEvidence(".agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair"))))'` 确认 `problems: []`、`count: 7`。

## 交付与回执格式

完成后将结果写入 `report01.md`，包含：
- 创建/核对的文件清单与行数；
- `checkEvidence` 校验结果；
- 核对确认：是否严格遵循 `D01`–`D13`、零业务代码修改、零旧 Change 改动、无根 `evidence.md`；
- 预留 `## Lead 验收` 小节。
