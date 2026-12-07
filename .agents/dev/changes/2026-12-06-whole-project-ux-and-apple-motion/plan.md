# 全仓用户体验深修与 Apple 级状态变化动效体系实施计划

- **目标**：在桌面端（Electron 44.9.1 / Chromium 152）与独立 Web / H5 全仓落地「复杂留给系统（UX 八项原则）」与「Apple 级细腻丝滑的状态变化动效语言」，经 Gemini 顾问评审、交互原型确认、全路径亲手走查、1,000 条真实夹具性能测量与独立 GPT（`gpt-6.2-sol high`）两轴审查闭环后，通过三平台 CI 合并上线。
- **共享上下文**：
  - 原始需求与基线：[source/request.md](source/request.md)（`main@b2b1352b`，2026-12-06）
  - 需求简报与决策：[brief.md](brief.md) · [decisions.md](decisions.md)（D01–D18）
  - 审计证据与复用：[research.md](research.md) · [reuse.md](reuse.md)（含 12 篇 Modern Web Guidance 能力与回退策略）
  - 设计规范与引导：[design.md](design.md) · [guide.md](guide.md)
  - 权威行为契约：[spec.md](spec.md)（S01–S10）
  - 执行主机与团队：[environment.md](../../context/environment.md) · [批次全 GPT 团队](../../context/team/huhu-development-gpt.md) · 根 `AGENTS.md`
- **接续点**：**离线 26 文件交互原型已完成并通过 23/23 无头浏览器断言与 4 图复核（SHA-256 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`，见 [prototype-review.md](prototype-review.md)），尚未修改任何生产代码**。`01` 剩余工作仅为完成 Gemini 顾问评审与用户对原型及 D03/D07/D10 的书面确认（勿重做原型）；确认后即可在功能 UI 合拢后从 `02` 开工。
- **与核心 UI 的交接。** UX02/03 独占动效与浮层原语，UI02 在同一实现上交付菜单及反馈作者接口。UX04/05/09 与 UI07、UX06/08 与 UI03、UX07 与 UI05、UX10 与 UI04、UX11 与 UI05/06 按模块共用写者、提交与证据。P1–P4 已签于核心 UI 原型，仅覆盖其交互。UX 的 D03/D07/D10 仍按本成员记录确认。[核心 UI 计划](../2026-12-07-core-ui-plugin-contract/plan.md) · [七项接续](../2026-12-05-program-issues-21-24-25/handoff.md)
- **交付点**：经亲手走查、性能实测与独立 GPT 审查闭环，通过三平台（Windows x64 / macOS ARM64 / Linux x64）+ Linux Standalone Web CI 后合并推送至 `origin/main` 并归档收尾（依据用户原始目标与 `dev-huhu-mode`）。
- **统一批次编排对接（必读）**：本 Change 已并入 [七项统一批次计划](../2026-12-05-program-issues-21-24-25/program.md#跨-change-冲突裁决与可整合项)，在团队批次开发中按以下冲突裁决与补遗推进（纠正 `source/request.md` 中“#21/#24/#25/#27 已在 `b2b1352b` 全部完成”的过早假定）：
  - **C02 / C03 / C04（功能 UI 优先，UX 严格后置）**：`06`（Tasks）须在 `#24 08 → #27 05 → #21 09` 之后基于 `#27 05` 内联 `TaskDetail` 实施（废止原票对模态 `TaskEditor` 的旧指针）；`09`（Automations）须在 `#24 08` 之后基于统一 UI 实施（跳过已被 `#24 08` 删除的 `RuleEditor.tsx`/`RuleDetails.tsx`）；`10`（Mail）须在 `#24 08` 之后实施；`11`（HomeCLI/SSH）须在 `#28 03 → #21 09` 之后实施（将 `LaunchMenu` 启动环境控件收口为 `@huhu/ui <Select>` 且保留 `WorkspaceCloseDialog` 任务关闭保护）。
  - **C05（补齐两处遗漏）**：① 将 **`packages/workbench-app/**`** 正式纳入 **`04`** 写入域（排在 `#21 09` 15 模块深链之后）；② 全仓实有 **7 处 `<WorkbenchToaster>` + 1 处 `<Toaster>`**，在 **`10`** 补删原 D01 遗漏的 `plugins/mail/src/ui/MailModule.tsx:604` 与 `plugins/ledger/src/ui/index.tsx:281`。
  - **C06（待 G03 确认的实施基线）**：`04` 将 `apps/desktop/src/main/index.ts:235` 的 `minWidth` 由 `800` 调至 `820`，全仓维持 `< 820px` 断点不变；`11` 的 Versioning 窄屏对齐为共享 `useNarrowNavigation()`（`< 820px`，替代原 `< 760px`）。
  - **C07 / C09 / C10**：`12` 亲手走查与 1,000 条夹具须显式启用 `#25` 默认关闭的插件；终验、独立 `gpt-6.2-sol high` 审查、三平台 CI、根 `evidence.md` 与 `dev-archive` 汇入统一批次 Wave 7 单一候选冻结与下一个正式补丁发布；保留 Gemini 方案/文案/交互顾问（节点 A/B/C，不写代码）。
  - **D17 / D18（2026-12-07 用户已锁定）**：① 本 Change 原型（`59901219851b`）严格限定为**「方向与动效校准原型」**——100% 保留现有全部模块功能与页面骨架，严禁因原型演示浓缩或演示合并 Tab 删减任何既有功能；② **零兼容与全面重构铁律**——代码是最新的证据，无需任何兼容性，不允许留存冗余残旧兼容代码导致代码膨胀，遇到设计模式或架构存在缺陷时禁止继续打补丁，必须直接重建重构并同提交清零旧代码。

