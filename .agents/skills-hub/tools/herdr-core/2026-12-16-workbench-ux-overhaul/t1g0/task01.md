# task01.md 撰写 2026-12-16 工作台 UX 全面优化与缺陷修复 Change 完整文档、方案、计划与交互原型

Lead 发布前已核对本机路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul\manifest.tsv`
- terminal_address — `t1g0`
- 身份核对 — 本机 Windows 全局 `herdr-core`（`hc 0.1.23`），worker 进程本地 `HC_TERMINAL_ID=t1g0`（name: `codex-ux-overhaul`）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul\t1g0\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul\t1g0\report01.md`
- 业务票据和验收 — 本任务为新建 Change 的整体设计/方案/原型交付，不涉及预建 `evidences/`；最终由 Lead 终审并更新本回执的「Lead 验收」区
- Lead 回告方式 — Lead 为外部会话（无 `HC_TERMINAL_ID`），请完整发布 `report01.md` 并在终端输出最终回执绝对路径与简要摘要后停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 无（首次派发）

## 目标与输入

你需要针对用户 2026-12-16 提交的 **19 张实机带批注截图**，为 Huhu 工作台完成新建 Change `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/` 的**全套文档、架构/修复方案、视觉交互规范、行为规格、实施计划/票据与高保真可交互 HTML 原型**。

> **铁律：本次「先不开发」！** 绝对不要修改任何生产源码、配置文件或测试代码；只调研代码、参考 Orca 源码、撰写 Change 文档并构建可独立运行的本地 HTML 原型。

### 必读输入材料

