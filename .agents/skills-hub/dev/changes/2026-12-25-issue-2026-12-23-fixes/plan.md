# 实施计划：2026-12-23 实机反馈修复与体验优化（含 homecli 抖动、账单导入、SSH 侧栏与全局导航统一）

- **行为规格**：[spec.md](spec.md)
- **UI/UX 设计规范**：[design.md](design.md)
- **需求简报**：[brief.md](brief.md)
- **决策记录**：[decisions.md](decisions.md)
- **交互确认原型**：[prototype/index.html](prototype/index.html)（v4 全场景真实工作台复刻，状态见 [prototype-review.md](prototype-review.md)）
- **环境与资源约束**：严格遵守根 [AGENTS.md](../../../../../AGENTS.md) 与 [environment.md](../../context/environment.md)（全机最多 4 个 Git worktree、最多 7 个存活 Agent 会话、同机串行仅运行 1 项验证/构建/重负载任务；Windows 启动前现场核对物理可用内存与目标卷磁盘余量）。

---

## 1. 任务清单与优先级总览

| 票据 | 优先级 | 主题 | 涉及模块 | 前置阻塞 | 主要写入边界 |
| --- | --- | --- | --- | --- | --- |
| [04](tasks/04-mail-credential-save-fix.md) | **P0** | 邮件添加邮箱本机凭据保存失败修复 | Engine Credentials + Mail | **无（立即可开工）** | `apps/engine/src/module-credential-host.ts`、`plugins/mail/src/engine/account-setup.ts` |
| [08](tasks/08-homecli-terminal-jitter-fix.md) | **P0** | `homecli` 新建 AI CLI/终端严重抖动修复 | Shared UI Terminal + homecli | **无（立即可开工）** | `packages/ui/src/components/TerminalView.tsx`、`base.css`、`plugins/homecli/src/ui/` |
| [01](tasks/01-multiline-tabs-header.md) | P1 | 知识库多行标签页顶栏布局修复 | Workbench Shell | **无（立即可开工）** | `packages/workbench/src/shell/AppShell.tsx`、`shell.css` |
| [02](tasks/02-settings-host-access.md) | P1 | 设置 · 网页与远程访问局域网与紧凑布局 | Contracts + Kernel + Settings | **原型 v4 确认** | `packages/contracts/src/public-host.ts`、`packages/kernel/src/server/`、`packages/workbench/src/settings/HostAccessPage.tsx` |
| [03](tasks/03-mcp-management-ui.md) | P1 | MCP 管理页面 UI/UX 与微动效精修 | Workbench Gateway + MCP UI | **原型 v4 确认** | `packages/workbench/src/gateway/SshHostGrants.tsx`、`plugins/mcp/src/ui/McpSourcesPanel.tsx`、`shell.css` |
| [05](tasks/05-notes-properties-and-default-status.md) | P1 | 笔记属性新建行修复 + 新建默认「状态: 未完成」 | Shared CSS + Editor + Notes | UI 需**原型 v4 确认**；引擎无阻塞 | `packages/ui/src/styles/components/core.css`、`FrontmatterRow.tsx`、`plugins/notes/src/engine/service.ts` |
| [06](tasks/06-ledger-trend-visualization.md) | P1 | 账本总览近六个月收支趋势 BI 可视化 | Ledger UI | **原型 v4 确认** | `plugins/ledger/src/ui/ReportCharts.tsx`、`report-chart-options.ts`、`ledger.css` |
| [07](tasks/07-notes-attachments-and-ai-copy.md) | P1 | 知识库附件命名、反链追踪与复制给外部 AI | Notes Engine/UI + Desktop Preload | UI 需**原型 v4 确认**；引擎在 05 后推进 | `plugins/notes/src/`、`apps/desktop/src/preload/index.ts`、`apps/desktop/src/main/index.ts` |
| [09](tasks/09-ledger-bill-import-enhancement.md) | P1 | 账本 · 微信/支付宝等主流账单导入完善与开放 | Ledger Engine + UI | UI 需**原型 v4 确认**；引擎无阻塞 | `plugins/ledger/src/shared/imports.ts`、`engine/import-parsers.ts`、`ui/ImportWizard.tsx`、`ui/Backups.tsx`、`ledger.css` |
| [10](tasks/10-ssh-sidebar-ui-redesign.md) | P1 | 远程连接 (SSH) 左侧主机目录栏布局、图标与微动效重设计 | SSH UI | **原型 v4 确认** | `plugins/ssh/src/ui/HostSidebar.tsx`、`SshModule.tsx`、`workbench.css` |
| [11](tasks/11-unified-secondary-nav-collapse.md) | P1 | 全工作台统一左侧二级导航收起/展开按钮位置与规范 | Shared UI + Workbench Shell + 8 自管侧栏模块 | **原型 v4 确认** + **01 / 10 就绪后合入** | `packages/ui/src/components/`、`AppShell.tsx`、`shell.css`、8 个插件/内置模块侧栏头部与展开入口 |