---

## 一、票据清单与依赖关系

| 票据 | 交付摘要 | 直接依赖与必需产物 | 独占写入域 |
| --- | --- | --- | --- |
| [01 原型校准与 Gemini 顾问评审](tasks/01-prototype-alignment-and-gemini-advisory.md) | 离线 5 工作台交互原型、Gemini 顾问方案/文案/交互评审结论与用户书面确认 | 无 | 本 Change 的 `prototype/**`、`prototype-review.md`、`decisions.md`、`design.md` |
| [02 统一 Apple 物理动效令牌与零重排基础](tasks/02-motion-tokens-and-reduced-motion-engine.md) | 物理弹簧 `linear()` 令牌、精细化减少动效（不冻 Spinner）、清零 5 处重排动效、去除全局 `display: none` 吞说明 | [01](tasks/01-prototype-alignment-and-gemini-advisory.md) 的 `decisions.md`（D03 定稿曲线）与 `prototype-review.md` | `packages/ui` 令牌、基础/组件样式与基础微交互组件 |
| [03 唯一自适应 Toast、可打断模态与锚定浮层原语](tasks/03-overlays-popovers-and-interruptible-primitives.md) | 唯一明暗自适应 `WorkbenchToaster`、可打断 `Dialog`、`AnchoredPopover`/`ContextMenu`、触屏边滑与滑出抽屉、删除孤立双轨组件 | [02](tasks/02-motion-tokens-and-reduced-motion-engine.md) 的令牌与减少动效基础 | `packages/ui` 浮层、抽屉、主从、交叉切换与反馈组件 |
| [04 工作台壳层减噪、首页、命令面板、通知与 Web/H5](tasks/04-shell-chrome-home-and-web-h5-ergonomics.md) | 壳层减噪、去假箭头、无重载切 Vault、`QuickCapture` 保草稿、`CommandPalette` 稳态、首页/通知统一、Web/H5 安全区与 320px 零溢出 | [02](tasks/02-motion-tokens-and-reduced-motion-engine.md)、[03](tasks/03-overlays-popovers-and-interruptible-primitives.md) | `packages/workbench/src/{shell,home,command-palette,notifications,launch}`、`apps/web`、`apps/desktop` |
| [05 系统设置、插件中心、健康中心与能力网关](tasks/05-settings-plugins-health-and-gateway-ux.md) | 乐观滑块/主题、Host 渐进显露、一步导出、Web macOS 快捷键、插件/健康/网关术语净化与错误/弹窗闭环 | [02](tasks/02-motion-tokens-and-reduced-motion-engine.md)、[03](tasks/03-overlays-popovers-and-interruptible-primitives.md)（与 [04](tasks/04-shell-chrome-home-and-web-h5-ergonomics.md) 共享顶层 Toaster 约定） | `packages/workbench/src/{settings,plugins,health,gateway}` |
| [06 任务模块（Tasks）UX 与状态变化动效](tasks/06-tasks-ux-and-state-motion.md) | 评论并完成统一 5s 撤销、可搜索依赖、就地目录/日期/菜单弹层、修复悬停抖动、勾选弹簧与完成折叠 | [02](tasks/02-motion-tokens-and-reduced-motion-engine.md)、[03](tasks/03-overlays-popovers-and-interruptible-primitives.md) | `plugins/tasks/src/ui/**`、`plugins/tasks/test/**` |
| [07 笔记、档案、知识库/Wiki/记忆与编辑器](tasks/07-notes-editor-and-knowledge-ux-motion.md) | 一键无标题新建、移除常驻模式条与编辑器冲突 Toaster、Wiki/记忆大减负与去黑话、检查器无重排进出与 OK 减少动效同步 | [02](tasks/02-motion-tokens-and-reduced-motion-engine.md)、[03](tasks/03-overlays-popovers-and-interruptible-primitives.md) | `plugins/notes/src/ui/**`、`packages/editor/src/{rich,editor.css}` |
| [08 收件箱（Inbox）无阻收集与对称撤销](tasks/08-inbox-ux-and-state-motion.md) | 修正归档/撤销摩擦倒挂、补齐转笔记/档案深链、消灭 `quick` 原始键、统一输入器与 `inbox.css` 全动效 | [02](tasks/02-motion-tokens-and-reduced-motion-engine.md)、[03](tasks/03-overlays-popovers-and-interruptible-primitives.md) | `plugins/inbox/src/ui/**`、`plugins/inbox/test/**` |
| [09 自动化（Automations）术语统一与反馈闭环](tasks/09-automations-ux-and-state-motion.md) | 统一「计划/触发记录/运行结果」、接入全仓 Toast 与撤销、精简页头与筛选、消双滚动条、修 10+ 弹窗退场 | [02](tasks/02-motion-tokens-and-reduced-motion-engine.md)、[03](tasks/03-overlays-popovers-and-interruptible-primitives.md) | `plugins/automations/src/ui/**`、`plugins/automations/test/**` |
| [10 邮件（Mail）智能接入与账本（Ledger）丝滑记账](tasks/10-mail-and-ledger-ux-motion.md) | 邮件默认全部+域名推断+自动测连+滑入抽屉；账本统一即时筛选+文件优先导入+单笔删除+ECharts 动态动效 | [02](tasks/02-motion-tokens-and-reduced-motion-engine.md)、[03](tasks/03-overlays-popovers-and-interruptible-primitives.md) | `plugins/mail/src/ui/**`、`plugins/ledger/src/ui/**` |
| [11 保险箱、SSH、HomeCLI 与版本历史](tasks/11-safe-ssh-homecli-and-versioning-ux-motion.md) | Safe 实时倒计时与保筛选；SSH 终端保护与右抽屉；HomeCLI 默认智能体与分段滑块；Versioning 窄屏可读与批量暂存 | [02](tasks/02-motion-tokens-and-reduced-motion-engine.md)、[03](tasks/03-overlays-popovers-and-interruptible-primitives.md) | `plugins/{safe,ssh,homecli,versioning}/src/ui/**` |
| [12 整合亲手走查、性能实测、独立 GPT 审查与合并上线](tasks/12-integrated-verification-gpt-review-and-release.md) | 串行全量 lint/typecheck/单测/E2E/A09 视觉、桌面+H5 亲手走查、1,000 条性能 trace、独立 GPT 审查闭环、三平台 CI 与归档回收 | [04](tasks/04-shell-chrome-home-and-web-h5-ergonomics.md)–[11](tasks/11-safe-ssh-homecli-and-versioning-ux-motion.md) 全部合入并交付票据证据 | 仅 Lead 单一整合 worktree 与隔离只读 GPT 审查会话 |

