# 实施计划：2026-12-23 实机反馈修复与体验优化（含 homecli 终端抖动修复）

- **行为规格**：[spec.md](spec.md)
- **UI/UX 设计规范**：[design.md](design.md)
- **需求简报**：[brief.md](brief.md)
- **决策记录**：[decisions.md](decisions.md)
- **交互确认原型**：[prototype/index.html](prototype/index.html)（状态见 [prototype-review.md](prototype-review.md)）
- **环境与资源约束**：严格遵守根 [AGENTS.md](../../../../../AGENTS.md) 与 [environment.md](../../context/environment.md)（全机最多 4 个 Git worktree、最多 7 个存活 Agent 会话、同机串行仅运行 1 项验证/构建/重负载任务；Windows 启动前现场核对物理可用内存与目标卷磁盘余量）。

---

## 1. 任务清单与优先级总览

| 票据 | 优先级 | 主题 | 涉及模块 | 前置阻塞 | 主要写入边界 |
| --- | --- | --- | --- | --- | --- |
| [04](tasks/04-mail-credential-save-fix.md) | **P0** | 邮件添加邮箱本机凭据保存失败修复 | Engine Credentials + Mail | **无（立即可开工）** | `apps/engine/src/module-credential-host.ts`、`plugins/mail/src/engine/account-setup.ts` |
| [08](tasks/08-homecli-terminal-jitter-fix.md) | **P0** | `homecli` 新建 AI CLI/终端严重抖动修复 | Shared UI Terminal + homecli | **无（立即可开工）** | `packages/ui/src/components/TerminalView.tsx`、`base.css`、`plugins/homecli/src/ui/` |
| [01](tasks/01-multiline-tabs-header.md) | P1 | 知识库多行标签页顶栏布局修复 | Workbench Shell | **无（立即可开工）** | `packages/workbench/src/shell/AppShell.tsx`、`shell.css` |
| [02](tasks/02-settings-host-access.md) | P1 | 设置 · 网页与远程访问局域网与紧凑布局 | Contracts + Kernel + Settings | **原型 `#view-s2` 确认** | `packages/contracts/src/public-host.ts`、`packages/kernel/src/server/`、`packages/workbench/src/settings/HostAccessPage.tsx` |
| [03](tasks/03-mcp-management-ui.md) | P1 | MCP 管理页面 UI/UX 与微动效精修 | Workbench Gateway + MCP UI | **原型 `#view-s3` 确认** | `packages/workbench/src/gateway/SshHostGrants.tsx`、`plugins/mcp/src/ui/McpSourcesPanel.tsx`、`shell.css` |
| [05](tasks/05-notes-properties-and-default-status.md) | P1 | 笔记属性新建行修复 + 新建默认「状态: 未完成」 | Shared CSS + Editor + Notes | UI 需**原型 `#view-s5` 确认**；引擎无阻塞 | `packages/ui/src/styles/components/core.css`、`FrontmatterRow.tsx`、`plugins/notes/src/engine/service.ts` |
| [06](tasks/06-ledger-trend-visualization.md) | P1 | 账本总览近六个月收支趋势 BI 可视化 | Ledger UI | **原型 `#view-s6` 确认** | `plugins/ledger/src/ui/ReportCharts.tsx`、`report-chart-options.ts`、`ledger.css` |
| [07](tasks/07-notes-attachments-and-ai-copy.md) | P1 | 知识库附件命名、反链追踪与复制给外部 AI | Notes Engine/UI + Desktop Preload | UI 需**原型 `#view-s7` 确认**；引擎无阻塞 | `plugins/notes/src/`、`apps/desktop/src/preload/index.ts`、`apps/desktop/src/main/index.ts` |

---

## 2. 依赖 DAG 与批次编排

```mermaid
flowchart LR
  subgraph B1["第 1 批：无原型阻塞（立即可开工）"]
    T4["04 [P0] 邮件凭据 KEK/DEK 修复"]
    T8["08 [P0] homecli 终端防抖动"]
    T1["01 [P1] 多行标签页顶栏修复"]
  end

  P["交互原型 v2 走查确认\nprototype/index.html"]

  subgraph B2["第 2 批：UI 原型确认后推进"]
    T2["02 网页与远程访问"]
    T3["03 MCP 管理 UI/UX"]
    T5["05 笔记属性修复 + 默认状态"]
    T6["06 账本 BI 趋势可视化"]
    T7["07 附件命名/反链/AI复制"]
  end

  V["整合与最终串行验收\ncheck-ui-authors → pnpm build → E2E → 渲染/实机核验"]

  P --> T2
  P --> T3
  P --> T5
  P --> T6
  P --> T7

  T4 --> V
  T8 --> V
  T1 --> V
  T2 --> V
  T3 --> V
  T5 --> V
  T6 --> V
  T7 --> V
```

---

## 3. 共享文件写入边界与防冲突规则

并行推进时严格遵守唯一写入者约定，禁止多分支同时编辑同一共享文件：

1. **`packages/workbench/src/shell/shell.css`**：01 先行落盘顶栏规则，03 随后基于 01 合入网关样式段（02 样式独立落在 `packages/workbench/src/settings/host-access.css`，不冲突）。
2. **`packages/ui/src/styles/`**：08 修改 `base.css`（xterm 6 覆盖段），05 修改 `components/core.css`（`.ok-root` 表单隔离），文件互不重叠；共享构建检查统一留给整合阶段 `pnpm build`。
3. **`plugins/notes/src/engine/service.ts`**：05（`create` 默认状态属性）与 07（`attach` 新命名规则 + 反链/AI 复制）均触及该文件，建议 **05 完成后再合入 07** 或由同一实施者顺序完成，避免合并冲突。
4. **`packages/ui/package.json`**：仅 08 新增 `@xterm/addon-webgl` 依赖并由 Lead 统一处理 lockfile 与安装验证。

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

---

## 5. 整合负责人与最终验收流水线

- **整合负责人**：当前主会话（Lead）。
- **验收规则（严格串行，一次只跑一项验证/重负载任务）**：
  1. **每票交付**：实施者只运行受影响定向 Vitest 单测（每次一个文件），编写对应 Playwright spec（只写不跑）并在 `evidences/<票据名>.md` 记录实跑结果。
  2. **样式与构建守护**：全部切片整合回单一验收分支后，Lead 串行执行：
     - `node scripts/check-ui-authors.mjs`
     - `pnpm build`（验证桌面渲染产物 + `scripts/check-ok-class-collisions.mjs` 无冲突）
  3. **E2E 与实机/视觉对照**：
     - Lead 串行执行受影响的 Playwright E2E spec（固定 1 worker）；
     - S2/S3/S5/S6/S7 截取真实应用渲染画面，与已确认的 `prototype/index.html` 逐页并排核对（含四套主题浅/深与窄屏）；
     - S4（Windows 邮箱保存）与 S8（Windows `homecli` 新建 `pi`/`codex`/`claude`/PowerShell 终端 10 秒零抖动）在 Windows 实机完成闭环核验。
  4. **收束落盘**：全部通过后写入本 Change 根 `evidence.md` 引用各票报告，准备交付与归档。
