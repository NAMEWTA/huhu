# Tasks 待办复刻、工作台动效、全项目效率与 Home CLI 持久 Space：同批交付

四个 Change 分三个阶段交付：

- **阶段一**：Tasks 改为「接下来 + 多级分类 + 前置解锁 + Agent 派发准入」的待办；16 项工作台交互覆盖全部前端模块。
- **阶段二**：以阶段一验收通过的提交为基线做效率优化，不改变任何界面、交互和动效。
- **阶段三**：在阶段一、阶段二及其在途开发与验收全部完成后，以阶段二验收通过的提交为基线，独立推进 Home CLI 持久 Space（机器 → 项目 Space → 工作树 → 会话、跨树分栏、外部 HC 归属、全项目共享文件树与 Orca 提交图谱／Vault 同步对比、Space 识别色与紧凑菜单、机器管理与一键检测更新 HC、会话状态色标）。本阶段**不与前两阶段组合或穿插开发**，不改变阶段一／二的顺序与阶段二效率结算口径。

终点是本地实现，并在 Linux 上对各阶段最终候选完成验证（阶段三验收通过的候选即全批最终候选）。发布仍按三平台 CI 出包（[Huhu 工作方式](../../../../../../skills/dev-huhu-mode/SKILL.md)）。是否提交、推送、发版由用户另行指示。

## 当前接续点

**2026-12-04 阶段三签收，全批完成。** `homecli-persistent-spaces` 的 10 票合入同一候选。最终候选 `d16f1475` 在 Linux 上通过以下验收：

- 完整套件，跑在产品代码相同的 `1cf89f5d` 上；
- 16 个打包验收模式；
- hc08 的 A1–A18 逐项结论；
- 与原型 v5 的 23 个状态截图对照。

验收后以 `6178646a` 合入 `main`。阶段三的检出、分支、worker 和测试遗留的私有 Core 均已回收。未验证范围见各成员报告：真实独立服务器、HC 官方发行升级、强制颜色截图，以及 Windows 与 macOS。[整体验收](evidence.md) · [hc08](../feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md)

**2026-12-04 阶段二签收（X4）。** ef21 在阶段二候选 `7ce75818` 上验收通过：完整套件全绿，D12 视觉、交互与动效重放与阶段一一致；三项效率目标整体未达到，已如实结算。签收提交是该候选的直接后继，只改文档与 `scripts/smoke-linux.sh` 的进程组清理（同一 AppImage 复测）。阶段三 `homecli-persistent-spaces` 以此为唯一代码基线。[ef21](../refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md) · [效率整体验收](../refactor_2026-12-01-whole-project-efficiency/evidence.md)

**2026-12-03 阶段一签收（X3）。** nx10 与 mo11 在同一候选 7 `9b593014` 上验收通过，只改验收脚本计数的 `9eb5a629` 为阶段一基线。阶段二在该提交上结算。[nx10](../feature_2026-12-02-tasks-nexttodo/evidences/10-integrated-acceptance.md) · [mo11](../feature_2026-12-02-workbench-interaction-motion/evidences/11-integration.md)