---

## 二、依赖 DAG 与并行波次规划

```mermaid
flowchart LR
  T01["01 原型校准与<br/>Gemini 顾问评审"] --> T02["02 物理动效令牌<br/>与零重排基础"]
  T02 --> T03["03 唯一 Toast / 浮层<br/>与可打断手势原语"]
  T03 --> T04["04 壳层 / 首页 /<br/>命令面板 / Web H5"]
  T03 --> T05["05 设置 / 插件 /<br/>健康 / 网关"]
  T03 --> T06["06 Tasks"]
  T03 --> T07["07 Notes & Editor"]
  T03 --> T08["08 Inbox"]
  T03 --> T09["09 Automations"]
  T03 --> T10["10 Mail & Ledger"]
  T03 --> T11["11 Safe / SSH /<br/>HomeCLI / Versioning"]
  T04 --> T12["12 整合亲手走查 /<br/>性能 trace / GPT 审查 /<br/>三平台 CI 与上线"]
  T05 --> T12
  T06 --> T12
  T07 --> T12
  T08 --> T12
  T09 --> T12
  T10 --> T12
  T11 --> T12
```

### 受本机资源约束的波次调度建议（不构成逻辑依赖）
依据 [environment.md](../../context/environment.md) 与 `AGENTS.md`（主检出 + **最多 3 个额外 worktree**、最多 6 worker、同机每次仅 1 项重负载）：
- **波次 0（串行）**：Lead 协同 Gemini 顾问完成 `01`（原型对齐与用户确认）。
- **波次 1（串行，稳定共享契约）**：单个前端 worker 依次完成 `02` → `03` 并合入整合分支，先锁定全仓共享 UI API 与 CSS 令牌，避免下游返工。
- **波次 2（3 个独立 worktree 并行，写入域零交叉）**：
  - Worktree A：`04`（壳层/首页/Web H5）→ 完成后接续 `05`（设置/插件/健康/网关）
  - Worktree B：`06`（Tasks）→ `08`（Inbox）→ `09`（Automations）
  - Worktree C：`07`（Notes & Editor）→ `10`（Mail & Ledger）→ `11`（Safe/SSH/HomeCLI/Versioning）
  - *注*：每完成一张票即提交并合入整合分支、更新票据验收与 `evidences/<NN>-*.md`；启动每个新会话或定向单测前核对 `MemAvailable ≥ 12 GiB`；波次 2 期间由 Gemini 顾问按 [guide.md](guide.md#二gemini-方案文案交互顾问协作协议) 对 `04`/`07`/`09`/`10` 做文案与体验快审。
- **波次 3（回收后串行整合验收）**：回收所有波次 2 worker 会话与 3 个额外 worktree，确认 `MemAvailable ≥ 20 GiB` 后由 Lead 执行 `12`（全量检查 → 亲手走查 + 性能 trace → 独立 Codex `gpt-6.2-sol high` 审查闭环 → 合并与三平台 CI 上线）。

---

## 三、规格覆盖反查表

| 规格要求 / 交付目标 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| S01 物理动效令牌、精细减少动效、零重排基础 | [01](tasks/01-prototype-alignment-and-gemini-advisory.md)（曲线定稿）、[02](tasks/02-motion-tokens-and-reduced-motion-engine.md) | `02` 定向单测 + `12` Performance trace & 双路径减少动效实测 |
| S02 唯一自适应 Toast、可打断模态、锚定浮层、删双轨组件 | [03](tasks/03-overlays-popovers-and-interruptible-primitives.md)（并由 `04`/`05`/`06`/`07`/`08` 清理各自多余 Toaster） | `03` 定向单测 + `12` 连点打断 & 边缘翻转 & 深浅色 Toast 实测 |
| S03 壳层减噪、无闪切 Vault、搜索稳态、Web/H5 手机体验 | [04](tasks/04-shell-chrome-home-and-web-h5-ergonomics.md) | `04` 定向单测 + `12` 320/390/820/1280px 桌面/H5 走查与 E2E |
| S04 系统设置、插件中心、健康中心、能力网关一致性 | [05](tasks/05-settings-plugins-health-and-gateway-ux.md) | `05` 定向单测 + `12` 乐观保存/错误恢复/一步导出 E2E |
| S05 Tasks 流畅闭环与零抖动列表 | [06](tasks/06-tasks-ux-and-state-motion.md) | `06` 定向单测 + `12` 1,000 条任务夹具性能 trace & 撤销/悬停 E2E |
| S06 Notes / 档案 / 知识库 / Wiki / 记忆 / 编辑器 | [07](tasks/07-notes-editor-and-knowledge-ux-motion.md) | `07` 定向单测 + `12` `check-ok-class-collisions` & 笔记/Wiki/记忆走查 |
| S07 Inbox 无阻收集与对称反馈 | [08](tasks/08-inbox-ux-and-state-motion.md) | `08` 定向单测 + `12` 1,000 条收件箱性能 trace & 归档撤销/深链 E2E |
| S08 Automations 术语统一与反馈闭环 | [09](tasks/09-automations-ux-and-state-motion.md) | `09` 定向单测 + `12` 窄/短屏无双滚动条与 Toast/弹窗退场 E2E |
| S09 Mail 智能接入与 Ledger 丝滑记账 | [10](tasks/10-mail-and-ledger-ux-motion.md) | `10` 定向单测 + `12` 域名识别/即时筛选/ECharts 动效实测 |
| S10 Safe / SSH / HomeCLI / Versioning 体验与动效 | [11](tasks/11-safe-ssh-homecli-and-versioning-ux-motion.md) | `11` 定向单测 + `12` 倒计时/活跃终端保护/默认 Agent/窄屏 diff 走查 |
| 跨切片约束：Gemini 顾问评审 & 确认原型 | [01](tasks/01-prototype-alignment-and-gemini-advisory.md)（+ 波次 2 复核） | `prototype-review.md` & `decisions.md` |
| 跨切片约束：亲手用一遍、性能自测、独立 GPT 审查、合并三平台上线 | [12](tasks/12-integrated-verification-gpt-review-and-release.md) | 根 `evidence.md` + `temp/dev/...` 帧与 trace + GPT 终版 SHA 复核 + 三平台 CI |

---

## 四、完成边界与整合责任

- **整合负责人**：Huhu Lead（当前主会话或接续 Lead）。
- **中间状态诚实边界**：`02`–`11` 单票完成后仅标记该票实现与定向单测就绪，**不代表整批可发布**；只有当 `12` 在单一整合候选版本上完成全部自动化检查、亲手走查、1,000 条性能 trace 达标、独立 GPT 审查闭环且三平台 CI 全绿后，才写根 `evidence.md`、执行合并上线与 `dev-archive` 归档，并彻底回收全部额外 worktree 与进程。
