# HomeCLI 统一 Herdr Core 终端后端重构实施计划（Issue #28）

- **目标**：彻底删除 `native/agent-pty`、`NativePtyBroker` 与 `protected-launch-helper.cjs` 双套终端套壳及终端输出遮蔽，将本机交互、带启动环境、远端机器与无人值守自动化全部收敛到单一 Herdr Core（HC）终端后端，清理桌面/Server 打包与 Go CI 链，落地限定范围的架构回归护栏，并通过全量验证、实包启动与 Windows/macOS/Linux 三平台 CI 核验交付 [spec.md](spec.md) 约定的 A1–A7 全部可检查结果。
- **共享上下文**：
  - 原始来源快照：[source/github-com-NAMEWTA-huhu-28.md](source/github-com-NAMEWTA-huhu-28.md)（`NAMEWTA/huhu#28`）
  - 需求简报、调研与复用：[brief.md](brief.md) · [research.md](research.md) · [reuse.md](reuse.md)
  - 行为契约与架构决策：[spec.md](spec.md) · [design.md](design.md) · [decisions.md](decisions.md)（D01–D14）
  - 执行主机与资源硬上限：[environment.md](../../context/environment.md) · [AGENTS.md](../../../../AGENTS.md)（本机 `wta-ubuntu` 8 逻辑 CPU / 30 GiB RAM：最多 4 worktree [主检出 + 3 额外]、最多 7 Agent CLI 会话 [1 Lead + 6 worker]、同机一次仅 1 项重负载；创建 worktree/启 worker/跑定向单测前 `MemAvailable ≥ 12 GiB`，重负载前 `≥ 20 GiB`，卷剩余 `≥ 40 GiB`）
  - 体验边界：本单零新 UI 页面或新布局，不设独立 HTML 确认原型（D09）；触及 `LaunchMenu.tsx` / `AgentEnvironmentSettings.tsx` / `TerminalApproval.tsx` 前遵循 `zh-modern-web-guidance`。
  - 共同硬约束：未发布阶段零兼容直接替换（D03）；严格保留 `terminal-bridge.ts`、`workbench-agents.ts`、`codex-dispatch-helper.cjs`（含 `ELECTRON_RUN_AS_NODE=1` 与 `HUHU_CODEX_DISPATCH_HELPER`）、MCP 网关开放与会话绑定边界、`plugins/ssh`、`plugins/safe`、`ModuleCredentials` 与 `packages/vault` 的 `koffi`（D10）。
- **接续点**：
  - 当前状态：**文档与规划已完备，尚未启动生产代码实施**（按批次启动提示进入 dev-build）。
  - 当前唯一可开工前沿：[01 合约、内核与 HomeCLI 统一 HC 引擎](tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md)（无前置阻塞）。
  - 实际实施进度权威记录：各票据验收复选框 + 完成后落盘的同名 `evidences/<NN>-<slug>.md` + 最终整体验收根 `evidence.md`。