---

## 2. 依赖 DAG 与批次编排

```mermaid
flowchart LR
  subgraph B1["第 1 批：无原型阻塞（立即可开工）"]
    T4["04 [P0] 邮件凭据 KEK/DEK 修复"]
    T8["08 [P0] homecli 终端防抖动"]
    T1["01 [P1] 多行标签页顶栏修复"]
  end

  P["交互原型 v4 走查确认\nprototype/index.html"]

  subgraph B2["第 2 批：UI 原型确认后推进"]
    T2["02 网页与远程访问"]
    T3["03 MCP 管理 UI/UX"]
    T5["05 笔记属性修复 + 默认状态"]
    T6["06 账本 BI 趋势可视化"]
    T7["07 附件命名/反链/AI复制"]
    T9["09 微信/支付宝账单导入完善"]
    T10["10 SSH 左侧主机栏重设计"]
  end

  subgraph B3["第 3 批：跨模块壳层与侧栏统一合入"]
    T11["11 全工作台左侧二级导航收起统一"]
  end

  V["整合与最终串行验收\ncheck-ui-authors → pnpm build → E2E → 渲染/实机核验"]

  P --> T2
  P --> T3
  P --> T5
  P --> T6
  P --> T7
  P --> T9
  P --> T10
  P --> T11

  T1 --> T11
  T5 --> T7
  T6 --> T9
  T10 --> T11
  T8 --> T11

  T4 --> V
  T8 --> V
  T1 --> V
  T2 --> V
  T3 --> V
  T5 --> V
  T6 --> V
  T7 --> V
  T9 --> V
  T10 --> V
  T11 --> V
```

---

## 3. 共享文件写入边界与防冲突规则

并行推进时严格遵守唯一写入者约定，禁止多分支同时编辑同一共享文件：

1. **`packages/workbench/src/shell/AppShell.tsx` 与 `shell.css`**：**01 → 03（`shell.css` 网关段）→ 11（`section-nav-button` 迁出顶栏归位左侧栏头部）** 顺序合入；02 样式独立落在 `packages/workbench/src/settings/host-access.css`，不冲突。
2. **`packages/ui/src/styles/` 与 `packages/ui/src/components/`**：08 修改 `base.css` 与 `TerminalView.tsx`，05 修改 `components/core.css`，11 新增共享 `<SidebarToggleButton>` 并微调 `PageLayout.tsx`；共享构建检查统一留给整合阶段 `pnpm build`。
3. **`plugins/notes/src/engine/service.ts`**：05（`create` 默认状态属性）完成后再合入 07（`attach` 新命名规则 + 反链/AI 复制）；11 仅触及 `NoteExplorer.tsx` 与 `NotesModule.tsx` 侧栏折叠开关。
4. **`plugins/ledger/src/ui/ledger.css`**：06（趋势表与 BI 卡片样式）先合入，09（导入向导拖拽区与批量映射样式）随后合入，引擎与组件文件完全隔离。
5. **`plugins/ssh/src/ui/HostSidebar.tsx` 与 `SshModule.tsx`**：10（主机目录栏视觉/结构重设计）先完成，11 在其顶栏最右端接入统一的 `<SidebarToggleButton>` 与宽屏常驻收放状态（或由同一实施者连贯交付）。
6. **`packages/ui/package.json`**：仅 08 新增 `@xterm/addon-webgl` 依赖并由 Lead 统一处理 lockfile 与安装验证。