2026-12-03，按用户指示将 [homecli-persistent-spaces](../feature_2026-12-03-homecli-persistent-spaces/plan.md)（`hc`，10 票）编排为本批次最后一个 Change（阶段三），排在已有阶段一、阶段二及其在途开发之后独立推进，无需与前两阶段组合；同日用户已确认原型 v5（`fd8aa7a8…`）。当前没有待用户决定的事项。[批次决定 Q5 / Q6 / B9](decisions.md#q5)

- **阶段一与阶段二（已在途推进，保持原计划不变）：** 2026-12-02 的原型 v2 与 Q1–Q4 均已确认，原起步动作 0 已完成（`af60d6a8`、`9489bc4d` 均已入 `main`）。截至 2026-12-03，阶段一与阶段二正在集成分支 `feat/tasks-motion-efficiency`（`/home/wta/projects/huhu-program-work`，HEAD `e585700f`）与验收检出 `.agents/dev/worktree/huhu-s1` 推进：`nx01–09`、`mo01–10` 已落地并存有验收草稿，`ef01–20` 域优化在途，`nx10`、`mo11`、`ef21` 尚待最终签收。具体执行接续以该分支工作树与[主题记录](../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/topic.md)为准。
- **阶段三（2026-12-03 记录的派发前置，已于 2026-12-04 完成）：**
  - **等代码基线（X4）：** 必须等阶段二候选验收通过（`ef21` 签收）后再以其提交为基线启动，不与阶段一、二并行或穿插。
  - **原型已确认（Q6）：** `homecli-persistent-spaces` 的规格、设计、10 票已入仓（`9489bc4d`），原型 v5（`fd8aa7a8…`）已于 2026-12-03 确认（[批次 Q6](decisions.md#q6)、[走查记录](../feature_2026-12-03-homecli-persistent-spaces/prototype-review.md#用户确认)），阶段三界面实施与视觉验收直接以该版为准。
  - **X4 解除后的起步前沿：** `hc01`、`hc06`、`hc09` 三票无票内前置，按[资源](#资源与当前派发)回收前两阶段检出并复测后开工（建议优先 `hc01` 建立持久项目入口）；其余票按 `hc01 → hc02 → hc03 → hc04 → hc07`、`hc09 → hc10`、`hc03/09/10 → hc05`、`hc05/06/07 → hc08` 推进。
- **主分支同步点：** 阶段二收口合入 `main` 或切出阶段三检出前，确认已包含本批次文档的最新修订。

## 成员

| 成员 | 阶段 | 交付 | 现状 |
| --- | --- | --- | --- |
| [tasks-nexttodo](../feature_2026-12-02-tasks-nexttodo/plan.md)（nx） | 一 | 10 票：二态完成、多级分类取代 `project`、前置与可做清单、接下来工作区、关系图、复制与批量、派发准入、月历与提醒、外部入口、整体验收 | 原型 v2（`022fdffd`）已确认；`nx01–09` 实施与草稿报告在 `feat/tasks-motion-efficiency`，`nx10` 候选验收待收口。[进度](../feature_2026-12-02-tasks-nexttodo/progress.md) |
| [workbench-interaction-motion](../feature_2026-12-02-workbench-interaction-motion/plan.md)（mo） | 一 | 11 票：01–07 首批落地，并把各项交互交付为 `packages/ui` 原语；08–10 接入其余模块；11 整合 | 原型 v2（`05a7806c`）已确认；`mo01–10` 实施与草稿报告在 `feat/tasks-motion-efficiency`，`mo11` 候选验收待收口。[走查](../feature_2026-12-02-workbench-interaction-motion/prototype-review.md) |
| [whole-project-efficiency](../refactor_2026-12-01-whole-project-efficiency/plan.md)（ef） | 二 | 21 票：以阶段一提交为基线的清点、基线、各领域优化、证明闭合与结算 | 阶段二候选 `7ce75818` 验收通过（X4），三项目标整体未达到。[整体验收](../refactor_2026-12-01-whole-project-efficiency/evidence.md) |
| [homecli-persistent-spaces](../feature_2026-12-03-homecli-persistent-spaces/plan.md)（hc） | 三 | 10 票：机器持久 Space 与识别色／机器行／菜单（01）、Git 项目与多 worktree（02）、检出可靠启动（03）、外部 HC 归属与会话筛选／色标（04）、跨树分栏与焦点（05）、收起／中断／终止与租约（06）、远端断线重连与一键检测更新 HC（07）、全项目文件树与图标（09）、共用 Orca 提交图谱与 Vault 同步对比（10）、双机／桌面／邀请 Web 组合验收（08） | 最终候选 `d16f1475` 验收通过（阶段三签收），合入 `main` `6178646a`。[整体验收](../feature_2026-12-03-homecli-persistent-spaces/evidence.md) |

## 顺序与依据

成员内部依赖沿用各自计划。跨 Change 与跨阶段的边如下：

| 编号 | 上游产物 → 下游动作 | 核实解除条件 |
| --- | --- | --- |
| X1 | mo01（同级渐变、抽屉）、mo02（推入/分栏）、mo03（居中弹窗、确认、行左滑）、mo05（排序）的 `packages/ui` 原语 → nx04、nx05、nx06 的界面接入 | 对应 mo 票报告记录了合入提交，`packages/ui` 导出这些原语（[B1](decisions.md#b1)） |
| X2 | 同上原语 + mo07 分步条 → mo08–10 接入其余模块 | 同上 |
| X3 | nx10 + mo11 在同一候选上验收通过 → 该提交成为阶段一基线 | 两份整合报告引用同一提交 |
| X4 | ef21 阶段二候选验收通过（含阶段一视觉与动效等价重放）→ 该提交成为阶段三 `homecli-persistent-spaces` 的唯一代码基线 | `ef21` 验收报告签收并记录冻结的阶段二候选提交（[Q5](decisions.md#q5)、[B9](decisions.md#b9)） |

### 阶段一

不需要等待、但整合时要回归的交汇：

- SystemDeleteDialog 由 mo03 修改，nx06 只调用（[B2](decisions.md#b2)）；
- Inbox 转任务：nx09 只改 `tasks.create` 的输入（`folderId`），保留 ef05 已落地的领域读口和 N5，mo02/03 只改呈现；
- 每个测试文件只有一个写者：`task-journey.spec.ts` 归 nx，`compact-inbox.spec.ts` 归 mo，`perf.spec.ts` 在阶段一由 mo11 追加交互旅程，阶段二归 ef。不同票改同一 spec 时由 Lead 按合入顺序串行。

**先后。** 关键路径是 nx01/02 → nx03 → nx04…09 → nx10。nx01、nx02 最先开工。mo01、mo02、mo03、mo05 与 nx01–03 并行，在 nx04 需要前就位。mo08–10 三张互不依赖，名额允许时并行。

### 阶段二

效率 Change 在阶段一提交上依次执行：ef02 取正式基线（含 Tasks 与 16 项交互旅程），ef01、ef20 重做清点（[B7](decisions.md#b7)），再推进 03–19 各领域。任何优化都要用连续帧与终态对照证明界面不变（ef D12）。懒加载类优化另受 [B5](decisions.md#b5) 约束。

### 阶段三

`homecli-persistent-spaces` 在阶段二基线提交（X4）之上独立推进，**不与阶段一、二组合或穿插开发**，也不重开阶段二效率基线与倍率结算（[Q5](decisions.md#q5)、[B9](decisions.md#b9)）。

**对前两阶段成果的承接边界：**

- **动效原语与保活（承接阶段一 `mo01–10`）：** 阶段三改动 `HomecliModule.tsx`、`notes`、`ssh`、`versioning` 与 `packages/ui` 时，直接沿用阶段一已交付的 `packages/ui` 交互原语（弹窗 05、删除确认 07、抽屉 06、滑动分类 09、行左滑 13、同级渐变 03）及终端标签例外、跨页终端保活，不另写过渡或回退已有保活语义。
- **引擎效率与释放边界（承接阶段二 `ef12`、`ef16`、`ef19`）：** `hc03/04/06/07` 改动 `plugins/homecli/src/engine/`、`hc10` 改动 `plugins/versioning/src/engine/` 时，保留阶段二已验证的热路径优化（如 `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析点查）与资源释放不变量。
- **一次切换与共享抽取（`hc09`、`hc10`）：** 提取共享文件树行与图标到 `@huhu/ui` 接入笔记、Home CLI、SSH 和变更树，以及接入 Orca 提交图谱与 Vault 同步对比时，同批删除被替换的旧平铺渲染，同时保留各插件专有业务操作。

**阶段三内部先后与写者归属：**

- **关键路径：** `hc01 → hc02 → hc03 → hc04 → hc07 → hc08`。
- **并行支线：** `hc09 → hc10`（共享文件树与图谱）及 `hc06`（收起／中断／终止与租约）均无票内前置，可在 X4 解除后与 `hc01` 同批启动；`hc03`、`hc09`、`hc10` 齐备后进入 `hc05`（跨工作树分栏与焦点）；`hc05`、`hc06`、`hc07` 全部合入后进入 `hc08`（本 Change 整合验收 A1–A18）。
- **单写者约束：** `hc03`、`hc06`、`hc07` 均触及目标机服务（`target-workspaces.ts` 等），`hc04` 与 `hc05` 分别拥有会话集合（`workbench-agents.ts`）与主工作台焦点路由（`HomecliModule.tsx`／`WorkspaceCanvas.tsx`），共用 E2E 文件（`homecli-machines.spec.ts`、`homecli-terminal-canvas.spec.ts`、`homecli-workbench-tools.spec.ts`）同一时刻只由一名写入者编辑并按合入顺序串行。

```mermaid
flowchart LR
  subgraph P1["阶段一"]
    n12["nx01/02"] --> n3["nx03"] --> n49["nx04–09"] --> n10["nx10"]
    m1["mo01/02/03/05/07 原语"] --> m810["mo08–10"] --> m11["mo11"]
    m1 -. X1 .-> n49
    m1 --> m4["mo04/06"]
    m4 --> m11
  end
  n10 & m11 -. X3 .-> B1["阶段一基线提交"]
  subgraph P2["阶段二"]
    B1 --> e2["ef02 基线 / ef01·20 清点"] --> e319["ef03–19"] --> e21["ef21 结算"]
  end
  e21 -. X4 .-> B2["阶段二基线提交"]
  subgraph P3["阶段三（独立顺延）"]
    B2 --> h1["hc01"] --> h2["hc02"] --> h3["hc03"] --> h4["hc04"] --> h7["hc07"]
    B2 --> h9["hc09"] --> h10["hc10"]
    B2 --> h6["hc06"]
    h3 & h9 & h10 --> h5["hc05"]
    h5 & h6 & h7 --> h8["hc08 整合验收"]
  end
```

## 资源与当前派发

执行主机 `wta-ubuntu`，整机一个资源池。上限沿用[项目指令](../../../../../../../AGENTS.md)与[环境记录](../../../../context/environment.md)：会话为 1 个 Lead 加 6 个 worker，worktree 为主检出加 3 个，重负载同时只跑 1 项。成员之间共用这份预算。

2026-12-03 实测：`MemAvailable` 约 23 GiB，`/` 可用 129 GiB（55%），inode 使用率 17%。当前 4 个 worktree 名额已满（主检出 `/home/wta/projects/huhu` + 3 个额外检出：`/home/wta/projects/huhu-program-work`、`.agents/dev/worktree/huhu-base`、`.agents/dev/worktree/huhu-s1`），且阶段一／二在途验证占用重负载名额；另存在不属于 Huhu 的项目会话（`huhucapture`），其内存消耗已计入 `MemAvailable`。因此当前不得为阶段三新建检出或启动 worker。

阶段一的建议预留（历史参考，当前已进入 `huhu-program-work`／`huhu-s1` 整合与验收）：

| 检出 | 用途 | worker 上限 |
| --- | --- | --- |
| `wave-tasks` | nx01→02→03 串行改同一份 v3 契约，之后 nx04–09 按票并行 | 2 |
| `wave-motion` | mo01、02、03、05、07 原语，随后 mo04、06 | 2 |
| `wave-motion-adopt` | mo08–10 模块接入（原语合入后） | 1–2 |

阶段二回收前序实施检出与 worker，使用 `wave-eff`（或复用当前 `huhu-program-work`）。基线和 A/B 采样要求机器安静，采样期间不派发构建类动作。

**阶段三预留（须在阶段二完成并回收前两阶段全部额外检出、worker 及残留 `herdr-core`／Electron 进程后，由 Lead 复测再派发）：**

| 检出 | 用途 | worker 上限 |
| --- | --- | --- |
| `wave-hc-core` | `hc01 → hc02 → hc03 → hc04 → hc07`（Space／工作树／启动／外部归属／断线重连主链） | 2 |
| `wave-hc-views` | `hc09 → hc10`（共享文件树与 Orca 图谱／Vault 对比），随后承接 `hc05` 跨树分栏与焦点 | 2 |
| `wave-hc-controls` | `hc06`（收起／中断／终止与租约）；合入后转为阶段三整合与 `hc08` 验收检出 | 1–2 |

阶段三的隔离双机 HC 与 PTY 验收结束后，须核查临时 Vault 衍生的私有 `herdr-core serve` 与子进程均已退出，避免残留进程推高整机负载。

## 整体验收

**阶段一候选。** 全部 nx 与 mo 票合入后，在一个验收 worktree 冻结同一提交，按项目规则各跑一次完整套件：逐包类型检查、Vitest（≤3 worker）、Playwright（1 worker）、打包。在这个候选上依次取得：

1. **nx10**：干净 Vault 中 UI、CLI/MCP、Inbox、自动化发生与提醒中心返回同一任务 ID，Linux 真实渲染与原件和确认原型并排对照；
2. **mo11**：16 项交互在全部模块、Electron 和独立 Web 中的终态、正常播放轨迹、减少动效，以及首次反馈 P95、慢帧、长任务；
3. **组合场景**：窄屏打开 Tasks，以渐变切到「已完成」，推入一项 Agent 任务的详情并返回原行；居中弹出筛选，应用后列表更新；删除一个含跨夹依赖的分类，确认框按回执收行；Inbox 转任务后，在已打开的 Tasks 页直接出现。

通过后，这个提交就是阶段二的基线。

**阶段二候选。** ef 票合入后冻结新候选，再各跑一次完整套件，取得 ef21 的三项目标结算和四种安装包。同时在这个候选上重放第 1–3 项的视觉、交互与动效检查，结果必须与阶段一一致。通过后，这个提交就是阶段三的基线（X4）。

**阶段三候选（本批次最终候选）。** 全部 `hc01–hc10` 合入阶段二基线后，先回收阶段三实施 worker，在一个验收 worktree 冻结同一提交，串行各跑一次完整套件：逐包类型检查、Vitest（≤3 worker）、Playwright（1 worker）、打包。在这个候选上取得：

1. **hc08（A1–A18 完整闭环）**：在真实桌面、本机与隔离远端 HC、独立 `hc` 命令行与获准邀请 Web 上，逐项核对空 Space 持久化、多 worktree 识别与跨树并排分栏、外部 HC 归属与未归类转常用、收起／中断／终止与单写者租约、远端断线重连与地址复用、既有入口及权限（含 A8 覆盖的工作树、审查、Tasks／Automations、模板环境与命令面板）、全项目共享文件树与图标（Notes／Home CLI／SSH／变更树）、Orca 提交图谱与 Vault 同步对比、Space 稳定识别色、文件标题栏分支图标、单行机器管理与连接重试、全部会话筛选分组、Space 紧凑菜单、所属机器一键「检测与更新」HC，以及四种会话状态色标（含明暗主题与强制颜色）；
2. **Linux 视觉对照**：截取真实应用渲染截图，与已确认的 `homecli-persistent-spaces` 原型 v5（`fd8aa7a8…`，见 [Q6](decisions.md#q6)）逐页并排视觉对照验收。

阶段三**不追加与阶段一、二的跨 Change 组合新业务场景**，也**不重跑阶段二的效率基线与倍率结算**；阶段一、二原有验收与效率结算保持有效，阶段三以 `hc08`（含 A8 既有入口）与最终候选全量套件确认零回归。

三平台安装包由 CI 产出，Linux 本机验证（发布范围不因验证范围缩小）。各成员的报告写在原处；三个阶段全部通过后在本目录写唯一的 `evidence.md`，只引用成员报告，不复制正文。