1. **19 张实机反馈截图与逐字台账**：
   - 索引：`D:\Document\code\huhu\.agents\skills-hub\dev\archive\changes\implemented\feature_2026-12-16-workbench-ux-overhaul\source\feedback-index.md`
   - 原图目录：`D:\Document\code\huhu\.agents\skills-hub\dev\archive\changes\implemented\feature_2026-12-16-workbench-ux-overhaul\source\screenshots\`（`00-*.png` 至 `18-*.jpg` 共 19 张，请务必直接查看截图细节，不要只看文字摘要！）
2. **项目规则与工作方式**：
   - `D:\Document\code\huhu\AGENTS.md`（未发布阶段零兼容直接替换、复刻优先不受许可证限制、资源硬限制、Modern Web Guidance）
   - `D:\Document\code\huhu\.agents\skills\dev-huhu-mode\SKILL.md`
   - `D:\Document\code\huhu\.agents\skills\dev-intake\SKILL.md`、`dev-spec\SKILL.md`、`dev-ui-design\SKILL.md`、`dev-prototype\SKILL.md`、`dev-plan\SKILL.md`
   - 长期知识：`D:\Document\code\huhu\.agents\skills-hub\dev\notes\context\` 下的 `design-system.md`、`tasks-and-automations.md`、`agent-launch.md`、`workbench.md`、`ssh.md`
   - 参考同级别归档 Change 的高质量范式：`D:\Document\code\huhu\.agents\skills-hub\dev\archive\changes\implemented\feature_2026-12-12-workbench-ui-ux\`（含 `brief.md`、`design.md`、`spec.md`、`plan.md`、`prototype-review.md`、`prototype/` 的结构与主题资产）
3. **Orca 源码（已浅克隆到本地）**：
   - 路径：`D:\Document\code\huhu\temp\sources\orca`
   - 固定提交：`f4cacbba06cf64c1c922c9570756f008156562b0`
   - 公开引用基址：`https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/<相对路径>`
   - 请真实读取 Orca 的字号、字重、行高、顶栏、标签栏、终端工作区、右侧工具抽屉（文件/变更/历史）源码，切勿臆造数值！

### 必须完整覆盖的 8 大核心主线（对应 S00–S18 及全应用巡检）

1. **全局视觉、Orca 克制字号体系与空间效率重构（S09、S13、S14、S16、S18）**
   - **Orca 字号复刻（S16）**：从 `temp/sources/orca` 提取真实的桌面工具字阶（页面标题、面板头、分组头、列表项、正文、元信息、标签/徽章、代码/路径），对比 Huhu 当前 `packages/ui/src/styles/tokens.css`（当前 `--fs-page: 24px / --fs-page-title: 20px / --fs-section: 16px` 明显偏大突兀），设计新的 Huhu 共享字阶与排版规范，落地到全软件所有面板、抽屉与标题。
   - **头部极致压缩 & 主操作区最大化（S09、S13）**：全面重构 Home CLI、SSH（远程连接）并巡检其余模块，把多行堆叠的头部、重复 3 次的路径、割裂的模式条压缩为极简紧凑顶栏，将辅助工具面板收进右侧抽屉（学习 Orca），让终端 / 编辑器 / 主画布获得最大可用视口高度。
   - **全局右上角 `+` 快捷新建按钮与向下弹出动画（S18）**：把目前只在首页右下角的悬浮 `+` 按钮（`HomeQuickActions` / `FloatingActionMenu`）提升为**全工作台全局控件**，精确移至顶栏右侧工具组（展开/主题/通知图标旁，按 S18 红色箭头位置），保留原有弹性/交错动画质感，改为**向下弹出**（`transform-origin: top right`），并移除其中的收件箱项。
   - **以用户视角清除全软件“开发者暴露 / 突兀折叠 / 分散时区”系统性缺陷（S00、S02、S04、S07、S14）**：
     - 全仓巡检所有原生 `<details><summary>`（当前已发现 45+ 处，覆盖 Automations、Tasks、Workbench、Mail、Ledger、SSH、Home CLI、Notes、Gateway、Versioning），逐一分类治理（删除纯开发噪音 / 改为统一风格的可折叠披露组件或 Popover / 改为结构化属性行）。
     - 消除各处分散的时区文字（`Asia/Taipei`、`GMT+8`、`UTC`），严格遵守全局 Vault 时区，全界面统一规范中文日期时间格式（消灭 `12/16/2026, 7:09:00 PM` 这种中英混排）。
     - 修复 `SlideDrawer` 顶栏与桌面窗控重叠、按钮视觉不统一、技术字段直接外露等问题。

2. **彻底删除「收件箱（Inbox）」插件与全部关联能力（S15）**
   - 遵循「未发布阶段不做兼容，直接彻底删除」原则：完整盘点并规划删除 `plugins/inbox` 及其在工作台壳、侧栏、首页看板（「等待整理」统计卡）、`QuickCapture`、`HomeQuickActions`、命令面板、contracts、kernel、engine、CLI、MCP、versioning/vault、默认启用清单、文档、技能与测试中的全部痕迹。
   - 收件箱场景回归本质：待办汇总归「任务」；随手想法归「知识库」直接新建或按笔记模板（提供/确认「速记收集」笔记模板）创建。

3. **任务（Tasks）详情页全面重构（S00、S01、S02、S03、S04、S05、S06、S07）**
   - **执行方式置顶（S05）**：将「任务执行方式（个人待办 / Agent 执行）」移至任务详情最顶部，采用清晰醒目的分段切换器。
   - **字段精简与去开发者信息（S02、S04、S07）**：
     - 彻底删除冗余的「最早可做时间（`startAt` / 顶部「可做时间」行）」，完整核对 `task-board.ts`、「接下来」就绪计算、schema、CLI/MCP 与测试影响，做到零兼容直接清理。
     - 前端移除/隐藏「排序优先级（原始时间戳数字）」表单项（属于内部排序逻辑，不向用户暴露输入框）。
     - 删除活动区的「▶ 更多信息（源文件）」。
     - 将全局公共的「本机派遣资源」移出任务详情，迁至「健康中心 / 系统监控」集中展示（任务详情仅保留轻量的状态/跳转，不重复铺满 10 项系统队列指标）。
   - **失焦自动保存（S03）**：移除突兀的「取消 / 保存任务」按钮，改为输入失焦 / 选项变更自动保存（兼顾 IME 组合输入保护、轻量无打扰保存态提示、失败保留草稿与重试、并发修订冲突处理）。
   - **提醒（Reminders）重构为顶部属性子项 + 弹出计划列表（S00、S01）**：
     - 取消详情底部丑陋割裂的「提醒」大区块。
     - 顶部属性分组卡中的「提醒 · N 个计划」变为可交互子项：点击后弹出/展开紧凑精致的提醒计划列表（显示每条提醒的简洁中文时间与重复规则、启停开关、内联编辑/改期、删除），底部内置「+ 添加提醒」，不再堆叠时区/UTC/固定属性/技术详情和突兀的「在中心管理」大按钮（仅在需要时提供克制的图标/次级入口）。
   - **前置 / 后续依赖入口视觉重构（S03）**：淘汰底部漂浮孤立的 `+ 添加前置` / `+ 添加后续`，设计为与任务详情卡片体系统一的「依赖关系」结构化区块。
   - **Agent 执行目标高密度排版 + 明确「选择本地目录…」语义（S06）**：
     - `Agent CLI` 与 `模型` 同行两列并排；工作目录与「选择本地目录…」收拢为同一逻辑控件组，并用简洁清晰的说明讲透「已注册 Space」与「临时指定本机其他目录」的含义与区别；去掉 `最早派遣时间` 下的 `Asia/Taipei`。
   - **Agent 执行区视觉统一（S07）**：统一派发状态卡、`立即派发`、`任务 MCP 授权`、`一次性跟进` 与尝试记录卡的排版、圆角、时间格式与按钮等级。

4. **任务 → Home CLI Agent CLI 派发失败根因定位与架构修复方案（S08）**
   - 深度核对 `plugins/tasks/src/engine/dispatch.ts`、`plugins/homecli/src/engine/dispatch.ts`、`plugins/homecli/src/engine/codex-dispatch.ts`、`plugins/homecli/src/engine/sessions.ts`、`plugins/homecli/src/engine/index.ts`。
   - 查清为何 Windows 下选择 `新建会话 + Codex`（以及 Claude Code / Pi / AGY）点击立即派发会报 `target_unsupported`（「此 Agent 或会话目标不支持受控派遣。」）且无法进入 Home CLI 会话模块（例如 `codex-dispatch.ts` 硬编码 `codex-cli 0.171.0`/`0.170.0` 版本与二进制 SHA-256，以及未将普通新建会话打通到 Home CLI 实时 `hc` 会话体系等全部原因）。
   - 设计清晰、跨平台（Windows/macOS/Linux）、多 Provider（Codex / Claude Code / Pi / AGY）可落地的完整派发架构，确保从任务派发后能真实在 Home CLI 对应 Space 下可见、可交互、可追踪状态/结果/停止/问答，并与现有执行回执及输入所有权不变量自洽。

5. **Home CLI Orca 化重塑、会话预览条重构与关闭 Bug 修复、Tab 直接终止关闭、机器删除（S09、S10、S11、S12、S16、S17）**
   - **Orca 化主区与右侧抽屉（S09、S16）**：将 6–7 行堆叠头部（及重复 3 次的路径）压缩为极致紧凑的顶栏 + 标签栏；将「文件 / 变更 / 历史」作为右侧可折叠可调宽的 Orca 风格抽屉，应用 Orca 克制字号。
   - **重设计未归属/预览会话顶条并修复无法关闭 Bug（S10、S11）**：排查 `HomecliModule.tsx` 中 `workspace-session-preview`（「放入当前标签 / 放入新标签 / 变更审查」+ `关闭预览 ×` 为何在无 `currentLeaf` 或状态回弹时关不掉），给出彻底优化的交互模型（如直接作为真实 Tab 打开或极简优雅的会话操作条）并根治关闭失效缺陷。
   - **取消「仅收起视图」弹窗，点击关闭即终止并关闭（S12）**：彻底删除 `WorkspaceCloseDialog` 的「仅收起视图 vs 终止并关闭」模型与弹窗，明确 Home CLI 标签页回归直观 Tab 心智——点关闭即终止并关闭该标签会话（并在 `decisions.md`/`spec.md` 中写清对运行中任务会话/外部 `hc run` 会话等边界的处理原则）。
   - **添加「删除机器」按钮与能力（S17）**：审查 `HcMachinesDialog.tsx` 与 `hc-machines.ts` 及 `hc machine rm/remove` 实际 CLI 能力，补齐远端机器的删除入口、二次确认、清理及侧栏刷新流程（保护「本机」不可删）。

6. **远程连接（SSH）头部压缩与主操作区最大化（S13）**
   - 审查 `plugins/ssh/src/ui/ConnectionWorkspace.tsx` 与相关 CSS，将多行头部信息盒 + 独立模式栏压缩为紧凑高效的一体化控制栏，最大化终端 Shell 与 SFTP 主区高度，同步套用 Orca 克制字号与统一样式。

7. **自动化（Automations）计划详情抽屉重构（S14）**
   - 审查 `packages/workbench/src/AutomationPlanFields.tsx`、`plugins/automations/src/ui/PlanDirectory.tsx`、`OccurrenceDetail.tsx`、`SlideDrawer`，重构「计划详情」与「触发记录详情」抽屉：修正顶部与桌面窗控避让、去掉原生 `<details>`（固定属性与原因 / 技术详情 / 计划编号与修订）、统一中文时间与无重复时区、清晰组织可编辑排期与操作栏。

8. **Modern Web Guidance 约束（已由 Lead 执行检索，请落入 `design.md`、`spec.md` 与 `prototype/`）**
   - 顶栏紧凑且不堆叠，次级工具入 Popover/Drawer（`content-first-noise-reduction`）。
   - 弹出菜单/提醒列表优先使用语义清晰的 Popover + 视口自适应定位（`position-area` / `@supports` 回退），不给普通按钮组误加 `role="menu"`，真菜单配齐方向键与 `Esc` 闭环（`viewport-aware-dropdowns` / `toolbar`）。
   - 弹出/抽屉动效遵循 `@starting-style` + `transition-behavior: allow-discrete` + `@media (prefers-reduced-motion: reduce)` 降级，点击触发点即动效原点（`animate-to-from-top-layer` / `natural-interactions`）。
   - 表单失焦校验与自动保存必须处理 IME `isComposing`，禁止在打字过程中弹出阻塞报错，保留清晰 `:focus-visible` 与 `role="status"` 无障碍反馈（`forms`）。
   - 模态确认对话框使用原生 `<dialog>` + `showModal()`，不重复加 `role="dialog"` / `aria-modal`，破坏性确认把 `autofocus` 放在安全动作（`取消`）上（`dialog`）。

## 读写范围与产物

- 可读范围 — 仓库全部文件、`temp/sources/orca`、`source/screenshots/` 与 `source/feedback-index.md`
- 可写业务范围 — **仅限以下两个目录**：
  1. `D:\Document\code\huhu\.agents\skills-hub\dev\archive\changes\implemented\feature_2026-12-16-workbench-ux-overhaul\`（除已有 `source/` 原图与 `source/feedback-index.md` 保持原样不删改外，新增并完善全部 Change 文件）
  2. `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul\t1g0\report01.md`（及发布前的同目录临时稿）
  3. 如需保存原型浏览器走查临时截图，可写入 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-16-workbench-ux-overhaul\`（被 `.gitignore` 忽略）
- 禁止改动 — **严禁修改** `packages/`、`plugins/`、`apps/`、`scripts/`、`tests/`、`skills/`、`package.json` 等任何业务源码、构建配置或既有归档 Change。
- 预期产物（全部位于 `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/`）：
  1. `brief.md` — 需求简报与评审导航（链接 `source/feedback-index.md`、`prototype/index.html` 与各文档）
  2. `audit.md` — 19 张截图代码定位 + Agent 派发失败深度根因 + Inbox 删除影响面 + 全仓 `<details>`/时区/头部臃肿/开发者噪音系统性巡检 + Orca 源码字号与抽屉对照（附固定提交 URL）
  3. `decisions.md` — 完整决策台账（明确取代的旧决定、零兼容原则、以及仍需用户确认的开放产品取舍）
  4. `design.md` — 视觉、字阶（Orca 复刻精确对比表）、顶栏/抽屉空间规格、动效（含全局右上角 `+` 向下弹出）、任务/提醒/Home CLI/SSH/自动化/健康中心界面与交互设计细则
  5. `spec.md` — 完整行为与验收规格（涵盖 8 大主线，就近引用原型场景与源码定位，写清可验证判据与验证入口）
  6. `plan.md` 与 `tasks/<NN>-<slug>.md` — 按 `dev-plan` 切分的垂直切片独立票据与依赖 DAG 计划（不建 `evidences/` 占位文件；注明「先等待用户确认原型与方案后再开始开发」）
  7. `prototype/` — 可直接双击 `prototype/index.html` 离线打开的完整可交互高保真原型（含 `index.html`、`README.md` 及清晰的 `css/`、`js/`、`assets/` 模块拆分），必须：
     - 沿用 Huhu 真实主题色板（默认 Claude 浅色，并支持切换 Claude 深色 / Apple / Notion / Vercel），体现新的 Orca 克制字号与极简高密度排版；
     - 覆盖并可真实操作全部核心场景：
       1. 工作台首页（无收件箱与「等待整理」卡；全局右上角 `+` 按钮向下弹性弹出菜单，全模块可用）；
       2. 任务详情（顶部个人待办/Agent 切换；无「最早可做时间」「排序优先级」「取消/保存」「更多信息」「本机派遣资源」；点击顶部「提醒」弹出/展开提醒计划列表并可添加/编辑/暂停/删除；失焦自动保存；精致前置/后续依赖区块；Agent 高密度双列配置 + 明确「选择本地目录…」说明；点击「立即派发」真实联动跳转到 Home CLI 会话）；
       3. Home CLI（Orca 极简单行顶栏 + 单行标签栏 + 右侧可折叠可调宽 `文件 / 变更 / 历史` 抽屉 + 克制字号；优雅重构后的会话操作条且 `×` 可靠关闭；点标签 `×` 直接终止并关闭且无「仅收起视图」弹窗；机器管理中支持删除远端机器 `ubuntu26` 并同步侧栏）；
       4. 远程连接 SSH（压缩紧凑顶栏 + 主终端与 SFTP 抽屉最大化 + 可交互）；
       5. 自动化计划详情右侧抽屉（窗控避让、去原生 `<details>` 与技术噪音、统一中文时间、可直接编辑与暂停/删除）；
       6. 健康中心（承接全局「本机派遣资源」监控卡并可刷新）；
       7. 知识库笔记（含「速记收集」模板替代收件箱）；
       8. 顶部可收起的轻量「场景评审栏」（直达 S00–S18 全部改动点、切换主题明暗、切换视口宽度、重置模拟数据）。
  8. `prototype-review.md` — 原型说明、场景路线、S00–S18 覆盖表、目录 SHA-256 指纹（用 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs` 计算）、浏览器实测记录与限制；用户确认栏明确写「待用户走查确认」，**严禁代用户填写已确认**。