- **交付点**：经授权进入 `dev-build` 后，完成全仓代码实施、本地 Linux 实机/实包验收、合并推送 `origin/main`、核对 Windows/macOS/Linux 三平台 CI 产出与 Linux Server 包、出具含 Issue #28 四项必需证据的 `evidence.md`、更新长期 `.agents/dev/notes/` 与 `environment.md` 并执行 `dev-archive` 归档。
- **统一批次编排对接（必读）**：本 Change 已并入 [七项统一批次计划](../2026-12-05-program-issues-21-24-25/program.md#跨-change-冲突裁决与可整合项)，在团队批次开发中按以下整合裁决推进：
  - **C01 / C02**：本单 **`01`** 在 Wave 1 优先落地 `homecliTerminal` 与契约删除；本单 **`02`** 的 Automations 后端改造（删 `approved-linux-shell.ts`、迁 `automations.terminal.run` 直连 HC）由 `#24 06` 一次吸收，其 `TerminalApproval.tsx` 简化由 `#24 08` 同步落位（`#28 02` 其余 CLI/Engine 单测随 Wave 2 同波收口）。
  - **C04**：`03` 删 `ProtectedLaunchDialog.tsx` 并收拢 `LaunchMenu.tsx` 后，按 `#28 03 → #21 09 → UX11/UI06` 交接；最终由 UX11/UI06 的同一写者 将环境选择控件统一收口为 `@huhu/ui <Select>` 并保留稳定定位器。
  - **C07 / C08**：`06` 在 `#24 07` 之后串行写入 `scripts/check-lint-rules.mjs`；`05` 在 `UX 01` 锁定 D07 词表且 Wave 5 完成后一次写准全部产品/指南文档；`07` 重写 `linux-environment.spec.ts` / `automation-linux-approval-revoke.spec.ts` / `acceptance.spec.ts:1710` 时显式预置 `#25` 插件偏好（`homecli`/`safe`/`mcp`），并将 `automation-linux-approval-revoke.spec.ts` 适配至 `#24` `PlanService` 能力与定位器，保持 `packaged.spec.ts` 精确 6 用例。
  - **C09**：本单 `08` 终验、打包、三平台 CI、根 `evidence.md` 与 `dev-archive` 汇入统一批次 Wave 7 单一候选冻结与下一个正式补丁发布。
  - **结构性重构铁律（D03 / 批次 C11，2026-12-07 强化）**：无需任何兼容性，代码是最新的证据；不允许保留任何冗余残旧兼容代码导致代码膨胀，遇到设计模式或架构存在问题时严禁打补丁修补，必须直接全面重构重建并同提交清零旧实现。

---

## 票据总表

| 票据 | 交付摘要 | 直接依赖与必需产物 | 独占写入范围 |
| --- | --- | --- | --- |
| [01 合约、内核与 HomeCLI 统一 HC 引擎](tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md) | 删 `native/agent-pty/` 与双层 PTY/管道代理/遮蔽，统一 `SessionsService` 直连 HC、`output` 明文透传与重启可重读、桌面专用 `environment` 合并进 `launchInWorkspace`/`launch`、注册 `homecliTerminal` 内部服务 | 无 | `native/`、`packages/contracts`、`packages/kernel/src/permissions.ts`、`plugins/homecli/{huhu-plugin.json,src/shared/shell.ts,src/engine/**}`、`plugins/homecli/test/{sessions,tool-exposure,protected-launch,linux-interactive-program}.test.ts` |
| [02 Automations 直连 HC 环境变量交付与审批简化](tasks/02-automations-direct-hc-env-and-approval-simplification.md) | 删 `approved-linux-shell.ts` 与原生取消/释放状态机，统一定时与外部批准规则经 `homecliTerminal.launch` 直传 HC，简化 `TerminalApproval.tsx`，更新自动化/CLI/Engine 单测 | [01](tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md) 的 `homecliTerminal` 服务、精简后合约及明文 `sessions.output` | `plugins/automations/src/{engine/{approved-linux-shell,terminal-environment,service,index}.ts,ui/TerminalApproval.tsx}`、`plugins/automations/test/{service,rule-operations}.test.ts`、`apps/cli/test/approved-terminal.test.ts`、`apps/engine/test/{module-credential-host,web-share,engine}.test.ts` |
| [03 HomeCLI 工作台 UI 收拢](tasks/03-homecli-workbench-ui-convergence.md) | 删 `ProtectedLaunchDialog.tsx` 与 `"使用启动环境…"`，在 `LaunchMenu.tsx` 既有「启动选项」复用 `.homecli-launch-field` 下拉选启动环境走统一 `launchInWorkspace`，澄清设置提示 | [01](tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md) 的无 `nativeAvailable` 列表契约与统一 `launchInWorkspace` 契约 | `plugins/homecli/src/ui/{ProtectedLaunchDialog,LaunchMenu,HomecliModule,AgentEnvironmentSettings,HomecliSettingsPage}.tsx`、`plugins/homecli/test/workbench-motion.test.tsx` |
| [04 交付链清理：桌面与 Server 打包、启动器、CI 与三方许可](tasks/04-delivery-chain-packaging-ci-and-notices-cleanup.md) | 移除桌面/Server helper 复制、旧环境变量、`knip` 项、三份 CI 的 Go 步骤与过时三方许可，重生成 `THIRD_PARTY_NOTICES.md`，`after-pack.cjs` 增设打包负向门禁 | [01](tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md) 删除 `native/agent-pty/` 与 `protected-launch-helper.cjs` | `apps/desktop/{electron-builder.yml,scripts/{before,after}-pack.cjs,src/main/engine-supervisor.ts,resources/bin/huhu,test/engine-supervisor.test.ts}`、`apps/server/{scripts/package.mjs,bin/huhu}`、`knip.json`、`.github/workflows/{ci,release,preview-platforms}.yml`、`docs/upstream/ledger.md`、`THIRD_PARTY_NOTICES.md` |
| [05 文档、huhu-guide 与 MCP 接入指南对齐](tasks/05-docs-huhu-guide-and-mcp-alignment.md) | 更新 `README.md`、`docs/mcp.md` 与 `skills/huhu-guide/`，清晰文档化交互输入、启动环境、无人值守三种方式、明文终端语义与 MCP 网关边界 | [01](tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md) 的最终能力清单 + [03](tasks/03-homecli-workbench-ui-convergence.md) 的最终工作台交互文案 | `README.md`、`docs/mcp.md`、`skills/huhu-guide/{SKILL.md,references/{cli,mcp}.md}` |
| [06 HomeCLI 终端架构回归护栏](tasks/06-homecli-terminal-architecture-guardrails.md) | 落地限定 HomeCLI 范围的 `oxlint` 规则（+ `check-lint-rules.mjs` 反证）与 `scripts/check-homecli-terminal-boundary.mjs`（+ `.test.mjs` 单测），接入根 `lint` 与 `test` | [01](tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md) 清理后的 HomeCLI 源码 + [04](tasks/04-delivery-chain-packaging-ci-and-notices-cleanup.md) 清理后的交付链配置 | `oxlint.json`、`package.json`（`lint`/`test` 行）、`scripts/{lint-homecli-terminal.mjs,check-lint-rules.mjs,check-homecli-terminal-boundary.mjs,check-homecli-terminal-boundary.test.mjs}` |
| [07 E2E 规格与候选验收脚本全面改写](tasks/07-e2e-and-acceptance-suite-rewrite.md) | 反转包内 helper 断言为不存在（保持 `packaged.spec.ts` 精确 6 用例），以零 Go Node/POSIX 探针重写 `linux-environment.spec.ts`，同步改写自动化/Windows/机器/SSH 规格与 `accept-linux-candidate.sh` | [02](tasks/02-automations-direct-hc-env-and-approval-simplification.md) 自动化 API + [03](tasks/03-homecli-workbench-ui-convergence.md) `LaunchMenu` 定位器 + [04](tasks/04-delivery-chain-packaging-ci-and-notices-cleanup.md) 打包输出结构 | `tests/e2e/helpers/{launch.ts,candidate-package.ts,interactive-terminal-probe.mjs}`、`tests/e2e/packaged/packaged.spec.ts`、`tests/e2e/workflows/{linux-server-package,automation-linux-environment,automation-linux-approval-revoke,acceptance}.spec.ts`、`tests/e2e/agents/{linux-environment,homecli-machines}.spec.ts`、`tests/e2e/shell.spec.ts`（L2501-2617）、`tests/e2e/ssh/independent-runtime.spec.ts`（L29）、`scripts/accept-linux-candidate.sh` |
| [08 整合全量验证、实包启动取证、三平台 CI 核验与归档收尾](tasks/08-integrated-verification-packaged-evidence-and-closeout.md) | Lead 回收临时资源后在干净 detached worktree 串行执行全量 lint/knip/typecheck/领域不变量/单测/E2E、构建并实启桌面包与 Server 包、核验三平台 CI、输出 `evidence.md`（含四项强制证据）、更新长期 notes 并归档 | [05](tasks/05-docs-huhu-guide-and-mcp-alignment.md)、[06](tasks/06-homecli-terminal-architecture-guardrails.md)、[07](tasks/07-e2e-and-acceptance-suite-rewrite.md) 全部合入集成分支 | 整合分支回归修复、`evidence.md`、`.agents/dev/notes/{index.md,context/{agent-launch,tasks-and-automations,mcp-gateway}.md}`、`.agents/dev/context/environment.md`、归档收尾 |

---

## 依赖 DAG

```mermaid
flowchart TD
  T01["01 合约、内核与 HomeCLI 统一 HC 引擎"]
  T02["02 Automations 直连 HC 与审批简化"]
  T03["03 HomeCLI 工作台 UI 收拢"]
  T04["04 交付链、打包、CI 与许可清理"]
  T05["05 文档、huhu-guide 与 MCP 对齐"]
  T06["06 HomeCLI 架构回归护栏"]
  T07["07 E2E 规格与验收脚本改写"]
  T08["08 整合全量验证、实包取证、CI 与归档"]

  T01 --> T02
  T01 --> T03
  T01 --> T04
  T01 --> T05
  T03 --> T05
  T01 --> T06
  T04 --> T06
  T02 --> T07
  T03 --> T07
  T04 --> T07
  T05 --> T08
  T06 --> T08
  T07 --> T08
```

---

## 诚实整合边界与分波次编排（受本机资源约束）

本重构跨 `packages/contracts`、`packages/kernel`、`plugins/homecli`、`plugins/automations`、`apps/desktop`、`apps/server` 与 CI：
- 按未发布零兼容原则（D03），`01` 一次移除旧跨包契约并切换为新接口，不搭建临时兼容桥接；因此从 `01` 提交到 `02`、`03`、`04` 合入同一集成分支（如 `feat/issue-28-unified-hc-terminal`）之间的中间提交**允许暂时无法全仓 typecheck**，不标为可交付状态；
- 所有独立实施者仅运行各自票据内的定向单测（每次 1 文件，且任一时刻仅 1 个重负载运行），不运行构建、打包、全仓 typecheck、全仓 lint 或 Playwright E2E；
- 资源编排严格遵守本机上限（最多 3 个额外 worktree，每次启动前核对 `MemAvailable ≥ 12 GiB` / 重负载 `≥ 20 GiB`）：

| 波次 | 执行票据 | 并行度与 Worktree 分配 | 合入与回收检查点 |
| --- | --- | --- | --- |
| **Wave 1（先导串行）** | `01` | 1 个集成 worktree（串行稳定共享契约与核心引擎） | 合入集成分支，复核 `sessions.test.ts` 与 `tool-exposure.test.ts` 通过 |
| **Wave 2（最多 3 路并行）** | `02`、`03`、`04` | 基于 Wave 1 集成分支分出 3 个互斥 worktree（写入文件 100% 不重叠，不超 3 额外 worktree 上限；定向单测排队串行） | 逐一合入集成分支后立即回收 Wave 2 worker 与 worktree，确认零跨包断口 |
| **Wave 3（最多 3 路并行）** | `05`、`06`、`07` | 基于 Wave 2 集成分支分出 3 个互斥 worktree（文档 / 护栏 / E2E 规格写入 100% 不重叠；脚本校验串行执行） | 逐一合入集成分支，**回收全部临时 worker 与所有额外 worktree** |
| **Wave 4（Lead 串行终验）** | `08` | 单一干净 detached 验收 worktree，Lead 独占串行执行（`MemAvailable ≥ 20 GiB`） | 全量校验 + 实包构建与实启 + 三平台 CI 核验 + `evidence.md` + notes 更新 + 归档收尾 |

---

## 规格覆盖矩阵

从 [spec.md](spec.md) 逐项反查实现归属与验证归属，确保无遗漏、无重复越界责任：

| 规格要求 / Issue #28 验收项 | 实现归属 | 验证归属与真实入口 |
| --- | --- | --- |
| **S01 / A1** 单一 HC 后端、无嵌套 PTY、包内无 helper、HC 实际 `argv` 证明 | `01`（引擎与删 `native/agent-pty`）、`02`（自动化直传）、`04`（打包与 CI） | `01`/`02` 单测 + `07` 改写 `linux-environment`/`automation-linux-environment`/`packaged`/`linux-server-package` + `08` 实跑、实包内容核对与 Windows/Linux CI 核验 |
| **S02 / A2** 本地与远端普通交互、带启动环境统一启动、原生回显/关回显 | `01`（统一 `launch`/`launchInWorkspace`）、`03`（`LaunchMenu` 内联选择与去弹窗） | `01` `sessions.test.ts` + `03` `workbench-motion.test.tsx` + `07`/`08` `linux-environment.spec.ts`、`homecli-machines.spec.ts`、`homecli-candidate.spec.ts` |
| **S03 / A3** 手工输入与启动环境明文三端一致、Engine 重启重读存活会话输出 | `01`（去 `redactSecrets`/`nativeStatus` 拒读/重启失表拒读）、`02`（明文写入运行记录） | `01` `sessions.test.ts` + `02` `approved-terminal.test.ts` + `07`/`08` `linux-environment.spec.ts`（含重启 Engine 重连重读）、`shell.spec.ts` |
| **S04 / A4** 自动化无人值守执行、同请求幂等、变量轮换、去 `sessions.release`/`terminalReleasePending` | `01`（删 `release`、提供 `homecliTerminal`）、`02`（简化 `terminal-environment`/`service`/`TerminalApproval`） | `02` `service.test.ts` / `approved-terminal.test.ts` / `module-credential-host.test.ts` + `07`/`08` `automation-linux-environment.spec.ts`、`automation-linux-approval-revoke.spec.ts`、`acceptance.spec.ts` |
| **S05 / A5** 外部 `hc` worker 发现与既有会话重附着 | `01`（保留 `workbench-agents.ts`/`terminal-bridge.ts`/`launch-binding.ts`） | `08` `homecli-candidate.spec.ts`、`homecli-machines.spec.ts` 与 `external-agent-desktop.spec.ts` |
| **S06 / A5** 受控 Codex 任务派遣、问答、停止与回执（`#17` 联测） | `01`（保留 `codex-dispatch` 与 `ELECTRON_RUN_AS_NODE=1`）、`04`（保留 `HUHU_CODEX_DISPATCH_HELPER` / `HUHU_NODE_BIN`） | `01` `sessions.test.ts` + `08` `task-journey.spec.ts`（配 `HUHU_CODEX_DISPATCH_BIN`） |
| **S07 / A5** MCP 网关工具开放与未开放双态、外部传入 `environment` 拒权 | `01`（`externalLaunch` 守卫与删 3 旧能力） | `01` `tool-exposure.test.ts` + `07`/`08` `linux-environment.spec.ts` + `08` `dev-formal-verify-huhu-domains/check.mjs` |
| **S08** 工作台、`README.md`、`docs/mcp.md`、`skills/huhu-guide/` 与三方许可对齐 | `03`（UI）、`04`（`ledger.md` + `THIRD_PARTY_NOTICES.md`）、`05`（产品与指南文档） | `04` `gen-notices.mjs` + `05` 检索与 `bundled-skills` 单测 + `08` 实包 `smoke-cli.sh` (`huhu --skill`) |
| **S09 / A6** 桌面/Server 打包与启动器清理、去 Go CI、实包启动与负向断言 | `04`（打包配置、`after-pack.cjs`、CI）、`07`（负向包断言与 `accept-linux-candidate.sh`） | `04` `engine-supervisor.test.ts` + `08` 桌面 AppImage 与 Linux Server 实包构建及实启、`accept-linux-candidate.sh`、`linux-server-package.spec.ts`、三平台 CI |
| **S10 / A6** 限定 HomeCLI 范围的架构回归护栏与防复发反证 | `06`（`oxlint` + `lint-homecli-terminal.mjs` + `check-homecli-terminal-boundary.mjs`） | `06` `check-lint-rules.mjs` 与 `check-homecli-terminal-boundary.test.mjs` + `08` 全仓 `pnpm lint` 与 `pnpm test` |
| **A7** Issue #28 四项交付证据、长期知识更新与归档收尾 | `08` | `08` 唯一根 `evidence.md` + `.agents/dev/notes/` 更新 + `dev-archive` + `origin/main` 与资源回收复核 |

---

## 完成边界

- **整合负责人**：Lead（主会话）负责各波次合入、冲突解决、全量验证、实包取证、三平台 CI 核验、根 `evidence.md` 与最终归档。
- **通过判据**：`01`–`07` 全部合入集成分支且 [08](tasks/08-integrated-verification-packaged-evidence-and-closeout.md) 的 A1–A7 全部满足真实运行/制品证据（非静态自述、非把未运行的 Windows 实机 E2E 记为通过）。
- **批次交接。** 全部八张实施票待开工，启动提示生效后从 01 开始。#28 06 交根 lint 给 UI08，03 的启动环境选择与共享终端由 UX11/UI06 接手；08 与 UI09 共用真包和会话证据。[批次状态](../2026-12-05-program-issues-21-24-25/handoff.md)