---

## 4. 规格覆盖矩阵

| 规格切片 | 对应票据 | 核心验收条款 | 交付方式 |
| --- | --- | --- | --- |
| S1 | 01 | AC1.1–AC1.2 | 代码修复 + 定向单测 + E2E |
| S2 | 02 | AC2.1–AC2.3 | 原型确认 + 代码 + 定向单测 + E2E + 视觉对照 |
| S3 | 03 | AC3.1–AC3.2 | 原型确认 + 代码 + 定向单测 + E2E + 视觉对照 |
| S4 | 04 | AC4.1–AC4.3 | KEK/DEK 架构修复 + 回归单测 + Windows 实机闭环 |
| S5 | 05 | AC5.1–AC5.3 | 原型确认 + CSS 层隔离 + 模板默认属性 + OK 样式守护 |
| S6 | 06 | AC6.1–AC6.2 | 原型确认 + ECharts BI 趋势与表对齐 + 视觉对照 |
| S7 | 07 | AC7.1–AC7.4 | 原型确认 + 命名/反链/双模式 AI 复制 + Preload + 单测/E2E |
| S8 | 08 | AC8.1–AC8.4 | Orca 复刻适配（DEC 2026/ConPTY/StableFit/WebGL）+ 单测 + Windows 实机录屏验收 |
| S9 | 09 | AC9.1–AC9.3 | 原型确认 + 微信 CSV/XLSX & 支付宝新旧版解析 + ZIP 引导 + 向导开放与批量映射 + 单测/E2E |
| S10 | 10 | AC10.1–AC10.2 | 原型确认 + Orca 风格树分组/图标胶囊/悬浮操作重设计 + 单测/E2E + 视觉对照 |
| S11 | 11 | AC11.1–AC11.4 | 原型确认 + 共享原语 + 壳层与 8 个自管侧栏统一归位 + 全量回归单测/E2E + 视觉对照 |

---

## 5. 整合负责人与最终验收流水线

- **整合负责人**：当前主会话（Lead）。
- **验收规则（严格串行，一次只跑一项验证/重负载任务）**：
  1. **每票交付**：实施者只运行受影响定向 Vitest 单测（每次一个文件），编写对应 Playwright spec（只写不跑）并在 `evidences/<票据名>.md` 记录实跑结果。
  2. **样式与构建守护**：全部切片整合回单一验收分支后，Lead 串行执行：
     - `node scripts/check-ui-authors.mjs`
     - `pnpm build`（验证桌面渲染产物 + `scripts/check-ok-class-collisions.mjs` 无冲突）
  3. **E2E 与实机/视觉对照**：
     - Lead 串行执行受影响的 Playwright E2E spec（固定 1 worker，含 `section-nav-button` 相关既有壳层与模块回归用例）；
     - S2/S3/S5/S6/S7/S9/S10/S11 截取真实应用渲染画面，与已确认的 `prototype/index.html`（v4）逐页并排核对（含四套主题浅/深与窄屏）；
     - S4（Windows 邮箱保存）与 S8（Windows `homecli` 新建 `pi`/`codex`/`claude`/PowerShell 终端 10 秒零抖动）在 Windows 实机完成闭环核验。
  4. **收束落盘**：全部通过后写入本 Change 根 `evidence.md` 引用各票报告，准备交付与归档。
