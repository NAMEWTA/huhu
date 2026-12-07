# Huhu 七项 Change 统一编排

[启动提示词](goal.md) · [当前票据与接续点](handoff.md) · [原型导航](prototypes.html)

本批次共 **7 个成员、61 张票**。成员清单也是发布、验收、归档和关单的范围；归档时逐目录移动，保留其余独立 Change。五个 GitHub Issue、全仓 UX/Apple 动效和核心 UI 契约在一个候选上交付。

1. **[#25 插件默认启停](../2026-12-05-issue-25-plugin-default-enabled/brief.md)**（7 票：01–07）
2. **[#24 通用定时重构](../2026-12-05-issue-24-automations-refactor/brief.md)**（9 票：01–09）
3. **[#21 Web/H5 统一 Host](../2026-12-05-issue-21-web-h5-unified-host/brief.md)**（10 票：01–10）
4. **[#27 任务分类与详情](../2026-12-05-issue-27-task-tree-and-detail/brief.md)**（6 票：01–06）
5. **[#28 HomeCLI 统一 Herdr Core 终端后端重构](../2026-12-06-issue-28-homecli-unified-hc-terminal/brief.md)**（8 票：01–08，2026-12-06 并入）
6. **[全仓 UX 深修与 Apple 级状态变化动效](../2026-12-06-whole-project-ux-and-apple-motion/brief.md)**（12 票：01–12，2026-12-06 并入）
7. **[核心 UI 与插件前端契约](../2026-12-07-core-ui-plugin-contract/plan.md)**（9 票，UI01–09，2026-12-07 并入）

**完成条件。** 七项规格各自达标。在同一冻结候选串行完成 Linux 全套、桌面及 Web/H5 走查、专业渲染、性能、实包和独立审查。推送发布提交并由 CI 交付 Windows x64、macOS arm64、Linux x64 桌面安装包与 Linux amd64 Server/Web 制品。公开 Release 并核验校验和之后，归档七个成员和本批次，推送独立归档提交，关闭五个对应 Issue，回收本任务资源。

- **审查基线。** 2026-12-07 读取 [main@18aa6be](https://github.com/NAMEWTA/huhu/commit/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8)。自 `b2b1352b` 起五次提交只修改 `.agents/`，本批次的生产代码、测试与工作流树一致。状态按本次读取的分票证据、Issue 和 Release 计算。后续启动先对实际 main 重算。[本轮审查与历史记录](review.md)
- **历史协作记录**：[三项文档协作](../../../system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md) · [#27 与四项原型协作](../../../system/herdr-core/2026-12-05-issue-27-batch-prototypes/topic.md) · [四项实施派发清单](../../../system/herdr-core/2026-12-05-four-issue-delivery/manifest.tsv)
- **项目约束、团队与发布手册**：[项目指令](../../../../AGENTS.md) · [环境记录](../../context/environment.md) · [全 GPT 团队](../../context/team/huhu-development-gpt.md) · [混合团队](../../context/team/huhu-development.md) · [发布手册](../../deploy/github/runbook.md)

---

## 当前接续点

**61 票中，14 票有完成证据，4 票代码已入待验，9 票部分完成，34 票未开工。** UX01 已做原型与 23/23 浏览器走查，归入部分完成。核心 UI 的九张票属于产品实施与终验，原型签收单列。22 份已有分票报告内含阶段记录，七成员均尚无根验收报告。#21、#24、#25、#27、#28 均 OPEN 且为零评论。最新公开正式版为 v0.0.3，核验时未发现正式 v0.0.4 标签。发布前重新查标签和正式版，采用可用的下一个补丁号。[逐票接续](handoff.md)

> [!IMPORTANT]
> **纠偏说明**：`UX & Apple 动效` 的 [原始来源说明](../2026-12-06-whole-project-ux-and-apple-motion/source/request.md) 曾假定 `#21/#24/#25/#27` 已随 `b2b1352b` 全部完成，实测核验并非如此——12-07 在两端基线复核仍存在三处尚未合拢的半成品接缝，团队开工前必须清楚：
> 1. `apps/engine/src/boot.ts` 尚未完成 `#24 06/07 → #21 04/05/06/08` 交接：`serve.ts:28–33` 与 `main.ts:129` 已传入 `moduleCredentialRoot` 与 `publicHost`，但 `boot.ts` 仍缺少对应字段、`0o700` 运行目录权限、`startLocalControl` 的 `{ host, keys }` 参数、`McpRegistries` 及 `#21 08` 四处插件回调，且旧 `WebShareService` 仍在运行。
> 2. `#24 06` 在 `b2b1352b` 迁移了 Versioning/Notes/Ledger/SSH 四组引擎代码，但未同步更新它们的单测（`periodic-sync.engine.test.ts`、`ledger/test/fixture.ts` 等），另有 3 组消费者（含 `automations.terminal.run`）未迁；`plugins/mail/src/ui/MailSyncSettings.tsx:41` 仍调用已删除的 `mail.sync.setInterval`（待 `#24 08` 替换）。
> 3. #28 的发布工作流仍含 Go PTY 构建。#27 虽已有可编辑 TaskDetail 基础，内联详情、离开保护及整体验收仍待 05/06。既有部分入口能打开，不能据此跳过所属票。

### 立即可以开工的前沿（不依赖未决产品确认）

Lead 先核对本机所有存活 CLI 和 worktree 的归属，再按可用名额派发。以下工作可分时进行，重负载始终串行。

1. **门禁 0 — 完成 `UX 01` 剩余确认（不重做原型）**：离线 26 文件原型已建成并通过 23/23 无头 Chromium 断言与视觉复核（SHA-256 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`）。仅需执行 Gemini 顾问评审并一次性向用户汇报以锁定 **D03、D07、D10**。G04 已锁定；G05 单列为发布口径。UX 手感与措辞确认后解锁 `UX 02–11`。
2. **Wave 1 主干 — [#28 01 合约、内核与 HomeCLI 统一 HC 引擎](../2026-12-06-issue-28-homecli-unified-hc-terminal/tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md)**：立即删 `native/agent-pty/` 与双层套壳/输出遮蔽，交付 `homecliTerminal` 服务与精简契约——**优先合入以彻底解耦 `#24 06` 的 `automations.terminal.run` 迁移（见冲突裁决 C01）**。
3. **Wave 1 并行 — `#24 05` 补尾**：Mail 同步与定时草稿引擎已入 `b2b1352b`，补齐 `tests/e2e/workflows/automation-mail-chain.spec.ts`、核验 `outbox-engine.test.ts` 与 `evidences/05-mail-chain.md`。
4. **Wave 1 并行 — `#25 06/07` 证据收口**：核对 `3cf8a859`（插件中心）与 `b2b1352b`（78 份 E2E 偏好夹具、`shell.spec.ts`、`web-share.spec.ts` P40、`automation-center.spec.ts` P36/P37），补齐分票记录并正式把后两份共享 E2E 交接给下游。
5. **UI01 可立即开始。** 核对三个实际按钮和十模块装配，先交公开参数、布局和专业适配清单及一个设置样例。UI08 可据此准备正反夹具。P1–P4 已签，其他 UX 待决项只约束相应动效、文案或断点。[UI 计划](../2026-12-07-core-ui-plugin-contract/plan.md)

---

## 成员总表（7 个 Change · 61 张票）

| 成员 Change | 票数与当前实态（12 月 7 日复核） | 权威记录 | 核心交付结果 | 验收规模 |
| --- | --- | --- | --- | --- |
| **#25 插件默认启停** | **7 票**（01–05 已验收；06–07 代码已入 `main` 待补证据与终验） | [简报](../2026-12-05-issue-25-plugin-default-enabled/brief.md) · [决策](../2026-12-05-issue-25-plugin-default-enabled/decisions.md) · [规格](../2026-12-05-issue-25-plugin-default-enabled/spec.md) · [计划](../2026-12-05-issue-25-plugin-default-enabled/plan.md) · [证据](../2026-12-05-issue-25-plugin-default-enabled/evidences/) | 11 个内置插件（含内核 `mcp`）与外部扩展按 `userOverride ?? manifest.defaultEnabled ?? false` 决策；原子/只读偏好；硬依赖不绕过开关；外部安装保持关闭；两端首屏不闪现。 | P01–P42（42 项） |
| **#24 Automations 重构** | **9 票**（01–03 已验收；04 代码已入待补 E2E/证据；05–06 部分完成；07–09 未开始） | [简报](../2026-12-05-issue-24-automations-refactor/brief.md) · [决策](../2026-12-05-issue-24-automations-refactor/decisions.md) · [规格](../2026-12-05-issue-24-automations-refactor/spec.md) · [计划](../2026-12-05-issue-24-automations-refactor/plan.md) · [证据](../2026-12-05-issue-24-automations-refactor/evidences/) | 作用域动作注册表、`builtin`/`user` 两类计划、字段级锁定、单一本地 SQLite 计划与发生库、三断点恢复；全量 24 项消费者迁移（含直连 `#28` `homecliTerminal`）；清零旧 `automation-rule`/L1–L11 与升级调度 lint。 | A1–A8 + C01–C24 + L1–L11 |
| **#21 Web/H5 统一 Host** | **10 票**（01–02 已验收；07 待 `boot.ts` 跑 E2E；03–06/08 缺 `boot.ts` 接线或旧入口清理；09 仅纯 URL；10 未开始） | [简报](../2026-12-05-issue-21-web-h5-unified-host/brief.md) · [决策](../2026-12-05-issue-21-web-h5-unified-host/decisions.md) · [规格](../2026-12-05-issue-21-web-h5-unified-host/spec.md) · [计划](../2026-12-05-issue-21-web-h5-unified-host/plan.md) · [证据](../2026-12-05-issue-21-web-h5-unified-host/evidences/) | 独立 `packages/workbench-app` 与 `apps/web`；`GatewayTokens` v2（`web`/`tool`）；同端口承载 Web/API/WS/附件/`/mcp`；Linux 无图形栈 `huhu serve` 与 `ServerCredentialProtection`；HTTP LAN 能力、流式下载、隔离预览、15 模块深链与手机 H5。 | A01–F07（43 项） |
| **#27 任务分类与详情** | **6 票**（01–04 已验收；05–06 未开始） | [简报](../2026-12-05-issue-27-task-tree-and-detail/brief.md) · [决策](../2026-12-05-issue-27-task-tree-and-detail/decisions.md) · [规格](../2026-12-05-issue-27-task-tree-and-detail/spec.md) · [计划](../2026-12-05-issue-27-task-tree-and-detail/plan.md) · [证据](../2026-12-05-issue-27-task-tree-and-detail/evidences/) | 父分类聚合全部后代，列表/图/批选共用范围；卡片展示直属分类与普通标签、自动稳定配色；宽窄屏详情内联直接编辑并保护未保存草稿。 | T01–T13（13 项） |
| **#28 HomeCLI 统一 HC 终端** | **8 票**（01–08 全部未开始，文档完备） | [来源](../2026-12-06-issue-28-homecli-unified-hc-terminal/source/github-com-NAMEWTA-huhu-28.md) · [简报](../2026-12-06-issue-28-homecli-unified-hc-terminal/brief.md) · [调研](../2026-12-06-issue-28-homecli-unified-hc-terminal/research.md) · [复用](../2026-12-06-issue-28-homecli-unified-hc-terminal/reuse.md) · [决策](../2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md) · [设计](../2026-12-06-issue-28-homecli-unified-hc-terminal/design.md) · [规格](../2026-12-06-issue-28-homecli-unified-hc-terminal/spec.md) · [计划](../2026-12-06-issue-28-homecli-unified-hc-terminal/plan.md) | 删除 `native/agent-pty/` 与 `protected-launch-helper.cjs` 双套终端套壳及输出遮蔽，统一 Herdr Core 托管全部交互/启动环境/无人值守终端，桌面专用 `environment` 收拢进统一启动接口，清零 Go CI/三方许可并补 HomeCLI 架构回归护栏。 | S01–S10 / A1–A7 + 4 项强制交付证据 |
| **全仓 UX 与 Apple 动效** | **12 票**（01 原型已建成并过 23/23 自测，待 Gemini 评审与用户确认；02–12 未开始） | [来源](../2026-12-06-whole-project-ux-and-apple-motion/source/request.md) · [简报](../2026-12-06-whole-project-ux-and-apple-motion/brief.md) · [调研](../2026-12-06-whole-project-ux-and-apple-motion/research.md) · [复用](../2026-12-06-whole-project-ux-and-apple-motion/reuse.md) · [决策](../2026-12-06-whole-project-ux-and-apple-motion/decisions.md) · [设计](../2026-12-06-whole-project-ux-and-apple-motion/design.md) · [规格](../2026-12-06-whole-project-ux-and-apple-motion/spec.md) · [引导](../2026-12-06-whole-project-ux-and-apple-motion/guide.md) · [计划](../2026-12-06-whole-project-ux-and-apple-motion/plan.md) | 落位「复杂留给系统」八项原则与统一 Apple 物理 `linear()` 状态变化动效语言；唯一自适应 Toaster、可打断 Dialog/Popover/抽屉/手势、精细减少动效（不冻 Spinner）、清 5 处重排动效、壳层与 10 大业务模块全量体验深修、1,000 条 60Hz/120Hz 性能实测。 | S01–S10 + 1k 性能 trace + Gemini 顾问 + 独立 GPT 审查 |
| **核心 UI 与插件前端契约** | **9 票**（UI01–09 未开始，P1–P4 已签） | [决定](../2026-12-07-core-ui-plugin-contract/decisions.md) · [规格](../2026-12-07-core-ui-plugin-contract/spec.md) · [计划](../2026-12-07-core-ui-plugin-contract/plan.md) · [签收](../2026-12-07-core-ui-plugin-contract/prototype-review.md) | 核心提供语义 Token、通用控件、反馈、交互和动效。插件负责业务与受限布局，具名专业画布按角色接入。现有十个 UI 插件、壳层、设置、卡片、辅助窗口及双宿主纳入开发门禁。 | AC1–AC6、十插件覆盖、四个原型旅程 |

---

## 用户确认记录

### 1. 已确认并锁定（实施直接沿用，不重复提问）

- **核心 UI 契约。** 用户选定 Q01 自有容器受限布局和 Q02 业务专用绘图适配。随后明确确认 `aceeaddf9a42` 的 P1–P4 作为相应可见交互的验收对照。[原话与范围](../2026-12-07-core-ui-plugin-contract/prototype-review.md#确认范围)

- **四套既有原型与产品基线（2026-12-06 用户确认）**：
  - `#21 P1/P2`（`9ea7d6ddbf62`）、`#24`（`2bcb489c7590`）、`#25`（`9f6ebd0ae2d2`）、`#27`（`811a1dc4561e`）均已确认，离线复原包见 [原型导航](prototypes.html) 与 [冻结原型 ZIP](recovery/huhu-previews-f250c3e65322.zip)（SHA-256 `f250c3e6532206ace206db428512b8caf33d31671903b258960ee56760d59891`）。[#21](../2026-12-05-issue-21-web-h5-unified-host/prototype-review.md#用户确认) · [#24](../2026-12-05-issue-24-automations-refactor/prototype-review.md#用户确认) · [#25](../2026-12-05-issue-25-plugin-default-enabled/prototype-review.md#用户确认) · [#27](../2026-12-05-issue-27-task-tree-and-detail/prototype-review.md#用户确认)
  - 已锁定产品规则：`#25 K1/K2`（仅 `tasks`/`notes`/`automations` 默认开，其余 8 项含 `mcp`/`homecli` 默认关；无兼容直接替换）、`#24 D03/D10/D13`（SSH 监控每面板一条内置计划，专注归用户计划，单库 `<vault.root>/.huhu/automations/automations.sqlite` DELETE 模式且排除打包与 Git）、`#21 D02/D05/D07`（24h 会话、每 Key 16 / 全局 256、限流 10/5m 与 120/m、`host init-credentials` `0600` 根密钥缺失 fail-closed、Web Mail OAuth 仅 HTTPS+自备客户端）、`#27 D4`（详情面板内保存/取消，带修改离开提供保存/放弃/继续）。
- **#28 全部架构决策（D01–D14 已定，零新 UI 布局）**：直接依据 Issue #28 与 `AGENTS.md` 零兼容原则锁定；仅在 `LaunchMenu.tsx` 既有「启动选项」区新增启动环境选择并移除 `ProtectedLaunchDialog.tsx`，不设独立确认原型（[#28 D09](../2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md)），可直接开工。
- **UX 原型边界与全批次彻底重构铁律（2026-12-07 用户明确锁定，跨全部 7 Change 生效）**：
  - **UX 原型边界（[UX D17](../2026-12-06-whole-project-ux-and-apple-motion/decisions.md#d17--原型边界锁定方向与动效校准原型保留全部既有功能与页面骨架已定)）**：`UX` 离线原型（`59901219851b`）锁定为**「方向与动效校准原型」**。实施阶段**必须 100% 保留现有全部模块功能与页面骨架**（含 HomeCLI 多机/分屏/文件/变更/历史/`#28` 启动环境、SSH 主机树/SFTP/隧道/监控、知识库档案/PDF/Wiki/OK 富文本/长期记忆，以及 `#21/#24/#25/#27` 四套已确认原型的完整结构）；UX 原型仅约束动效语言、共享原语、壳层减噪与各模块在既有页面上落地的局部痛点交互，**严禁以原型演示浓缩或演示合并 Tab（`ops-suite`/`mail-ledger`）为由删减任何现有模块功能或合并独立模块**。最终视觉核对采用「既有实现 + `#21/#24/#25/#27` 确认原型定骨架功能 × `UX` 确认原型定动效/原语/减噪/局部痛点」的叠加口径（原 G04 已锁定，不再作为待决项）。
  - **零兼容与全面重构重建铁律（[UX D18](../2026-12-06-whole-project-ux-and-apple-motion/decisions.md#d18--零兼容与结构性重构铁律代码是最新的证据拒绝补丁堆叠架构不良即重建已定) · [#28 D03](../2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md)）**：全仓无需任何兼容性，**明确授权并要求进行全面的重构与重新设计**，目的是保持代码结构、架构边界、设计模式与代码实现始终处于最新最优状态。**代码是最新的证据**：绝不允许保留任何冗余、残旧、无用的兼容代码、过渡开关或死分支导致整体代码快速膨胀；**在设计模式或架构本身存在问题的情况下，严禁继续打补丁修补，此时应当直接重建重构**，并在同一提交内彻底删除被替换的旧代码、旧样式、旧组件与旧测试。

### 2. 新增待用户确认项（`UX 01` 与整批发布口径，合并一次提问，不阻塞后端波次）

所有以下条目均给出推荐默认基线；Lead 完成 Gemini 顾问对已有 `UX` 原型的快审后合并向用户确认，**仅受阻 `UX 02–11` 与对应文档/终验口径**，Wave 1–3 的后端与功能 UI 正常推进：

| 编号 | 待决主题 | 推荐默认基线 | 受阻范围与改选影响 |
| --- | --- | --- | --- |
| **G01 · UX 原型与 D03 动效曲线** | 确认离线交互原型（[打开原型](../2026-12-06-whole-project-ux-and-apple-motion/prototype/index.html) · [走查记录](../2026-12-06-whole-project-ux-and-apple-motion/prototype-review.md)，SHA-256 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`，已过 23/23 浏览器断言）与 `linear()` 曲线手感 | 采纳原型内 `Snappy / Smooth / Settle` + 180ms 入场 / 140ms 退场 + 精细减少动效（保留 80ms 淡变与 `hu-reduced-pulse` 加载态） | 阻塞 `UX 02–11` 开工；若微调曲线或局部布局，仅增量修订原型并重算指纹，不推倒重做。 |
| **G02 · UX D07 术语净化边界** | 统一全仓去黑话的精确词表边界，防止与 `#21/#28` 文档、CLI 帮助及 60+ E2E 文本断言互相撕裂 | **分层净化（推荐）**：① **彻底清除**纯内部工程黑话（`L0`/`compile`/`墓碑`/`缓存代`/`同步游标`/`账本字典`/`原发生`/`停止接单`/`期望开启`/`硬依赖`/英文口号）；② 对跨 CLI/MCP/文档的高频产品词（`Vault`→资料库、`公开 Host`→网页与远程访问、`Web Key`/`Tool Key`→网页/外部工具访问密钥、`Space`→工作空间），主界面按词典中文化、技术/文档/CLI 帮助首次出现括注原词，**统一延后由 `#28 05` 一次写准全部文档并在 `UX` 波次同步更新单测/E2E 定位器（优先 `data-testid`）**。 | 备选：保留 `Vault`/`Web Key`/`Tool Key`/`Space` 原词仅清纯黑话。影响 `UX 04–11`、`#28 05` 与受影响单测/E2E 断言。 |
| **G03 · UX D10 断点对齐** | 消除桌面 `BrowserWindow.minWidth = 800` 与全仓 `< 820px` 窄屏抽屉断点的 20px 冲突 | **推荐锁定**：将 `apps/desktop/src/main/index.ts:235` `minWidth` 由 `800` 调至 `820`，**全仓维持 `< 820px` 不变**（并将 `UX 11` Versioning 窄屏阈值从 `< 760px` 对齐为共享 `< 820px`）。 | 该推荐沿用已有 819/820 边界；如改选其他断点，同步核对桌面最小宽度、共享组件、Versioning、相关 E2E 与已签原型。 |
| **G04 · 视觉对照终版基线（已于 2026-12-07 锁定，免重问）** | 既有四套原型与 `UX` 原型在最终 A09 视觉对照中的职责边界 | **已锁定（见 `UX D17`）**：**既有生产实现与 `#21/#24/#25/#27` 已确认原型**是完整功能与页面骨架的权威基线（100% 保留，严禁删减功能或合并模块）；**`UX` 校准原型（`59901219851b`）**是动效语言、共享原语、壳层减噪与局部痛点交互的权威校准基线，二者叠加作为终验验收依据。 | 已锁定，不再阻塞；若局部页面需额外 1:1 确认另由用户发起。 |
| **G05 · #21 F01 真机证据** | Android Chrome / iPhone Safari 实机结果与仅主动运行 Linux 的范围如何衔接 | 提前收集真实设备结果；若缺失，须取得用户明确的当版豁免才可发布，并逐项记未验证。 | 仅影响最终放行。窄屏仿真独立报告。执行团队已选全 GPT，UX 的 Gemini 顾问与独立 GPT 终审按 C10 执行。 |

### 原型版本与恢复

六套原型可离线打开，其中五套已签具体交互版本。见[原型导航](prototypes.html)。

#24 的签收包目录指纹为 `2bcb489c7590`，Git 按 LF 检出的同一原型为 `ea0c9d332a32`。逐文件核对 19 个文件，仅 `assets/croner-LICENSE.txt` 的 CRLF/LF 换行不同。比对签收原件时解压冻结 ZIP；在干净检出上复核时使用 LF 指纹。两者的 HTML、CSS、脚本、字体内容一致。[双指纹与完整值](../2026-12-05-issue-24-automations-refactor/prototype-review.md)
- **四套已确认原型（`#21`、`#24`、`#25`、`#27`）**：下载 [冻结原型 ZIP](recovery/huhu-previews-f250c3e65322.zip)（SHA-256 `f250c3e6532206ace206db428512b8caf33d31671903b258960ee56760d59891`；前版包 `0f8919ef5541…` 同存于 `recovery/` 以符合 `scripts/check-development-evidence.mjs` 规则），完整解压后打开根目录 `index.html`，并与各成员 `prototype-review.md` 目录指纹逐一核对即可复原。
- **第五套待确认原型（`UX & Apple 动效`）**：直接打开 [UX 原型入口](../2026-12-06-whole-project-ux-and-apple-motion/prototype/index.html)（26 文件完全离线自包含，SHA-256 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`，已通过 23/23 无头 Chromium 断言与 4 截图复核）；`#28` 无新增 UI 布局，不设独立原型。
- **核心 UI 契约已签。** `aceeaddf9a42` 的四个旅程对应普通控件、受限分栏、专业内容与作者规则。版本包和恢复命令见[原型签收](../2026-12-07-core-ui-plugin-contract/prototype-review.md)。

---

## 跨 Change 冲突裁决与可整合项

七项共用以下 14 项裁决。同一文件有冲突时按本表交接，并在对应票据记录实际 SHA、消费者与验证结果。

| 编号 | 涉及 Change 与文件 | 冲突 / 遗漏事实（旧项始于 `b2b1352b`，12-07 复核） | 统一裁决与整合方案 |
| --- | --- | --- | --- |
| **C01 · Automations 终端引擎双改整合** | `#24 06/07` × `#28 01/02`：`packages/contracts/src/kinds/automation.ts`、`plugins/automations/src/engine/{service,terminal-environment,index,approved-linux-shell}.ts`、`plugins/automations/test/{service,rule-operations}.test.ts` | `#24 06` 尚未迁移 `automations.terminal.run`（`service.ts`、`approved-linux-shell.ts`、`terminal-environment.ts` 均仍在役）。若 `#24 06` 先迁旧 `homecliProtectedTerminal`/`approved-linux-shell`，`#28 02` 马上又全部删除；反之 `#28 02` 改旧 `service.ts` 后 `#24 07` 又删旧 rule 核心与 `rule-operations.test.ts`。 | **严格顺序与任务整合**：**`#28 01` 先于 `#24 06` 剩余部分落地**，先删除 `native/agent-pty`、`AgentProtectedDirectory`、`terminalReleasePending`（`kinds/automation.ts:80`）、`homecli.sessions.release` 并注册 `homecliTerminal`。随后 **`#24 06` 直接吸收 `#28 02` 的后端改造**：一次性把 `automations.terminal.run` 迁入 `PlanService` 并直连 `homecliTerminal.launch`，同步删除 `approved-linux-shell.ts` 与 `L6–L8`/`releaseTerminal`；同时由同一波次更新 `#28 02` 列的 `apps/cli/test/approved-terminal.test.ts` 与 `apps/engine/test/{module-credential-host,web-share,engine}.test.ts` 及修补 `b2b1352b` 遗留的 4 组 `#24 06` 消费者单测。**零返工。** |
| **C02 · Automations UI 删除与重写顺序** | `#24 08` × `#28 02` × `UX 09`：`plugins/automations/src/ui/**`（含 `TerminalApproval.tsx`、`RuleEditor.tsx`、`RuleDetails.tsx`、`RuleDraftDialog.tsx`） | `#24 08` 将删除 `RuleEditor.tsx`/`RuleDetails.tsx`/`RuleDraftDialog.tsx` 并按确认原型重建统一工作台；`#28 02` 需删 `TerminalApproval.tsx` 的 `executable`/`unavailableReason`；`UX 09` 原票仍指向将被删除的 `RuleEditor.tsx`/`RuleDetails.tsx`。 | **严格串行 `#24 08`（合并吸收 `#28 02` 对 `TerminalApproval.tsx` 的简化并改绑迁移后的终端计划身份）→ `UX 09`**。`UX 09` 废止原票对已删 `RuleEditor.tsx`/`RuleDetails.tsx` 的路径指针，直接在 `#24 08` 的新目录/编辑器/检查器组件上落地 Toast/5s 撤销、行 `AnchoredPopover`、`CrossfadeSwitch`、单滚动条修复、条件 Dialog 改造与最终术语。 |
| **C03 · Tasks 与 Mail UI 四段串行** | `#24 08` × `#27 05` × `#21 09` × `UX 06/10`：`plugins/tasks/src/ui/{TaskDetail,TaskEditor,TasksModule,TaskReminderPlans}.tsx`、`plugins/mail/src/ui/{MailSyncSettings,MailComposer,MailOutbox,MailModule}.tsx` | Tasks 详情同时被 4 票改写；`UX 06` 原票指针 `TaskDetail.tsx:267–284`（点日期开模态 `TaskEditor`）基于 `#27 05` 之前旧码，而 `#27 05` 会把 `TaskDetail` 改为内联直接编辑。Mail 中 `MailSyncSettings.tsx:41` 仍调用已删 `mail.sync.setInterval`，必须等 `#24 08` 修正。 | **严格串行**：Tasks 按 **`#24 08` → `#27 05` → `#21 09` → `UX 06`**；Mail 按 **`#24 08` → `UX 10`**。`UX 06` 以 `#27 05` 内联 `TaskDetail` 为准（保留 `CommentComposer` 5s 撤销、日期 `AnchoredPopover`、`Combobox` 依赖、零抖动侧栏与 `tasks.css` 动效，删 `TasksModule.tsx:809` 重复 Toaster）。 |
| **C04 · HomeCLI & SSH UI 与控件规范冲突** | `#28 03` × `#21 09` × `UX 11` × `#28 07`：`plugins/homecli/src/ui/{ProtectedLaunchDialog,LaunchMenu,HomecliModule,HomecliSettingsPage,ScopedTerminal,WorkspaceCanvas,WorkspaceCloseDialog}.tsx`、`plugins/ssh/src/ui/**` | ① `#28 03` 原设计在 `LaunchMenu.tsx` 写原生 `<select name="environment">`，与 `UX/design.md` 统一 `@huhu/ui <Select>` 冲突；② `UX 11` 将 `LaunchMenu.tsx:77` 默认项改为 `settings.defaultAgent`（不再固定 `"shell"`），改变默认按钮 `data-testid`；③ `#21 09` 需向 HomeCLI/SSH 注入移动端终端控制条。 | **严格串行 `#28 03` → `#21 09` → `UX 11`**。① `#28 03` 删除 `ProtectedLaunchDialog.tsx`，在既有启动区直接使用 `@huhu/ui` 提供的选择控件，保留稳定 `data-testid`/`aria-label`。UX11/UI06 接功能行为调整默认项、焦点和主题覆盖。② `#28 07` 的 E2E 显式选择目标 provider，不隐式假设默认是 `"shell"`。③ `#28 03` 与 `UX 11` 均**严守 `WorkspaceCloseDialog.tsx` 的任务/子终端关闭保护语义**。 |
| **C05 · 补齐 `UX` 遗漏的 `workbench-app` 与 2 处 Toaster** | `#21 02/09` × `UX 04/10`：`packages/workbench-app/src/workbench.tsx`、`plugins/mail/src/ui/MailModule.tsx:604`、`plugins/ledger/src/ui/index.tsx:281`、`apps/desktop/src/renderer/main.tsx:146` | ① `#21 02` 已将 `WorkbenchApp`/`PluginFilter`/`ReminderToasts`/`AppShell` 迁入 `packages/workbench-app/`，`UX 04` 边界遗漏该目录；② `UX D01` 仅盘点 3+1 处 Toaster，代码实测为 **7 处 `<WorkbenchToaster>` + 1 处 `<Toaster>`**，遗漏了 `MailModule.tsx:604` 与 `ledger/index.tsx:281`。 | ① 将 `packages/workbench-app/**` 正式纳入 **`UX 04`** 独占写入域，且严格排在 **`#21 09`** 完成 15 模块深链之后；② 唯一自适应 `<WorkbenchToaster>` 升至宿主根（整合 `exit-save`）；③ 在 **`UX 10`** 明确增补移除 `MailModule.tsx:604` 与 `ledger/index.tsx:281` 两处重复实例，实现全仓真正的「唯一 Toaster」。 |
| **C06 · `< 820px` 断点统一** | `UX D10`/`UX 11` × T3/`#21`/`#24`/`#25`/`#27`：`apps/desktop/src/main/index.ts:235`、`packages/ui/src/components/SlideDrawer.tsx:48`、`plugins/versioning/src/ui/**` | 桌面 `minWidth: 800` 与全仓已锁定的 `< 820px`（5 生产文件 + 6 单测 + 2 E2E + 4 已确认原型）冲突；`UX 11` 另写了 Versioning `< 760px`。 | G03 确认后由 **`UX 04`** 将 `apps/desktop/src/main/index.ts:235` 改为 `minWidth: 820`，全仓统一保留 `< 820px`；`UX 11` 的 Versioning 窄屏直接复用 `useNarrowNavigation()`（`< 820px`）。 |
| **C07 · `#25` 默认关闭矩阵对 `#28 07` 与 `UX 12` 的夹具约束** | `#25` × `#28 07` × `UX 12`：`tests/e2e/agents/linux-environment.spec.ts`、`tests/e2e/workflows/{automation-linux-approval-revoke,acceptance}.spec.ts` | `#25` 已将 `homecli`/`mcp`/`safe`/`mail`/`ledger`/`inbox`/`ssh`/`versioning` 设为默认关闭。`#28 07` 原票未提及插件偏好预置；现有 `automation-linux-approval-revoke.spec.ts:8` 与 `acceptance.spec.ts:1710` 均漏启 `homecli: true`，且前者调用 `#24 07/08` 将删除的 `automations.create` 与 `[data-testid="rule-row"]`。 | ① `#28 07` 重写 `linux-environment.spec.ts` 时必带 `seedPluginPreferences(..., { homecli: true, safe: true, mcp: true })`；② `automation-linux-approval-revoke.spec.ts` 补 `homecli: true` 并改用 `#24` `PlanService` 能力与新定位器；③ `acceptance.spec.ts:1710` 补 `homecli: true`；④ `UX 12` 亲手走查与 1,000 条夹具均显式启用被测插件。 |
| **C08 · Lint、文档、三方许可与共享 E2E 唯一写者串联** | `#24 07` × `#28 04/05/06/07` × `#21 03/10` × `#25 07` × `UX`：`scripts/check-lint-rules.mjs`、`docs/upstream/ledger.md`、`THIRD_PARTY_NOTICES.md`、`README.md`、`docs/{mcp,linux-server}.md`、`skills/huhu-guide/*`、`shell.spec.ts`、`web-share.spec.ts`、`automation-center.spec.ts`、`packaged.spec.ts` | 多票同写相同校验脚本、文档、许可台账与 E2E 文件，并发必冲突或文案失配。 | ① `scripts/check-lint-rules.mjs`：**`#24 07` → `#28 06` → UI08** 串行；② `docs/upstream/ledger.md`：**`#28 04` → `#21 10` → 单次 `node scripts/gen-notices.mjs`**；③ 全部面向用户的产品与指南文档（`README.md`、`docs/mcp.md`、`docs/linux-server.md`、`skills/huhu-guide/*`）延至 `UX D07` 定案与 Wave 5 之后由 **`#28 05` 统一一次写准**；④ 共享 E2E 交接：`web-share.spec.ts`（`#25 07` P40 → `#21 10` 改名 `web-host.spec.ts` 清 `gateway.tokens.*` → `UX` 适配）、`automation-center.spec.ts`（`#25 07` P36 → `#24 09` 改 `PlanService` → `UX` 适配）、`shell.spec.ts`（`#25 07` L4120–4335 → `#28 07` L2501–2617 → `UX` 适配）、`packaged.spec.ts`（`#28 07` 唯一写者，负向断言放 `start()` 保精确 **6** 用例对齐 CI `[5,1,0,0]` 与 `accept-linux-candidate.sh`）。 |
| **C09 · 七张终验票共用候选** | `#25 07`、`#27 06`、`#24 09`、`#21 10`、`#28 08`、`UX12`、`UI09` | 各成员都需要真实证据与验收结论。 | Wave 6 交付各票实现和测试规格，Wave 7 同时验收并分别回填。只打一个正式补丁标签，公开并核验后集中归档，归档提交另记。 |
| **C10 · 团队分工、Gemini 顾问与独立 GPT 审查统一治理** | `huhu-development-gpt.md` × `UX D14`（Gemini 顾问 + 独立 GPT 审查） | 原四项批次 Goal 显式使用全 GPT 团队，而 `UX` Change 按用户要求必须引入 Gemini 方案/文案/交互顾问及独立 `gpt-6.2-sol high` 审查。 | **三角色清晰分层**：① **执行团队**默认按 `huhu-development-gpt.md`（按文件当前档位，常规实施 sol medium、复杂实施 sol high，架构顾问 astra high/xhigh），若用户另授权混合模式则按 `huhu-development.md`；② **Gemini 顾问**仅负责 `UX 01`（节点 A）、Wave 5 高复杂度快审 `04/07/09/10`（节点 B）、终验走查确认（节点 C），不改生产代码（若执行环境缺 Gemini 通道须显式向用户报告，不得静默跳过）；③ **独立 GPT 审查**在 Wave 7 冻结候选上另起隔离只读 `codex -m gpt-6.2-sol -c model_reasoning_effort=high` 会话一次性审查全批 diff、规格、trace 与安全边界，并在报告注明同家族独立性局限（`huhu-development-gpt.md:38`）。 |
| **C11 · UX 原型防误删边界与全仓彻底重构铁律** | 全部 7 个 Change（`UX D17/D18`、`#28 D03`、`#21/#24/#25/#27`） | ① `UX` 原型将 Safe/SSH/HomeCLI/Versioning 合并至 `ops-suite`、Mail/Ledger 合并至 `mail-ledger` 并缩略了 HomeCLI/SSH/知识库完整功能，若未明示边界极易被误解为删减功能；② 跨 7 个 Change 叠加改造时，若沿袭旧设计模式打补丁或留兼容分支会导致代码快速膨胀腐化。 | **双重铁律（2026-12-07 用户已锁定）**：① **功能与骨架只保不删（D17）**：UX 原型仅作方向与动效校准，100% 保留现有全部模块功能、独立入口与 `#21/#24/#25/#27` 页面骨架；② **代码与架构彻底重建（D18）**：无需任何兼容性，允许并要求对存在缺陷的结构、架构与设计模式全面重构重建——**代码是最新的证据**，严禁保留冗余残旧兼容代码或继续在糟糕设计模式上打补丁，被替换代码/样式/测试同提交彻底清零。 |
| **C12 · 共享组件和浮层** | UI01/02 × UX02/03 | 两项都触及 `packages/ui` 与反馈。 | UI01 负责公开参数、外观角色和真实设置样例。UX02/03 负责动效与可打断原语。UI02 复用同一实现接菜单与反馈，将触发点和后继焦点交给业务。相同核心文件由一人串行提交。 |
| **C13 · 模块采用与 UX 合做** | UI03–07 × UX04–11 × #21/#24/#25/#27/#28 | 同一控件可能在业务、UX 与作者契约三处列为交付。 | 先接功能票产物，再以同一目录、同一写者、同一 SHA 同时满足 UX 和 UI。UI05/06 分开承担 UX11 的 Versioning 和三项运维模块。保留各自业务、独立入口和页面骨架。 |
| **C14 · 全仓作者规则和专业渲染** | UI08/09 × #24 07 × #28 06 × 十插件 | 规则涉及公共导出、CSS/JS/SVG、第三方绘图区、根检查与 CI。 | 根文件依次由 #24 07 → #28 06 → UI08 写入；UI08 收齐消费者后一次切换，双端和正反夹具由 UI09 与批次同验。名册到具体文件、区域与角色，禁止以整目录放行。 |

---

## 顺序与跨 Change 写入归属

图中以已交付产物连接剩余工作。模块 UX 与 UI 票可引用同一次实现；图中从该模块到 UI 收口的箭头表示交回同一写者的产物。终验节点表示冻结及联合验收，各成员终验结论在此产生。

```mermaid
flowchart LR
  subgraph G25["#25 插件默认启停 (7 票)"]
    T25_DONE["01–05 已验收"]
    T25_06["06 插件中心 UI<br/>(代码已入,待补证)"]
    T25_07["07 夹具与 E2E<br/>(代码已入,交接 P36/P40)"]
    T25_DONE --> T25_06 --> T25_07
  end

  subgraph G28["#28 HomeCLI 统一 HC 终端 (8 票)"]
    T28_01["01 删 agent-pty 与遮蔽<br/>注册 homecliTerminal"]
    T28_02["02 自动化直连 HC<br/>(后端由 #24 06 吸收)"]
    T28_03["03 LaunchMenu 收拢<br/>删 ProtectedLaunchDialog"]
    T28_04["04 打包/CI 去 Go 与许可"]
    T28_06["06 HomeCLI 架构护栏"]
    T28_05["05 文档/Guide/MCP 对齐<br/>(整合全批文档)"]
    T28_07["07 E2E 与验收脚本改写"]
    T28_01 --> T28_02
    T28_01 --> T28_03
    T28_01 --> T28_04
    T28_01 --> T28_06
    T28_04 --> T28_06
    T28_03 --> T28_05
    T28_02 --> T28_07
    T28_03 --> T28_07
    T28_04 --> T28_07
  end

  subgraph G24["#24 Automations 重构 (9 票)"]
    T24_DONE["01–04 引擎已入"]
    T24_05["05 Mail 链补 E2E/证据"]
    T24_06["06 剩余消费者 +<br/>吸收 #28 02 终端迁移"]
    T24_07["07 清旧核心/lint<br/>boot.ts 交接 SHA2"]
    T24_08["08 统一 UI + 简化<br/>TerminalApproval"]
    T24_09["09 规模/注册与<br/>automation-center.spec"]
    T24_DONE --> T24_05 --> T24_07
    T24_DONE --> T24_06 --> T24_07
    T24_05 --> T24_08
    T24_06 --> T24_08
    T24_07 --> T24_09
    T24_08 --> T24_09
  end

  subgraph G27["#27 任务分类与详情 (6 票)"]
    T27_DONE["01–04 已验收"]
    T27_05["05 内联详情与草稿保护"]
    T27_06["06 Tasks 成员验收"]
    T27_DONE --> T27_05 --> T27_06
  end

  subgraph G21["#21 Web/H5 统一 Host (10 票)"]
    T21_DONE["01–02 已验收<br/>03–08 分项代码已入"]
    T21_BOOT["03–08 收口:<br/>boot.ts 终接 + 删旧入口"]
    T21_09["09 15 模块深链<br/>H5 与移动终端控制条"]
    T21_10["10 清理/改名 web-host<br/>与台账收口"]
    T21_DONE --> T21_BOOT --> T21_09 --> T21_10
  end

  subgraph GUX["全仓 UX 与 Apple 动效 (12 票)"]
    TUX_01["01 Gemini 评审与<br/>原型 59901219851b 确认"]
    TUX_02["02 物理动效令牌<br/>与零重排基础"]
    TUX_03["03 唯一 Toaster / 浮层<br/>与可打断手势"]
    TUX_04["04 壳层/workbench-app/<br/>窗口下限待 G03/Web H5"]
    TUX_05["05 设置/插件/健康/网关"]
    TUX_06["06 Tasks UX & 动效"]
    TUX_07["07 Notes & Editor"]
    TUX_08["08 Inbox"]
    TUX_09["09 Automations UX & 动效"]
    TUX_10["10 Mail & Ledger<br/>(+删遗漏 2 Toaster)"]
    TUX_11["11 Safe/SSH/HomeCLI/<br/>Versioning 断点待 G03"]
    TUX_01 --> TUX_02 --> TUX_03
    TUX_03 --> TUX_04
    TUX_03 --> TUX_05
    TUX_03 --> TUX_06
    TUX_03 --> TUX_07
    TUX_03 --> TUX_08
    TUX_03 --> TUX_09
    TUX_03 --> TUX_10
    TUX_03 --> TUX_11
  end

  subgraph GUI["核心 UI 与插件契约（9 票）"]
    UI01["01 公共参数与设置样例"] --> UI02["02 菜单与反馈"]
    UI02 --> UI03["03 Tasks / Inbox"]
    UI02 --> UI04["04 Mail / Ledger"]
    UI02 --> UI05["05 Notes / Versioning"]
    UI02 --> UI06["06 HomeCLI / SSH / Safe"]
    UI02 --> UI07["07 壳层 / 设置 / Automations"]
    UI03 --> UI08["08 作者规则与一次切换"]
    UI04 --> UI08
    UI05 --> UI08
    UI06 --> UI08
    UI07 --> UI08
  end
  FINAL["Wave 7 冻结同一候选并共同执行七张终验票（含 UI09）<br/>实包、性能、独立审查、发布与归档"]
  UI01 -. 共享文件交接 .-> TUX_02
  TUX_03 --> UI02
  UI02 --> TUX_04
  UI02 --> TUX_05
  UI02 --> TUX_06
  UI02 --> TUX_07
  UI02 --> TUX_08
  UI02 --> TUX_09
  UI02 --> TUX_10
  UI02 --> TUX_11
  TUX_06 --> UI03
  TUX_08 --> UI03
  TUX_10 --> UI04
  TUX_07 --> UI05
  TUX_11 --> UI05
  TUX_11 --> UI06
  TUX_04 --> UI07
  TUX_05 --> UI07
  TUX_09 --> UI07
  T28_06 --> UI08
  UI08 --> FINAL

  %% 跨 Change 关键边（严格无环）
  T28_01 --> T24_06
  T24_06 -. 后端交付 .-> T28_02
  T24_08 -. 审批界面交付 .-> T28_02
  T24_07 --> T24_08
  T24_07 --> T21_BOOT
  T24_07 --> T28_06
  T25_07 --> T24_09
  T25_07 --> T21_10
  T24_08 --> T27_05
  T27_05 --> T21_09
  T21_09 --> T27_06
  T28_03 --> T21_09
  T28_04 --> T21_10
  T21_09 --> TUX_04
  T25_06 --> TUX_05
  T21_09 --> TUX_06
  T24_08 --> TUX_09
  T24_08 --> TUX_10
  T21_09 --> TUX_11
  TUX_01 -. 锁定 D07 词表 .-> T28_05
  TUX_11 --> T28_05
  TUX_09 --> T24_09
  TUX_11 --> T28_07
  T24_08 --> T28_07

  T28_05 --> FINAL
  T28_06 --> FINAL
  T28_07 --> FINAL
  T24_09 --> FINAL
  T27_06 --> FINAL
  T21_10 --> FINAL
  TUX_04 --> FINAL
  TUX_05 --> FINAL
  TUX_06 --> FINAL
  TUX_07 --> FINAL
  TUX_08 --> FINAL
  TUX_09 --> FINAL
  TUX_10 --> FINAL
  TUX_11 --> FINAL
```

### 受本机资源硬上限约束的 8 波次调度（主检出 + 至多 3 额外 Worktree）

下表为单机调度次序。Lead 以票据列明的实际交付物解除依赖，文件归属和资源允许时可提前做独立工作。至多 4 个 worktree、7 个存活 CLI、同机一次 1 项重负载。启动门槛与回收规则见根 AGENTS.md。

| 波次 | 执行内容与 Worktree 互斥分配 | 前置门禁 | 本波完成与回收检查点 |
| --- | --- | --- | --- |
| **启动核对** | fetch 远端，查标签、Issue、提交与分票证据；用 `git worktree list --porcelain`、`hc ls --all` 和进程列表盘点全机。历史记录中的 four-issue-linux 若仍在则占一个额外名额，确认归属和忽略文件后再安全复用或回收。 | 无 | 保全主检出用户改动，按实时余量安排工作。历史四个 HC 终端已 finished/stopped_by_restart。 |
| **Wave 0 · 产品决定与可执行前沿** | UX01 复用 59901219851b，Gemini A 后合并确认 G01–03；G05 只影响发布。UI01 可以开始，P1–P4 已签。 | 启动核对，与 Wave 1–3 分时推进 | 对已确认的版本保留指纹。UI01 记录三个真实入口和完整贡献清单。 |
| **Wave 1（核心引擎底座，3 互斥 WT）** | **WT-1**：`#28 01`（删 `native/agent-pty` 与双套壳/遮蔽，注册 `homecliTerminal`）<br/>**WT-2**：`#24 05` 补尾（`automation-mail-chain.spec.ts` + 核对 `outbox-engine.test.ts` + `evidences/05`）<br/>**WT-3**：`#25 06/07` 补交接核验与分票报告 | 启动核对；与 UI01 按名额排队 | `#28 01` 优先合入集成分支，交出 `homecliTerminal` 稳定契约；回收 Wave 1 临时 WT |
| **Wave 2（后端收尾与交付链，3 互斥 WT）** | **WT-1**：`#24 06`（剩余 6 动作 + **直接吸收 `#28 02` 后端与单测** + 修补 `b2b1352b` 半迁 4 组消费者单测）→ 接续 **`#24 07`**（清旧规则核心、注销 `automation-rule`、升级 `lint-scheduling.mjs` + `check-lint-rules.mjs`，交付 `boot.ts` `SHA₂`）<br/>**WT-2**：`#28 04`（桌面/Server 打包、`after-pack.cjs` 负向门禁、3 份 CI 去 Go、`knip.json`、`ledger.md` 去 `R-86`/Go）→ 待 `#24 07` 合入后接续 **`#28 06`**（HomeCLI `oxlint` + `check-homecli-terminal-boundary.mjs`）<br/>**WT-3**：`#28 03`（删 `ProtectedLaunchDialog.tsx`、收拢 `LaunchMenu.tsx`）+ `#21 03` 清理（删 `gateway.tokens.*`/`web.invitations.*`、更新 `plugins/ssh/src/ui/Authorizations.tsx` 及旧测试） | Wave 1 合入 | `#24 07` 交付 `boot.ts` `SHA₂` 与 `check-lint-rules.mjs`；`#28 01/03/04/06` 及 02 后端合入；02 的界面部分待 Wave 3 的 #24 08；回收 Wave 2 WT |
| **Wave 3（`boot.ts` 终接 + 功能 UI 串行链，2 互斥 WT）** | **WT-1（`boot.ts` 唯一写者）**：完成 `#21 04/05/06/08` 在 `apps/engine/src/boot.ts` 的全部接线（`createEnginePublicHost`、`McpRegistries`、`0o700` 运行目录、`startLocalControl` 传 `{ host, keys }`、`moduleCredentialRoot`、`publicHost`、4 处 `#21 08` 插件回调、删 `WebShareService`）并补 `public-host-routing.spec.ts`/`headless-control.spec.ts`<br/>**WT-2（功能 UI 严格串行链）**：`#24 08`（含简化 `TerminalApproval.tsx` 与修 `MailSyncSettings.tsx`）→ `#27 05`（内联 `TaskDetail` + 离开保护）→ `#21 09`（`packages/workbench-app/src/workbench.tsx` 15 模块深链 + H5 主从 + 移动终端控制条 + Tasks 过期冻结 + `h5-navigation.spec.ts`） | Wave 2 合入 | `#21/#24/#25/#27/#28` 全部业务功能与 `boot.ts` 接线合拢，零中间断口；回收 Wave 3 WT |
| **Wave 4（UX & Apple 动效共享地基，1 串行 WT）** | **`UX 02`**（`packages/ui` 物理 `linear()` 令牌、精细减少动效保 Spinner、5 处重排清零、去全局 `display: none`）→ **`UX 03`**（唯一自适应 Toaster、可打断 `Dialog`/`AnchoredPopover`/`ContextMenu`、边滑/抽屉手势、删 4 个孤立组件） → **UI02**（在同一浮层上暴露作者菜单与反馈并交真实消费例） | UX02/03 需要 UX01 对应体验确认。UI02 接 UI01 与 UX03 的实际产物，同一文件按写者交接。 | 共享 UI 动效/浮层 API 与令牌冻结，合入集成分支；回收 WT |
| **Wave 5 · 模块交付，最多三个额外检出** | **A** 承接 UX04/05 与 UI07 的壳层、插件中心、设置、首页（含 `workbench-app`、桌面断点、无重载切 Vault、唯一 Toaster、320px/safe-area）。**B** 顺序做 UX06/08 + UI03 的 Tasks/Inbox，再做 UX09 + UI07 的 Automations，沿 #24 08 新页面。**C** 顺序做 UX07 + UI05 的 Notes、UX10 + UI04 的 Mail/Ledger（删两处重复 Toaster）、UX11 + UI05 的 Versioning，再做 UX11 + UI06 的 Safe/SSH/HomeCLI。按目录交接，同一文件始终单写。Gemini B 复核 UX04/07/09/10。 | Wave 4 公共实现，另核对各域功能票 SHA | 五个采用票及对应 UX 票共享各域提交与验证；收齐十个插件贡献与专业适配。 |
| **Wave 6（统一文档与 E2E 规格一次写准，3 互斥 WT）** | **WT-1**：`#28 05` + UI08（收齐五个采用票与 #28 06 后启用门禁、更新设计系统及插件作者指南）+ 全批文档整合（`README.md`、`docs/mcp.md`、`docs/linux-server.md`、`skills/huhu-guide/*`；接 WT-3 的台账提交后单次运行 `node scripts/gen-notices.mjs`）<br/>**WT-2**：`#28 07` E2E 重写（补 `{ homecli: true, safe: true, mcp: true }`、`automation-linux-approval-revoke.spec.ts` 适配 `#24` `PlanService`、`acceptance.spec.ts:1710` 补 `homecli: true`、`packaged.spec.ts` 保精确 6 用例、`accept-linux-candidate.sh` 去 `[LINUX_PROBE]`）<br/>**WT-3**：`#24 09`（外部测试包、1k×100k 规模测试、`automation-center.spec.ts` 保 `P36`）+ `#21 10`（独写 `docs/upstream/ledger.md` 并交 SHA 给 WT-1；`web-share.spec.ts → web-host.spec.ts` 保 `P40`）+ `#27 06`（`tasks-layout.spec.ts`）+ `UX` 术语/动效测试同步（`shell.spec.ts` 等 WT-2 的 #28 07 提交后再接手） | Wave 5 合入 | 所有文档与 E2E 规格一次性与最终界面、D07 词表对齐；**彻底回收全部临时 worker 与本批无需复用的额外 worktree** |
| **Wave 7 · 同一候选验收与发布归档** | Lead 复用一个干净验收检出，按下文 11 条旅程串行完成全量、实包、亲手走查、性能与 UI09。保留 Gemini C 和独立 sol high 复核。推送经验证的发布 SHA、打下一个正式补丁标签，核验 CI、公开 Release，再推归档提交。 | Wave 6 功能、用例、文档均就绪，资源达到启动门槛 | 七成员与批次根报告齐备并已归档、五个 Issue 核实 CLOSED、本任务资源回收。 |

---

### 跨 Change 共享契约与文件唯一写者

| 共享文件或契约 | 唯一写者交接顺序 | Lead 核对与解除条件 |
| --- | --- | --- |
| `packages/contracts/src/kinds/automation.ts` 与 `plugins/automations/src/engine/{service,terminal-environment,index,approved-linux-shell}.ts` | **`#28 01`**（删 `terminalReleasePending`、注册 `homecliTerminal`）→ **`#24 06`**（吸收 `#28 02` 后端，迁 `automations.terminal.run` 直连 `homecliTerminal.launch`、删 `approved-linux-shell.ts` 与 `envRefs`/L7/L8）→ **`#24 07`**（清旧 rule 核心与 `automation-rule` kind） | 核对无旧 `homecliProtectedTerminal` / `approved-linux-shell` / `terminalReleasePending` 残留，且 `automations.terminal.run` 经 `PlanService` 直传 HC。 |
| `apps/engine/src/boot.ts` 启动装配 | **`#25`（02–04，已合入）→ `#24`（04–07，交付 `SHA₂`）→ `#21`（04/05/06/08 终接）** | 固定 7 段顺序：Vault/偏好 → 插件注册 → `#25` 内置激活 → `#24` 内置动作与 `ensureBuiltin` → 私有回环（`runtimeDir` `0o700`、`startLocalControl` 传 `{ host, keys }`）→ `#25` 外部协调与 `#24` 获准外部动作 → `#21` 公开 Host、`McpRegistries`、`moduleCredentialRoot` 与 4 处 `#21 08` 插件回调（删 `WebShareService`）。 |
| `plugins/automations/src/ui/**` | **`#24 08`**（删 `RuleEditor`/`RuleDraftDialog`/`RuleDetails`，建统一 UI 与简化 `TerminalApproval.tsx`）→ **`UX 09 + UI07`**（动效、唯一 Toaster/撤销、行 Popover、单滚动条、术语） | `#24 08` 交付 SHA 后再开 `UX 09`；核对 `TerminalApproval.tsx` 无 `executable`/`unavailableReason` 且绑定新计划。 |
| `plugins/tasks/src/ui/**` | **`#24 08`**（`TaskReminderPlans.tsx`）→ **`#27 05`**（内联 `TaskDetail` + 差量保存 + 离开保护）→ **`#21 09`**（深链 + 窄屏返回 + 会话过期冻结）→ **`UX 06 + UI03`**（5s 撤销、`Combobox`、`AnchoredPopover`、零抖动与 `tasks.css` 动效、删 L809 Toaster） | 每次交接登记 SHA 与同一 `T2`/`planId`，确认 `#27 05` 草稿保护与 `#21 09` 过期冻结在 `UX 06` 后零回归。 |
| `plugins/mail/src/ui/**` 与 `plugins/ledger/src/ui/**` | Mail：**`#24 08`**（`MailSyncSettings.tsx`/`MailComposer.tsx`）→ **UX10 + UI04**；Ledger：**UX10 + UI04**（独占） | `UX 10` 同步移除 `MailModule.tsx:604` 与 `ledger/index.tsx:281` 两处重复 `<WorkbenchToaster>`。 |
| `plugins/homecli/src/ui/**` 与 `plugins/ssh/src/ui/**` | **`#28 03`**（删 `ProtectedLaunchDialog.tsx`，`LaunchMenu.tsx` 加启动环境选择）→ **`#21 09`**（H5 主从 + 移动终端控制条）→ **UX11 + UI06**（统一 `<Select>`、`defaultAgent`、滑块、SSH 保护与右抽屉） | 核对 `WorkspaceCloseDialog.tsx` 任务/子终端保护未受影响，`LaunchMenu` 环境选择器保留稳定定位器。 |
| `packages/workbench-app/src/workbench.tsx` 与 `apps/desktop/src/main/index.ts` | **`#21 02`（已合入）→ `#21 09`**（15 模块深链与历史同步）→ **UX04 + UI07**（宿主根唯一自适应 Toaster、无重载切 Vault、G03 确认后的窗口下限、壳层减噪、320px/safe-area） | 按 G03 的最终确认核对窗口下限与导航断点，并在阈值两侧验证，全仓仅剩 1 处自适应 `<WorkbenchToaster>`。 |
| `packages/workbench/src/{settings,plugins,health,gateway}` | **#25 06 的现有界面 / #21 03/04/08 的实际交接 → UX05 + UI07** | `UX 05` 同步更新 `plugin-center.test.tsx:161` 等受 D07 文案影响的断言，并移除 `SettingsModule.tsx:124` 重复 Toaster。 |
| `scripts/check-lint-rules.mjs`、`oxlint.json`、`package.json` | **`#24 07`**（`lint-scheduling.mjs` 箭头/方法自调用反证）→ **`#28 06`**（HomeCLI 规则）→ **UI08**（作者门禁与反向归属规则） | 串行追加互不覆盖，核对 `pnpm lint` 与 `node scripts/check-lint-rules.mjs` 双向反证均退出 0。 |
| `docs/upstream/ledger.md`、`THIRD_PARTY_NOTICES.md`、`README.md`、`docs/{mcp,linux-server}.md`、`skills/huhu-guide/*` | 许可台账：**`#28 04` → `#21 10` → 单次 `node scripts/gen-notices.mjs`**；产品文档：**`UX 01`（D07 锁定）+ Wave 5 之后由 `#28 05` 一次写准** | 核对文档与真实 UI 文案、MCP 能力清单及 `huhu --skill` 输出 100% 一致，且 `THIRD_PARTY_NOTICES.md` 无 Go/`creack/pty` 残留。 |
| 共享 E2E：`web-share.spec.ts`、`automation-center.spec.ts`、`shell.spec.ts`、`packaged.spec.ts` | `web-share.spec.ts`：`#25 07`（P40）→ `#21 10`（改名 `web-host.spec.ts`）→ `UX`；`automation-center.spec.ts`：`#25 07`（P36）→ `#24 09` → `UX`；`shell.spec.ts`：`#25 07` → `#28 07` → `UX`；`packaged.spec.ts`：`#28 07` 独占（保持精确 6 用例） | 核对 `P36`、`P40` 断言零丢失，`packaged.spec.ts` 精确 6 用例对齐 `preview-platforms.yml` `[5,1,0,0]` 与 `accept-linux-candidate.sh`。 |
| `packages/ui/src/{index,components,styles}`、设置样例、菜单 | UI01 → UX02/03（各自动效与浮层责任）→ UI02；已交出的 API 供五组业务采用 | 一份反馈/浮层实现。需回改公共文件由该文件所有者串行处理，交出实际消费者及单测。 |
| 其余贡献与适配器 | UX06/08 + UI03；UX10 + UI04；UX07/11 + UI05；UX11 + UI06；UX04/05/09 + UI07 | UX11 分到 Versioning 及三个运维模块，UI07 分到壳层和 Automations，两票按目录汇总。UI09 逐个核对十插件、辅助入口及宿主。 |
| 作者规则、CI、设计系统及插件作者指南 | 根脚本 #24 07 → #28 06 → UI08；模块私有样式由各域写者清除。UI08 拥有作者指南，#28 05 拥有产品使用指南。 | 合法布局/适配通过、越界及核心反向泄漏各有失败样例。公开接口、所有调用与旧实现整合后一次替换。 |

---

## 上游固定提交核验汇总

| 上游仓库 | 固定提交 | 核验状态 | 引用归属 |
| --- | --- | --- | --- |
| DeepSeek Harness | `841f76d3c51966375ebed9b25512ebce4ac02079` | 已在本地 `temp/sources/deepseek-harness` 核验 | `#25` / `#21` |
| Magpie | `a8371c0b93818a180e5e8888ca0ea8aab349f4b3` | GitHub commit API 与 7 个 blob 已核验 | [#21 复用](../2026-12-05-issue-21-web-h5-unified-host/reuse.md) |
| Orca / T3 Code / Cronicle / Kestra | `272f5641` / `6a00740f` / `58594f35` / `61fba498` | GitHub commit API 与 10 个 blob 已核验 | [#24 复用](../2026-12-05-issue-24-automations-refactor/reuse.md) |
| Herdr App / Herdr Core | `a5b0c750` (`src/hc.rs`) / `f3add5ce` (`api/run.rs:185–201`) + 本地 `f1669660` / `779b8639` | 已 via GitHub API 与本地 `temp/sources/` 双重核验 | [#28 复用](../2026-12-06-issue-28-homecli-unified-hc-terminal/reuse.md) |
| Modern Web Guidance（12 篇指南） | `pnpx modern-web-guidance@latest`（2026-12-06 检索） | 12 篇官方指南已完整读取并落盘回退策略 | [UX 复用](../2026-12-06-whole-project-ux-and-apple-motion/reuse.md) |
| DeepSeek Harness / Grafana | `fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159` / `92f1fba9b4b6700328e99e97328d6639df8ddc3d` | UI 复用固定版本，独立于 #21/#25 的历史取样 | [核心 UI 源码及上游机制](../2026-12-07-core-ui-plugin-contract/reuse.md) |

---

## 资源与派发治理

七个成员共享 Huhu 主机的同一资源池。Lead 派发前实时查内存、父 cgroup、磁盘和 inode。资源快照见[接续记录](handoff.md)。

- **硬上限**：最多 **4 个 Git worktree**（主检出 + 3 个额外检出）、最多 **7 个同时存活的 Agent CLI 会话**（1 Lead + 最多 6 个 worker，含本机其他 Huhu 会话）、同机一次仅允许 **1 项验证或重负载任务**（经 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 串行；Vitest `maxWorkers ≤ 3`、Playwright 固定 `1` worker、全仓 `typecheck` 逐包串行）。
- **启动与熔断门槛**：启 worker / 建 worktree / 跑单文件定向单测前 `MemAvailable ≥ 12 GiB`（及有限祖先 cgroup 余量）；跑 E2E、开发服务器、构建、打包、批量安装或全仓检查前 `≥ 20 GiB`；相关卷可用 `≥ 40 GiB`、磁盘 `≤ 85%`、inode `≤ 90%`。运行中 `< 6 GiB`、出现 OOM 告警或磁盘跌破门槛时立即中止本任务重负载并保全日志。
- **测试职责**：实施者仅运行单个受影响 Vitest 文件（`pnpm exec vitest run <单文件>`），E2E 只写 spec 不跑，不得自行跑构建、打包、全仓 lint、`knip` 或全仓 typecheck；Lead 在 Wave 7 回收全部空闲 worker 与额外 worktree 后于单一干净 detached worktree 串行完成全量验证。
- 全 GPT 团队按当前[角色与模型](../../context/team/huhu-development-gpt.md)执行。临时 worker 不再派发。前端工作先执行 zh-modern-web-guidance 的 search/retrieve，并读 [CSS 分层经验](../../notes/errors/css-layering-and-refactor-pitfalls.md)。#28 D10 保留的能力与宿主边界按成员规格验收。

---

## 整体验收（Wave 7 单一候选 · 11 条跨 Change 组合旅程）

Lead 串行执行以下 11 条组合旅程。共同门禁含 pnpm lint、knip、逐包 typecheck、领域形式核验、全量单测（Vitest ≤3）及全量 Playwright（1 worker）。原件放被忽略的 `temp/dev/2026-12-05-program-issues-21-24-25/` 与成员子目录。

1. **全新 Vault 零隐含开启 → 按需启用（`#25` + `UX`）**：冷启动空白桌面与 Web 工作台，核对首屏无已关闭插件闪现，仅 `tasks`/`notes`/`automations` 运行，其余 8 项在插件中心可发现、未拉起后台定时、CLI 与公开 `/mcp` 不暴露其工具；全部可选插件关闭后仍可恢复开启。
2. **插件停用/恢复 × 通用定时 × 跨入口一致（`#25` + `#24` + `#21`）**：启用 `mail`/`homecli`/`mcp` 并建立 Tasks 扫描覆盖、To Do 提醒、Mail 指定版本草稿定时发信；停用 `mail` 后 Automations 显示 `blocked / plugin-disabled` 且零投递，公开 `/mcp` 与 HTTP API 立即拒权；恢复启用后幂等恢复、零重复计划。
3. **同端口统一 Host × 稳定 Web 主体 × 定时对账（`#21` + `#24`）**：无图形栈 Linux amd64 启动 `huhu serve` 发行包、显式 `host init-credentials`（`0600`）并创建 Web Key 与 Tool Key；浏览器经 `#key=` 登录触发 Automations/Tasks 派遣后模拟断线/重启，同一 Web Key 经 `[vaultInstance, "web", webKeyId]` 对账不重复派发；同端口 `/mcp` 经 Tool Key 完成 `tools/list` 与授权扫描，停监听后该 registry 立即注销而不影响私有通道。
4. **真实 HTTP LAN × 非安全上下文 × 浏览器文件与隔离预览（`#21` + `UX`）**：另一客户端访问 `http://<LAN-IP>:<port>`（`isSecureContext=false`），完成登录、Notes 中文与附件、Ledger/SSH UUID v4、剪贴板降级、>32 MiB 流式下载、隔离 HTML 预览与 15 模块深链刷新，且 320px/390px 无横向溢出并避让安全区。
5. **任务子树、内联直接编辑、来源提醒与手机返回（`#27` + `#24` + `#21` + `UX`）**：T1–T6 样例选父分类 A 核对计数/跨类图/稳定配色；在 `TaskDetail` 内联编辑 T2 正文后从来源区快捷改期，核对计划修订递增、任务版本不变与草稿留存；评论并完成走 5s 撤销 + 平滑折叠离场；窄屏返回走离开选择，会话过期时卸载前冻结草稿、零新提交。
6. **HomeCLI 统一 HC 终端全链、明文重读与无人值守（`#28` + `#24` + `#25` + `UX`）**：显式启用 `homecli`/`safe`/`mcp`，验证本地与远端普通交互、在 `LaunchMenu` 既有「启动选项」选启动环境启动、原生回显与关回显、实际 HC `argv`/进程链不含任何套壳或 `protected-launch-helper.cjs`、终端输出与自动化运行记录完整明文且 **Engine 重启后仍可重读存活会话输出**；验证经 `#24` `PlanService` 迁移的无人值守终端自动化同请求幂等、变量轮换与审批撤销；验证外部 `hc` worker 发现、受控 Codex 派遣（`#17` `task-journey.spec.ts`）、MCP 工具开放/关闭双态与非桌面传入 `environment` 拒权；确认无残留 `hc-serve-*`/`hc-hold-*`。
7. **全仓 UX 亲手走查与 Apple 级动效性能实测（`UX` + `#24` 规模基线）**：
   - 在真实 Electron 桌面与独立 Web/H5（320/390/820/1280px，鼠标 + 纯键盘 + 触摸仿真）亲手走通壳层（无重载切 Vault、`QuickCapture` 保草稿、`CommandPalette` 1 字中文不频闪、唯一深浅色自适应 Toast、连点打断弹窗与抽屉）及全部 10 大模块；验证 `data-motion="reduced"` 与系统 `prefers-reduced-motion: reduce` 双路径下位移归零但加载 Spinner 持续运行不冻僵。
   - 性能实测：① `#24` 1,000 计划 × 100,000 发生 SQLite 查询/翻页/恢复基线；② `UX` 1,000 条任务/收件箱/流水夹具 Chromium DevTools Performance trace（60Hz 首次反馈 **P95 ≤ 100ms**、>33.4ms 慢帧 **< 5%**、动效长任务 **= 0**，并另报 120Hz 实测）+ 正常播放连续帧验证无闪烁/重排/溢出；③ `pnpm visual:compare`（4 主题 × 深浅色 × 3 密度 × 3 字号 × 4 视口 × 减少动效）+ 与最终确认原型并排核对 + Gemini 顾问节点 C 体验复核。
8. **实包构建、零 Helper 负向验收与无 Go 交付链（`#28` + `#21`）**：在 Linux 构建并实际启动桌面 AppImage（`scripts/accept-linux-candidate.sh` + `packaged.spec.ts` 精确 6 用例）与 Linux amd64 Server 发行包（`linux-server-package.spec.ts`、`huhu --skill`），验证包内零 `huhu-agent-pty` / `protected-launch-helper.cjs` / 旧环境变量、`pnpm lint`（含 #24、#28、UI08 及 CSS/OK 护栏）、`pnpm knip`、逐包 `typecheck`、`dev-formal-verify-huhu-domains/check.mjs` 与精简 `PATH` 模拟检查全绿。
9. **核心值传播、专业渲染与作者门禁（UI09）。** 实际改变一个核心焦点或尺寸值，比较 Tasks、Mail、Settings 的计算样式并恢复候选。逐插件记录 Electron、Web/H5 贡献；以真实输入法和失败重试验证任务，键盘与拖动验证邮件。四主题浅深下核对 ECharts、OK、xterm 保留选择、草稿、会话；正反夹具和生产 CI 覆盖 CSS/JS/SVG 及反向核心泄漏。留诊断、样式、截图、减动/正常帧与明确未运行项。[六项通过标准](../2026-12-07-core-ui-plugin-contract/spec.md#实际验收)
10. **独立 GPT 两轴只读审查。** 在冻结候选上，由独立 `gpt-6.2-sol high` 对照七份规格与工程规范审查 diff、运行证据和 trace。修复 P0/P1 后重验受影响项并让同一职责的独立审查核对最终 SHA。
11. **发布、归档与回收。** 核对最新正式版、远端 main、版本文件和可用标签；按发布手册核验 CI、标签 SHA、Windows x64 / macOS arm64 / Linux x64 桌面安装包、Linux amd64 Server/Web、`SHA256SUMS.txt` 与零 Go/helper。制品存在且校验和一致才公开并回读 Release。仅按文首清单逐项归档，禁止将整个 `.agents/dev/changes/` 作为归档输入。七成员及批次根 `evidence.md` 引用同一发布 SHA、复现记录、真实结论和未验证项。用 dev-archive 统一归档七成员及批次，更新长期知识与环境记录、修复迁移后的跨成员/原型/Goal 链接，另推归档提交。随后只关闭 #21/#24/#25/#27/#28，逐个核对 CLOSED。最后核对 worktree、HC、残留进程与磁盘，只回收本任务资源。

总报告附七项各自结论、发布与归档两个 SHA、Release 与制品校验、#28 四样强制证据、性能和 UI09 覆盖表、Gemini/独立复核、五单状态、归档路径及资源结果。遇到硬门禁时保存已完成工作与真实阻塞，恢复后接续。

---

## 可直接用于后续实施的 Goal 提示词

实施时直接复制批次内受版本管理的[启动提示词](goal.md)。