## 验收与验证

1. 核对全部 19 张截图（S00–S18）在 `brief.md`、`audit.md`、`spec.md`、`plan.md`、`prototype-review.md` 中 100% 闭环映射。
2. 校验原型目录指纹：`node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype`，把精确 SHA-256 写入 `prototype-review.md`（切勿把输出重定向进 `prototype/` 内部）。
3. 核对原型中 JS 语法无误、无控制台报错、离线 `file://` 可直接打开（无外部 CDN 请求、无 ES module `file://` CORS 阻塞——请使用经典 `<script defer>` 或自包含方式确保双击 `file://` 零报错加载！）。如本机 Playwright/Chromium 可用，做一次无头页面加载与核心交互冒烟检查并如实记录结果与限制（勿并行重负载、勿改动测试文件）。
4. 运行 `git status -s` 核实未改动任何业务源码文件。
5. - 运行附件 — 无强制附件；如有浏览器自检截图可存 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-16-workbench-ux-overhaul\` 并在回执注明路径（不提交进 Git）。

## worker 执行约定

1. 读 topic 和 manifest，核对实际 Core、Lead 侧共享根、完整地址与任务文件名。以目标机器及连接上下文核对自身 `HC_TERMINAL_ID`。manifest 的 `terminal_address`、`task`、`status` 分别记录执行者地址、当前文件名、当前状态。
2. 先查准确的报告路径。已有身份匹配的终稿则仅回告路径；报告身份不符时停止并说明。无终稿时，只有 manifest 当前行匹配且为 `active` 才开始。指针过期或身份不符时交回 Lead，清单由 Lead 维护。
3. 一个终端同时执行一项任务。同一任务的重复消息接续原执行。
4. 在给定范围内写产物并验证。交回实际版本、工作目录、命令、观察和限制；短结果可用终端，需留的观察和原件写指定临时目录，先写完再发布回执。保留 topic、manifest、task、其他回执和 Lead 确认部分。
5. 按下方格式完成回执。完成派发填 `done`，不能继续填 `blocked` 并说明障碍。先写完整临时稿并核对身份，用不覆盖目标的方式发布终稿。文件已存在时保留并核对身份。
6. 终稿发布后在终端输出报告绝对路径并等待 Lead 后续指示。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul
- terminal_address — t1g0
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul\t1g0\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul\t1g0\report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked，worker 交回不代表验收>

## 成果与运行指针

<列出交付位置、工作目录、版本或提交依据、原型目录指纹及关键发现摘要。>

## 阻碍与接续

<无阻碍写无；否则给出阻碍、已完成部分、待查动作及恢复条件。>

## Lead 验收

<worker 留空。Lead 终审并确认后追加清单决定与后续安排。>
```
