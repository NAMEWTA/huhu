# Huhu 六变更统一批次编排计划（#21、#24、#25、#27、#28 与全仓 UX/Apple 动效）

本批次沿用既有目录 `.agents/dev/changes/2026-12-05-program-issues-21-24-25/`，将原先四项与新增两项共 **六个 Change、52 张票** 纳入统一编排，在同一整合候选 SHA 上一次性完成验证、发布与归档：

1. **[#25 插件默认启停](../2026-12-05-issue-25-plugin-default-enabled/brief.md)**（7 票：01–07）
2. **[#24 通用定时重构](../2026-12-05-issue-24-automations-refactor/brief.md)**（9 票：01–09）
3. **[#21 Web/H5 统一 Host](../2026-12-05-issue-21-web-h5-unified-host/brief.md)**（10 票：01–10）
4. **[#27 任务分类与详情](../2026-12-05-issue-27-task-tree-and-detail/brief.md)**（6 票：01–06）
5. **[#28 HomeCLI 统一 Herdr Core 终端后端重构](../2026-12-06-issue-28-homecli-unified-hc-terminal/brief.md)**（8 票：01–08，2026-12-06 并入）
6. **[全仓 UX 深修与 Apple 级状态变化动效](../2026-12-06-whole-project-ux-and-apple-motion/brief.md)**（12 票：01–12，2026-12-06 并入）

**最终交付终点**：由唯一 Lead 统筹全仓实施与跨变更集成，在同一冻结整合候选上完成 Linux 全量自动化检验、真实桌面与 Web/H5 亲手走查、1,000 条夹具性能实测（#24 规模基线 + UX 60Hz/120Hz trace）、实包启动验证及独立 GPT（`codex gpt-6.2-sol high`）两轴审查闭环；推送 `origin/main` 并打下一个补丁版本标签（当前正式版 `v0.0.3` → 目标 `v0.0.4`），核验 GitHub CI 产出完整的 **Windows x64、macOS arm64、Linux x64 桌面安装包及 Linux amd64 服务/Web 制品**（零 Go 依赖、零 `huhu-agent-pty` / `protected-launch-helper.cjs`）并公开 Release；随后一次 `dev-archive` 归档全部六个 Change 与本批次文档，关闭 GitHub Issues `#21、#24、#25、#27、#28`（UX/动效无远端 Issue），并彻底回收本机临时资源。

- **当前实态核验基线**：`main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`（2026-12-06，与 `origin/main` 一致；历史四项文档审查基线见[审查记录](review.md)）
- **历史协作记录**：[三项文档协作](../../../system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md) · [#27 与四项原型协作](../../../system/herdr-core/2026-12-05-issue-27-batch-prototypes/topic.md) · [四项实施派发清单](../../../system/herdr-core/2026-12-05-four-issue-delivery/manifest.tsv)
- **项目约束、团队与发布手册**：[项目指令](../../../../AGENTS.md) · [环境记录](../../context/environment.md) · [全 GPT 团队](../../context/team/huhu-development-gpt.md) · [混合团队](../../context/team/huhu-development.md) · [发布手册](../../deploy/github/runbook.md)

---

## 当前接续点

截至 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`（核验于 2026-12-06），六变更 **52 张票** 的真实状态为：**14 张已完成并有证据、4 张代码已入 `main` 待补验收/证据、8 张部分完成、26 张未开始**（明细见[接续记录](handoff.md)）。五个远端 Issue（`#21、#24、#25、#27、#28`）均为 `OPEN`、评论数为 `0`；最新正式版仍为 `v0.0.3`。

> [!IMPORTANT]
> **纠偏说明**：`UX & Apple 动效` 的 [原始来源说明](../2026-12-06-whole-project-ux-and-apple-motion/source/request.md) 曾假定 `#21/#24/#25/#27` 已随 `b2b1352b` 全部完成，实测核验并非如此——当前 `main@b2b1352b` 存在三处尚未合拢的半成品接缝，团队开工前必须清楚：
> 1. `apps/engine/src/boot.ts` 尚未完成 `#24 06/07 → #21 04/05/06/08` 交接：`serve.ts:28–33` 与 `main.ts:129` 已传入 `moduleCredentialRoot` 与 `publicHost`，但 `boot.ts` 仍缺少对应字段、`0o700` 运行目录权限、`startLocalControl` 的 `{ host, keys }` 参数、`McpRegistries` 及 `#21 08` 四处插件回调，且旧 `WebShareService` 仍在运行。
> 2. `#24 06` 在 `b2b1352b` 迁移了 Versioning/Notes/Ledger/SSH 四组引擎代码，但未同步更新它们的单测（`periodic-sync.engine.test.ts`、`ledger/test/fixture.ts` 等），另有 3 组消费者（含 `automations.terminal.run`）未迁；`plugins/mail/src/ui/MailSyncSettings.tsx:41` 仍调用已删除的 `mail.sync.setInterval`（待 `#24 08` 替换）。
> 3. 本机仍有历史遗留未回收资源：1 个干净的 detached worktree（`.agents/dev/worktree/four-issue-linux`，位于 `40a53f9c`，占 1.8 GiB）与 4 个 Herdr Core 终端（`t2cw` 空闲 + `t2d4`/`t2d5`/`t2d6` 已处于 `error`）。另存在与本批次无关的已修改文件 `.agents/skills/dev-session-history/SKILL.md`，**严禁擅自还原或随本批次提交**。

### 立即可以开工的前沿（不依赖未决产品确认）

Lead 回收上述历史残留的 `four-issue-linux` worktree 与已报错 worker（`t2d4`/`t2d5`/`t2d6`）并复核内存/磁盘后，可立刻并行推进四件事：

1. **门禁 0 — 完成 `UX 01` 剩余确认（不重做原型）**：离线 26 文件原型已建成并通过 23/23 无头 Chromium 断言与视觉复核（SHA-256 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`）。仅需执行 Gemini 顾问评审并一次性向用户汇报以锁定 **D03、D07、D10**、视觉基线口径及真机发布口径，解锁 `UX 02–11`。
2. **Wave 1 主干 — [#28 01 合约、内核与 HomeCLI 统一 HC 引擎](../2026-12-06-issue-28-homecli-unified-hc-terminal/tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md)**：立即删 `native/agent-pty/` 与双层套壳/输出遮蔽，交付 `homecliTerminal` 服务与精简契约——**优先合入以彻底解耦 `#24 06` 的 `automations.terminal.run` 迁移（见冲突裁决 C01）**。
3. **Wave 1 并行 — `#24 05` 补尾**：Mail 同步与定时草稿引擎已入 `b2b1352b`，补齐 `tests/e2e/workflows/automation-mail-chain.spec.ts`、核验 `outbox-engine.test.ts` 与 `evidences/05-mail-chain.md`。
4. **Wave 1 并行 — `#25 06/07` 证据收口**：核对 `3cf8a859`（插件中心）与 `b2b1352b`（78 份 E2E 偏好夹具、`shell.spec.ts`、`web-share.spec.ts` P40、`automation-center.spec.ts` P36/P37），补齐分票记录并正式把后两份共享 E2E 交接给下游。

---

## 成员总表（6 个 Change · 52 张票）

| 成员 Change | 票数与当前实态（`main@b2b1352b`） | 权威记录 | 核心交付结果 | 验收规模 |
| --- | --- | --- | --- | --- |
| **#25 插件默认启停** | **7 票**（01–05 已验收；06–07 代码已入 `main` 待补证据与终验） | [简报](../2026-12-05-issue-25-plugin-default-enabled/brief.md) · [决策](../2026-12-05-issue-25-plugin-default-enabled/decisions.md) · [规格](../2026-12-05-issue-25-plugin-default-enabled/spec.md) · [计划](../2026-12-05-issue-25-plugin-default-enabled/plan.md) · [证据](../2026-12-05-issue-25-plugin-default-enabled/evidences/) | 11 个内置插件（含内核 `mcp`）与外部扩展按 `userOverride ?? manifest.defaultEnabled ?? false` 决策；原子/只读偏好；硬依赖不绕过开关；外部安装保持关闭；两端首屏不闪现。 | P01–P42（42 项） |
| **#24 Automations 重构** | **9 票**（01–03 已验收；04 代码已入待补 E2E/证据；05–06 部分完成；07–09 未开始） | [简报](../2026-12-05-issue-24-automations-refactor/brief.md) · [决策](../2026-12-05-issue-24-automations-refactor/decisions.md) · [规格](../2026-12-05-issue-24-automations-refactor/spec.md) · [计划](../2026-12-05-issue-24-automations-refactor/plan.md) · [证据](../2026-12-05-issue-24-automations-refactor/evidences/) | 作用域动作注册表、`builtin`/`user` 两类计划、字段级锁定、单一本地 SQLite 计划与发生库、三断点恢复；全量 24 项消费者迁移（含直连 `#28` `homecliTerminal`）；清零旧 `automation-rule`/L1–L11 与升级调度 lint。 | A1–A8 + C01–C24 + L1–L11 |
| **#21 Web/H5 统一 Host** | **10 票**（01–02 已验收；07 待 `boot.ts` 跑 E2E；03–06/08 缺 `boot.ts` 接线或旧入口清理；09 仅纯 URL；10 未开始） | [简报](../2026-12-05-issue-21-web-h5-unified-host/brief.md) · [决策](../2026-12-05-issue-21-web-h5-unified-host/decisions.md) · [规格](../2026-12-05-issue-21-web-h5-unified-host/spec.md) · [计划](../2026-12-05-issue-21-web-h5-unified-host/plan.md) · [证据](../2026-12-05-issue-21-web-h5-unified-host/evidences/) | 独立 `packages/workbench-app` 与 `apps/web`；`GatewayTokens` v2（`web`/`tool`）；同端口承载 Web/API/WS/附件/`/mcp`；Linux 无图形栈 `huhu serve` 与 `ServerCredentialProtection`；HTTP LAN 能力、流式下载、隔离预览、15 模块深链与手机 H5。 | A01–F07（43 项） |
| **#27 任务分类与详情** | **6 票**（01–04 已验收；05–06 未开始） | [简报](../2026-12-05-issue-27-task-tree-and-detail/brief.md) · [决策](../2026-12-05-issue-27-task-tree-and-detail/decisions.md) · [规格](../2026-12-05-issue-27-task-tree-and-detail/spec.md) · [计划](../2026-12-05-issue-27-task-tree-and-detail/plan.md) · [证据](../2026-12-05-issue-27-task-tree-and-detail/evidences/) | 父分类聚合全部后代，列表/图/批选共用范围；卡片展示直属分类与普通标签、自动稳定配色；宽窄屏详情内联直接编辑并保护未保存草稿。 | T01–T13（13 项） |
| **#28 HomeCLI 统一 HC 终端** | **8 票**（01–08 全部未开始，文档完备） | [来源](../2026-12-06-issue-28-homecli-unified-hc-terminal/source/github-com-NAMEWTA-huhu-28.md) · [简报](../2026-12-06-issue-28-homecli-unified-hc-terminal/brief.md) · [调研](../2026-12-06-issue-28-homecli-unified-hc-terminal/research.md) · [复用](../2026-12-06-issue-28-homecli-unified-hc-terminal/reuse.md) · [决策](../2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md) · [设计](../2026-12-06-issue-28-homecli-unified-hc-terminal/design.md) · [规格](../2026-12-06-issue-28-homecli-unified-hc-terminal/spec.md) · [计划](../2026-12-06-issue-28-homecli-unified-hc-terminal/plan.md) | 删除 `native/agent-pty/` 与 `protected-launch-helper.cjs` 双套终端套壳及输出遮蔽，统一 Herdr Core 托管全部交互/启动环境/无人值守终端，桌面专用 `environment` 收拢进统一启动接口，清零 Go CI/三方许可并补 HomeCLI 架构回归护栏。 | S01–S10 / A1–A7 + 4 项强制交付证据 |
| **全仓 UX 与 Apple 动效** | **12 票**（01 原型已建成并过 23/23 自测，待 Gemini 评审与用户确认；02–12 未开始） | [来源](../2026-12-06-whole-project-ux-and-apple-motion/source/request.md) · [简报](../2026-12-06-whole-project-ux-and-apple-motion/brief.md) · [调研](../2026-12-06-whole-project-ux-and-apple-motion/research.md) · [复用](../2026-12-06-whole-project-ux-and-apple-motion/reuse.md) · [决策](../2026-12-06-whole-project-ux-and-apple-motion/decisions.md) · [设计](../2026-12-06-whole-project-ux-and-apple-motion/design.md) · [规格](../2026-12-06-whole-project-ux-and-apple-motion/spec.md) · [引导](../2026-12-06-whole-project-ux-and-apple-motion/guide.md) · [计划](../2026-12-06-whole-project-ux-and-apple-motion/plan.md) | 落位「复杂留给系统」八项原则与统一 Apple 物理 `linear()` 状态变化动效语言；唯一自适应 Toaster、可打断 Dialog/Popover/抽屉/手势、精细减少动效（不冻 Spinner）、清 5 处重排动效、壳层与 10 大业务模块全量体验深修、1,000 条 60Hz/120Hz 性能实测。 | S01–S10 + 1k 性能 trace + Gemini 顾问 + 独立 GPT 审查 |

---

## 用户确认记录

### 1. 已确认并锁定（实施直接沿用，不重复提问）

- **四套既有原型与产品基线（2026-12-06 用户确认）**：
  - `#21 P1/P2`（`9ea7d6ddbf62`）、`#24`（`2bcb489c7590`）、`#25`（`9f6ebd0ae2d2`）、`#27`（`811a1dc4561e`）均已确认，离线复原包见 [原型导航](prototypes.html) 与 [冻结原型 ZIP](recovery/huhu-previews-f250c3e65322.zip)（SHA-256 `f250c3e6532206ace206db428512b8caf33d31671903b258960ee56760d59891`）。[指纹实测](../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/confirmed-prototype-hashes.log) · [#21](../2026-12-05-issue-21-web-h5-unified-host/prototype-review.md#用户确认) · [#24](../2026-12-05-issue-24-automations-refactor/prototype-review.md#用户确认) · [#25](../2026-12-05-issue-25-plugin-default-enabled/prototype-review.md#用户确认) · [#27](../2026-12-05-issue-27-task-tree-and-detail/prototype-review.md#用户确认)
  - 已锁定产品规则：`#25 K1/K2`（仅 `tasks`/`notes`/`automations` 默认开，其余 8 项含 `mcp`/`homecli` 默认关；无兼容直接替换）、`#24 D03/D10/D13`（SSH 监控每面板一条内置计划，专注归用户计划，单库 `<vault.root>/.huhu/automations/automations.sqlite` DELETE 模式且排除打包与 Git）、`#21 D02/D05/D07`（24h 会话、每 Key 16 / 全局 256、限流 10/5m 与 120/m、`host init-credentials` `0600` 根密钥缺失 fail-closed、Web Mail OAuth 仅 HTTPS+自备客户端）、`#27 D4`（详情面板内保存/取消，带修改离开提供保存/放弃/继续）。
- **#28 全部架构决策（D01–D14 已定，零新 UI 布局）**：直接依据 Issue #28 与 `AGENTS.md` 零兼容原则锁定；仅在 `LaunchMenu.tsx` 既有「启动选项」区新增启动环境选择并移除 `ProtectedLaunchDialog.tsx`，不设独立确认原型（[#28 D09](../2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md)），可直接开工。

### 2. 新增待用户确认项（`UX 01` 与整批发布口径，合并一次提问，不阻塞后端波次）

所有以下条目均给出推荐默认基线；Lead 完成 Gemini 顾问对已有 `UX` 原型的快审后合并向用户确认，**仅受阻 `UX 02–11` 与对应文档/终验口径**，Wave 1–3 的后端与功能 UI 正常推进：

| 编号 | 待决主题 | 推荐默认基线 | 受阻范围与改选影响 |
| --- | --- | --- | --- |
| **G01 · UX 原型与 D03 动效曲线** | 确认离线交互原型（[打开原型](../2026-12-06-whole-project-ux-and-apple-motion/prototype/index.html) · [走查记录](../2026-12-06-whole-project-ux-and-apple-motion/prototype-review.md)，SHA-256 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`，已过 23/23 浏览器断言）与 `linear()` 曲线手感 | 采纳原型内 `Snappy / Smooth / Settle` + 180ms 入场 / 140ms 退场 + 精细减少动效（保留 80ms 淡变与 `hu-reduced-pulse` 加载态） | 阻塞 `UX 02–11` 开工；若微调曲线或局部布局，仅增量修订原型并重算指纹，不推倒重做。 |
| **G02 · UX D07 术语净化边界** | 统一全仓去黑话的精确词表边界，防止与 `#21/#28` 文档、CLI 帮助及 60+ E2E 文本断言互相撕裂 | **分层净化（推荐）**：① **彻底清除**纯内部工程黑话（`L0`/`compile`/`墓碑`/`缓存代`/`同步游标`/`账本字典`/`原发生`/`停止接单`/`期望开启`/`硬依赖`/英文口号）；② 对跨 CLI/MCP/文档的高频产品词（`Vault`→资料库、`公开 Host`→网页与远程访问、`Web Key`/`Tool Key`→网页/外部工具访问密钥、`Space`→工作空间），主界面按词典中文化、技术/文档/CLI 帮助首次出现括注原词，**统一延后由 `#28 05` 一次写准全部文档并在 `UX` 波次同步更新单测/E2E 定位器（优先 `data-testid`）**。 | 备选：保留 `Vault`/`Web Key`/`Tool Key`/`Space` 原词仅清纯黑话。影响 `UX 04–11`、`#28 05` 与受影响单测/E2E 断言。 |
| **G03 · UX D10 断点对齐** | 消除桌面 `BrowserWindow.minWidth = 800` 与全仓 `< 820px` 窄屏抽屉断点的 20px 冲突 | **推荐锁定**：将 `apps/desktop/src/main/index.ts:235` `minWidth` 由 `800` 调至 `820`，**全仓维持 `< 820px` 不变**（并将 `UX 11` Versioning 窄屏阈值从 `< 760px` 对齐为共享 `< 820px`）。 | 1 行改动零破坏，完全保住 T3、四套已确认原型及 8 份现有单测/E2E 的 `819/820` 边界；若改为 `< 768px` 将引发全仓样式与 8 份测试大改。 |
| **G04 · 视觉对照终版基线** | `UX` 会对全仓壳层、按钮、弹窗与 10 大模块做动效与减噪升级，最终 A09 视觉核对如何衔接 `#21/#24/#25/#27` 四套旧原型 | **整合口径（推荐）**：`#21/#24/#25/#27` 四套已确认原型继续约束**功能结构与业务路径**；经用户确认后的 `UX` 原型（`59901219851b` 终版）作为最终发布候选的**统一视觉与动效基线**，消除「先按旧原型逐页修图再被 UX 改掉」的重复返工。 | 若要求先在 Wave 3 末尾对旧四套原型做独立视觉过关再进 Wave 4，Lead 额外增加一轮视觉截图检查。 |
| **G05 · 真机范围与团队口径** | ① `#21 F01` 要求 Android Chrome / iPhone Safari 实机验证，Linux-only 主动测试下是否允许以「单列为未验证」放行 `v0.0.4`；② `#28` 与 `UX` 执行团队沿用全 GPT（`huhu-development-gpt.md`）还是切混合团队（`huhu-development.md`） | ① 主动测试限 Linux，真机缺失单列为未验证，**请求用户明确是否豁免 `v0.0.4` 真机硬门禁**（不擅自豁免）；② 执行层统一采用 `huhu-development-gpt.md`，**同时保留 `UX D14` 要求的 Gemini 顾问（方案/文案/交互）与独立 `gpt-6.2-sol high` 审查**。 | 若用户要求真机实测为发布硬门禁，则在 Linux 验收完后暂停打标等待用户自测回传。 |

### 原型版本与恢复

五套原型入口均支持离线直接打开，统一入口见 [原型导航](prototypes.html)：
- **四套已确认原型（`#21`、`#24`、`#25`、`#27`）**：下载 [冻结原型 ZIP](recovery/huhu-previews-f250c3e65322.zip)（SHA-256 `f250c3e6532206ace206db428512b8caf33d31671903b258960ee56760d59891`；前版包 `0f8919ef5541…` 同存于 `recovery/` 以符合 `scripts/check-development-evidence.mjs` 规则），完整解压后打开根目录 `index.html`，并与各成员 `prototype-review.md` 目录指纹逐一核对即可复原。
- **第五套待确认原型（`UX & Apple 动效`）**：直接打开 [UX 原型入口](../2026-12-06-whole-project-ux-and-apple-motion/prototype/index.html)（26 文件完全离线自包含，SHA-256 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`，已通过 23/23 无头 Chromium 断言与 4 截图复核）；`#28` 无新增 UI 布局，不设独立原型。

---

## 跨 Change 冲突裁决与可整合项

下表列出六变更并入同一编排后核实出的 **全部 10 处实质冲突、遗漏与可整合点**。各实施者与 Lead 严格按裁决执行，**禁止沿过期单票文档各自为战**：

| 编号 | 涉及 Change 与文件 | 冲突 / 遗漏事实（实证于 `main@b2b1352b`） | 统一裁决与整合方案 |
| --- | --- | --- | --- |
| **C01 · Automations 终端引擎双改整合** | `#24 06/07` × `#28 01/02`：`packages/contracts/src/kinds/automation.ts`、`plugins/automations/src/engine/{service,terminal-environment,index,approved-linux-shell}.ts`、`plugins/automations/test/{service,rule-operations}.test.ts` | `#24 06` 尚未迁移 `automations.terminal.run`（`service.ts`、`approved-linux-shell.ts`、`terminal-environment.ts` 均仍在役）。若 `#24 06` 先迁旧 `homecliProtectedTerminal`/`approved-linux-shell`，`#28 02` 马上又全部删除；反之 `#28 02` 改旧 `service.ts` 后 `#24 07` 又删旧 rule 核心与 `rule-operations.test.ts`。 | **严格顺序与任务整合**：**`#28 01` 先于 `#24 06` 剩余部分落地**，先删除 `native/agent-pty`、`AgentProtectedDirectory`、`terminalReleasePending`（`kinds/automation.ts:80`）、`homecli.sessions.release` 并注册 `homecliTerminal`。随后 **`#24 06` 直接吸收 `#28 02` 的后端改造**：一次性把 `automations.terminal.run` 迁入 `PlanService` 并直连 `homecliTerminal.launch`，同步删除 `approved-linux-shell.ts` 与 `L6–L8`/`releaseTerminal`；同时由同一波次更新 `#28 02` 列的 `apps/cli/test/approved-terminal.test.ts` 与 `apps/engine/test/{module-credential-host,web-share,engine}.test.ts` 及修补 `b2b1352b` 遗留的 4 组 `#24 06` 消费者单测。**零返工。** |
| **C02 · Automations UI 删除与重写顺序** | `#24 08` × `#28 02` × `UX 09`：`plugins/automations/src/ui/**`（含 `TerminalApproval.tsx`、`RuleEditor.tsx`、`RuleDetails.tsx`、`RuleDraftDialog.tsx`） | `#24 08` 将删除 `RuleEditor.tsx`/`RuleDetails.tsx`/`RuleDraftDialog.tsx` 并按确认原型重建统一工作台；`#28 02` 需删 `TerminalApproval.tsx` 的 `executable`/`unavailableReason`；`UX 09` 原票仍指向将被删除的 `RuleEditor.tsx`/`RuleDetails.tsx`。 | **严格串行 `#24 08`（合并吸收 `#28 02` 对 `TerminalApproval.tsx` 的简化并改绑迁移后的终端计划身份）→ `UX 09`**。`UX 09` 废止原票对已删 `RuleEditor.tsx`/`RuleDetails.tsx` 的路径指针，直接在 `#24 08` 的新目录/编辑器/检查器组件上落地 Toast/5s 撤销、行 `AnchoredPopover`、`CrossfadeSwitch`、单滚动条修复、条件 Dialog 改造与最终术语。 |
| **C03 · Tasks 与 Mail UI 四段串行** | `#24 08` × `#27 05` × `#21 09` × `UX 06/10`：`plugins/tasks/src/ui/{TaskDetail,TaskEditor,TasksModule,TaskReminderPlans}.tsx`、`plugins/mail/src/ui/{MailSyncSettings,MailComposer,MailOutbox,MailModule}.tsx` | Tasks 详情同时被 4 票改写；`UX 06` 原票指针 `TaskDetail.tsx:267–284`（点日期开模态 `TaskEditor`）基于 `#27 05` 之前旧码，而 `#27 05` 会把 `TaskDetail` 改为内联直接编辑。Mail 中 `MailSyncSettings.tsx:41` 仍调用已删 `mail.sync.setInterval`，必须等 `#24 08` 修正。 | **严格串行**：Tasks 按 **`#24 08` → `#27 05` → `#21 09` → `UX 06`**；Mail 按 **`#24 08` → `UX 10`**。`UX 06` 以 `#27 05` 内联 `TaskDetail` 为准（保留 `CommentComposer` 5s 撤销、日期 `AnchoredPopover`、`Combobox` 依赖、零抖动侧栏与 `tasks.css` 动效，删 `TasksModule.tsx:809` 重复 Toaster）。 |
| **C04 · HomeCLI & SSH UI 与控件规范冲突** | `#28 03` × `#21 09` × `UX 11` × `#28 07`：`plugins/homecli/src/ui/{ProtectedLaunchDialog,LaunchMenu,HomecliModule,HomecliSettingsPage,ScopedTerminal,WorkspaceCanvas,WorkspaceCloseDialog}.tsx`、`plugins/ssh/src/ui/**` | ① `#28 03` 原设计在 `LaunchMenu.tsx` 写原生 `<select name="environment">`，与 `UX/design.md` 统一 `@huhu/ui <Select>` 冲突；② `UX 11` 将 `LaunchMenu.tsx:77` 默认项改为 `settings.defaultAgent`（不再固定 `"shell"`），改变默认按钮 `data-testid`；③ `#21 09` 需向 HomeCLI/SSH 注入移动端终端控制条。 | **严格串行 `#28 03` → `#21 09` → `UX 11`**。① `#28 03` 删除 `ProtectedLaunchDialog.tsx` 并收拢启动环境入口；`UX 11` 将其统一为 `@huhu/ui <Select>` 并保留稳定 `data-testid`/`aria-label`。② `#28 07` 的 E2E 显式选择目标 provider，不隐式假设默认是 `"shell"`。③ `#28 03` 与 `UX 11` 均**严守 `WorkspaceCloseDialog.tsx` 的任务/子终端关闭保护语义**。 |
| **C05 · 补齐 `UX` 遗漏的 `workbench-app` 与 2 处 Toaster** | `#21 02/09` × `UX 04/10`：`packages/workbench-app/src/workbench.tsx`、`plugins/mail/src/ui/MailModule.tsx:604`、`plugins/ledger/src/ui/index.tsx:281`、`apps/desktop/src/renderer/main.tsx:146` | ① `#21 02` 已将 `WorkbenchApp`/`PluginFilter`/`ReminderToasts`/`AppShell` 迁入 `packages/workbench-app/`，`UX 04` 边界遗漏该目录；② `UX D01` 仅盘点 3+1 处 Toaster，代码实测为 **7 处 `<WorkbenchToaster>` + 1 处 `<Toaster>`**，遗漏了 `MailModule.tsx:604` 与 `ledger/index.tsx:281`。 | ① 将 `packages/workbench-app/**` 正式纳入 **`UX 04`** 独占写入域，且严格排在 **`#21 09`** 完成 15 模块深链之后；② 唯一自适应 `<WorkbenchToaster>` 升至宿主根（整合 `exit-save`）；③ 在 **`UX 10`** 明确增补移除 `MailModule.tsx:604` 与 `ledger/index.tsx:281` 两处重复实例，实现全仓真正的「唯一 Toaster」。 |
| **C06 · `< 820px` 断点统一** | `UX D10`/`UX 11` × T3/`#21`/`#24`/`#25`/`#27`：`apps/desktop/src/main/index.ts:235`、`packages/ui/src/components/SlideDrawer.tsx:48`、`plugins/versioning/src/ui/**` | 桌面 `minWidth: 800` 与全仓已锁定的 `< 820px`（5 生产文件 + 6 单测 + 2 E2E + 4 已确认原型）冲突；`UX 11` 另写了 Versioning `< 760px`。 | 在 **`UX 04`** 将 `apps/desktop/src/main/index.ts:235` 改为 `minWidth: 820`，全仓统一保留 `< 820px`；`UX 11` 的 Versioning 窄屏直接复用 `useNarrowNavigation()`（`< 820px`）。 |
| **C07 · `#25` 默认关闭矩阵对 `#28 07` 与 `UX 12` 的夹具约束** | `#25` × `#28 07` × `UX 12`：`tests/e2e/agents/linux-environment.spec.ts`、`tests/e2e/workflows/{automation-linux-approval-revoke,acceptance}.spec.ts` | `#25` 已将 `homecli`/`mcp`/`safe`/`mail`/`ledger`/`inbox`/`ssh`/`versioning` 设为默认关闭。`#28 07` 原票未提及插件偏好预置；现有 `automation-linux-approval-revoke.spec.ts:8` 与 `acceptance.spec.ts:1710` 均漏启 `homecli: true`，且前者调用 `#24 07/08` 将删除的 `automations.create` 与 `[data-testid="rule-row"]`。 | ① `#28 07` 重写 `linux-environment.spec.ts` 时必带 `seedPluginPreferences(..., { homecli: true, safe: true, mcp: true })`；② `automation-linux-approval-revoke.spec.ts` 补 `homecli: true` 并改用 `#24` `PlanService` 能力与新定位器；③ `acceptance.spec.ts:1710` 补 `homecli: true`；④ `UX 12` 亲手走查与 1,000 条夹具均显式启用被测插件。 |
| **C08 · Lint、文档、三方许可与共享 E2E 唯一写者串联** | `#24 07` × `#28 04/05/06/07` × `#21 03/10` × `#25 07` × `UX`：`scripts/check-lint-rules.mjs`、`docs/upstream/ledger.md`、`THIRD_PARTY_NOTICES.md`、`README.md`、`docs/{mcp,linux-server}.md`、`skills/huhu-guide/*`、`shell.spec.ts`、`web-share.spec.ts`、`automation-center.spec.ts`、`packaged.spec.ts` | 多票同写相同校验脚本、文档、许可台账与 E2E 文件，并发必冲突或文案失配。 | ① `scripts/check-lint-rules.mjs`：**`#24 07` → `#28 06`** 串行；② `docs/upstream/ledger.md`：**`#28 04` → `#21 10` → 单次 `node scripts/gen-notices.mjs`**；③ 全部面向用户的产品与指南文档（`README.md`、`docs/mcp.md`、`docs/linux-server.md`、`skills/huhu-guide/*`）延至 `UX D07` 定案与 Wave 5 之后由 **`#28 05` 统一一次写准**；④ 共享 E2E 交接：`web-share.spec.ts`（`#25 07` P40 → `#21 10` 改名 `web-host.spec.ts` 清 `gateway.tokens.*` → `UX` 适配）、`automation-center.spec.ts`（`#25 07` P36 → `#24 09` 改 `PlanService` → `UX` 适配）、`shell.spec.ts`（`#25 07` L4120–4335 → `#28 07` L2501–2617 → `UX` 适配）、`packaged.spec.ts`（`#28 07` 唯一写者，负向断言放 `start()` 保精确 **6** 用例对齐 CI `[5,1,0,0]` 与 `accept-linux-candidate.sh`）。 |
| **C09 · 六套终验/发布/归档整合为一次交付** | `#25 07`、`#27 06`、`#24 09`、`#21 10`、`#28 08`、`UX 12` | 六个 Change 各自规划了独立的全量验证、AppImage/Server 打包、CI 发布与归档收尾；按单 Change 重复执行会触发 6 倍重负载且难以对齐版本标签。 | **全部六个 Change 汇合于 Wave 7 单一冻结整合候选 SHA**：集中执行一次全量静态/单元/E2E/视觉/性能/实包/亲手走查与一次独立 GPT 复核，打**唯一补丁版本 `v0.0.4`**，三平台 CI 公开后再一次性为各 Change 落盘引用同一 SHA 的根 `evidence.md`、执行一次 `dev-archive` 知识合并（更新 `design-system.md`、`workbench.md`、`agent-launch.md`、`tasks-and-automations.md`、`mcp-gateway.md`、`environment.md`）并关闭 `#21、#24、#25、#27、#28`。 |
| **C10 · 团队分工、Gemini 顾问与独立 GPT 审查统一治理** | `huhu-development-gpt.md` × `UX D14`（Gemini 顾问 + 独立 GPT 审查） | 原四项批次 Goal 显式使用全 GPT 团队，而 `UX` Change 按用户要求必须引入 Gemini 方案/文案/交互顾问及独立 `gpt-6.2-sol high` 审查。 | **三角色清晰分层**：① **执行团队**默认按 `huhu-development-gpt.md`（Codex `gpt-6.2-sol xhigh` 实施、`gpt-6.2-astra max` 疑难顾问），若用户另授权混合模式则按 `huhu-development.md`；② **Gemini 顾问**仅负责 `UX 01`（节点 A）、Wave 5 高复杂度快审 `04/07/09/10`（节点 B）、终验走查确认（节点 C），不改生产代码（若执行环境缺 Gemini 通道须显式向用户报告，不得静默跳过）；③ **独立 GPT 审查**在 Wave 7 冻结候选上另起隔离只读 `codex -m gpt-6.2-sol -c model_reasoning_effort=high` 会话一次性审查全批 diff、规格、trace 与安全边界，并在报告注明同家族独立性局限（`huhu-development-gpt.md:38`）。 |

---

## 顺序与跨 Change 写入归属

本批次 52 张票跨六个 Change，依赖图完全无环（已逐票核对），最终全部汇聚至 **Wave 7 统一整合候选终验与发布**。图中标注了尚未完成票据之间的关键跨 Change 依赖（已完成的 14 张票合并以 `[已完成]` 标明）：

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
    TUX_04["04 壳层/workbench-app/<br/>minWidth 820/Web H5"]
    TUX_05["05 设置/插件/健康/网关"]
    TUX_06["06 Tasks UX & 动效"]
    TUX_07["07 Notes & Editor"]
    TUX_08["08 Inbox"]
    TUX_09["09 Automations UX & 动效"]
    TUX_10["10 Mail & Ledger<br/>(+删遗漏 2 Toaster)"]
    TUX_11["11 Safe/SSH/HomeCLI/<br/>Versioning(<820px)"]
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

  FINAL["Wave 7 统一冻结候选<br/>(#25 07/#27 06/#24 09/#21 10/#28 08/UX 12 汇合)<br/>全量串行验证 · 亲手走查 · 1k 性能 trace<br/>实包启验 · 独立 GPT 审查 · v0.0.4 CI 发布与归档"]

  %% 跨 Change 关键边（严格无环）
  T28_01 --> T24_06
  T24_06 -. 吸收后端 .-> T28_02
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

严格遵循 `AGENTS.md`（至多 4 个 worktree、7 个存活 CLI 会话、1 项重负载经 `temp/dev/verify.lock` 串行；启 worker/worktree/单测前 `MemAvailable ≥ 12 GiB`，重负载前 `≥ 20 GiB`，卷剩余 `≥ 40 GiB`）：

| 波次 | 执行内容与 Worktree 互斥分配 | 前置门禁 | 本波完成与回收检查点 |
| --- | --- | --- | --- |
| **Pre-Wave 0** | Lead 回收历史遗留 `.agents/dev/worktree/four-issue-linux` 与已报错 HC 终端 `t2d4`/`t2d5`/`t2d6`；复查内存/磁盘；保留无关修改 `.agents/skills/dev-session-history/SKILL.md` 不动 | 无 | `git worktree list` 仅剩主检出，`hc ls --all` 无失效 worker |
| **Wave 0（并行门禁）** | **`UX 01`** 剩余闭环：基于已有原型 `59901219851b` 开展 Gemini 顾问评审（节点 A），并一次性向用户汇报以锁定 **G01–G05** | 无（与 Wave 1–3 并行） | `UX/decisions.md`（D03/D07/D10）升级为「已定」，`UX/prototype-review.md` 写入用户确认记录 |
| **Wave 1（核心引擎底座，3 互斥 WT）** | **WT-1**：`#28 01`（删 `native/agent-pty` 与双套壳/遮蔽，注册 `homecliTerminal`）<br/>**WT-2**：`#24 05` 补尾（`automation-mail-chain.spec.ts` + 核对 `outbox-engine.test.ts` + `evidences/05`）<br/>**WT-3**：`#25 06/07` 补交接核验与分票报告 | Pre-Wave 0 | `#28 01` 优先合入集成分支，交出 `homecliTerminal` 稳定契约；回收 Wave 1 临时 WT |
| **Wave 2（后端收尾与交付链，3 互斥 WT）** | **WT-1**：`#24 06`（剩余 6 动作 + **直接吸收 `#28 02` 后端与单测** + 修补 `b2b1352b` 半迁 4 组消费者单测）→ 接续 **`#24 07`**（清旧规则核心、注销 `automation-rule`、升级 `lint-scheduling.mjs` + `check-lint-rules.mjs`，交付 `boot.ts` `SHA₂`）<br/>**WT-2**：`#28 04`（桌面/Server 打包、`after-pack.cjs` 负向门禁、3 份 CI 去 Go、`knip.json`、`ledger.md` 去 `R-86`/Go）→ 待 `#24 07` 合入后接续 **`#28 06`**（HomeCLI `oxlint` + `check-homecli-terminal-boundary.mjs`）<br/>**WT-3**：`#28 03`（删 `ProtectedLaunchDialog.tsx`、收拢 `LaunchMenu.tsx`）+ `#21 03` 清理（删 `gateway.tokens.*`/`web.invitations.*`、更新 `plugins/ssh/src/ui/Authorizations.tsx` 及旧测试） | Wave 1 合入 | `#24 07` 交付 `boot.ts` `SHA₂` 与 `check-lint-rules.mjs`；`#28 01–04/06` 合入；回收 Wave 2 WT |
| **Wave 3（`boot.ts` 终接 + 功能 UI 串行链，2 互斥 WT）** | **WT-1（`boot.ts` 唯一写者）**：完成 `#21 04/05/06/08` 在 `apps/engine/src/boot.ts` 的全部接线（`createEnginePublicHost`、`McpRegistries`、`0o700` 运行目录、`startLocalControl` 传 `{ host, keys }`、`moduleCredentialRoot`、`publicHost`、4 处 `#21 08` 插件回调、删 `WebShareService`）并补 `public-host-routing.spec.ts`/`headless-control.spec.ts`<br/>**WT-2（功能 UI 严格串行链）**：`#24 08`（含简化 `TerminalApproval.tsx` 与修 `MailSyncSettings.tsx`）→ `#27 05`（内联 `TaskDetail` + 离开保护）→ `#21 09`（`packages/workbench-app/src/workbench.tsx` 15 模块深链 + H5 主从 + 移动终端控制条 + Tasks 过期冻结 + `h5-navigation.spec.ts`） | Wave 2 合入 | `#21/#24/#25/#27/#28` 全部业务功能与 `boot.ts` 接线合拢，零中间断口；回收 Wave 3 WT |
| **Wave 4（UX & Apple 动效共享地基，1 串行 WT）** | **`UX 02`**（`packages/ui` 物理 `linear()` 令牌、精细减少动效保 Spinner、5 处重排清零、去全局 `display: none`）→ **`UX 03`**（唯一自适应 Toaster、可打断 `Dialog`/`AnchoredPopover`/`ContextMenu`、边滑/抽屉手势、删 4 个孤立组件） | **Wave 0（`UX 01` 用户确认）** + Wave 3 合入 | 共享 UI 动效/浮层 API 与令牌冻结，合入集成分支；回收 WT |
| **Wave 5（全仓 UX & 动效分模块落地，3 互斥 WT）** | **WT-A**：`UX 04`（含 `packages/workbench-app/**`、`minWidth: 820`、无重载切 Vault、宿主唯一 Toaster、320px/safe-area）→ `UX 05`（Settings/Plugins/Health/Gateway）<br/>**WT-B**：`UX 06`（Tasks，基于 `#27 05` 内联详情）→ `UX 08`（Inbox）→ `UX 09`（Automations，基于 `#24 08` 新 UI，跳过已删 `RuleEditor`/`RuleDetails`）<br/>**WT-C**：`UX 07`（Notes & Editor + OK reduced-motion）→ `UX 10`（Mail 基于 `#24 08` + Ledger + **补删 `MailModule.tsx:604` & `ledger/index.tsx:281` 重复 Toaster**）→ `UX 11`（Safe/SSH/HomeCLI 统一 `<Select>` + Versioning `< 820px`）<br/>*并由 Gemini 顾问在合入前对 `04/07/09/10` 执行节点 B 快审* | Wave 4 合入 | 全仓 10 大模块 + 壳层 UX/动效定向单测通过并合入；回收 Wave 5 WT |
| **Wave 6（统一文档与 E2E 规格一次写准，3 互斥 WT）** | **WT-1**：`#28 05` + 全批文档整合（`README.md`、`docs/mcp.md`、`docs/linux-server.md`、`skills/huhu-guide/*`、`docs/upstream/ledger.md` 补齐 `#21/#24/#25/#27` + 单次 `node scripts/gen-notices.mjs`）<br/>**WT-2**：`#28 07` E2E 重写（补 `{ homecli: true, safe: true, mcp: true }`、`automation-linux-approval-revoke.spec.ts` 适配 `#24` `PlanService`、`acceptance.spec.ts:1710` 补 `homecli: true`、`packaged.spec.ts` 保精确 6 用例、`accept-linux-candidate.sh` 去 `[LINUX_PROBE]`）<br/>**WT-3**：`#24 09`（外部测试包、1k×100k 规模测试、`automation-center.spec.ts` 保 `P36`）+ `#21 10`（`web-share.spec.ts → web-host.spec.ts` 保 `P40`）+ `#27 06`（`tasks-layout.spec.ts`）+ `UX` 术语/动效测试同步 | Wave 5 合入 | 所有文档与 E2E 规格一次性与最终界面、D07 词表对齐；**彻底回收全部临时 worker 与所有额外 worktree** |
| **Wave 7（Lead 单一整合候选终验、独立 GPT 审查与 `v0.0.4` 发布归档）** | 仅 Lead 在 1 个干净 detached 验收 worktree（`MemAvailable ≥ 20 GiB`）串行执行全量静态/单元/E2E/规模/性能 trace/视觉/实包启动/亲手走查 + Gemini 节点 C + 隔离只读 `codex gpt-6.2-sol high` 审查闭环 + 推 `origin/main` 打 `v0.0.4` + 核验三平台 CI 与 Release + 写根 `evidence.md` + 一次 `dev-archive` + 关 5 个 Issue + 最终资源回收 | Wave 6 全部合入且全部临时资源已回收 | 公开 `v0.0.4` Release、全部 6 Change 归档、`#21/#24/#25/#27/#28` 核实 `CLOSED`、`git worktree list` / `hc ls --all` 干净 |

---

### 跨 Change 共享契约与文件唯一写者

| 共享文件或契约 | 唯一写者交接顺序 | Lead 核对与解除条件 |
| --- | --- | --- |
| `packages/contracts/src/kinds/automation.ts` 与 `plugins/automations/src/engine/{service,terminal-environment,index,approved-linux-shell}.ts` | **`#28 01`**（删 `terminalReleasePending`、注册 `homecliTerminal`）→ **`#24 06`**（吸收 `#28 02` 后端，迁 `automations.terminal.run` 直连 `homecliTerminal.launch`、删 `approved-linux-shell.ts` 与 `envRefs`/L7/L8）→ **`#24 07`**（清旧 rule 核心与 `automation-rule` kind） | 核对无旧 `homecliProtectedTerminal` / `approved-linux-shell` / `terminalReleasePending` 残留，且 `automations.terminal.run` 经 `PlanService` 直传 HC。 |
| `apps/engine/src/boot.ts` 启动装配 | **`#25`（02–04，已合入）→ `#24`（04–07，交付 `SHA₂`）→ `#21`（04/05/06/08 终接）** | 固定 7 段顺序：Vault/偏好 → 插件注册 → `#25` 内置激活 → `#24` 内置动作与 `ensureBuiltin` → 私有回环（`runtimeDir` `0o700`、`startLocalControl` 传 `{ host, keys }`）→ `#25` 外部协调与 `#24` 获准外部动作 → `#21` 公开 Host、`McpRegistries`、`moduleCredentialRoot` 与 4 处 `#21 08` 插件回调（删 `WebShareService`）。 |
| `plugins/automations/src/ui/**` | **`#24 08`**（删 `RuleEditor`/`RuleDraftDialog`/`RuleDetails`，建统一 UI 与简化 `TerminalApproval.tsx`）→ **`UX 09`**（动效、唯一 Toaster/撤销、行 Popover、单滚动条、术语） | `#24 08` 交付 SHA 后再开 `UX 09`；核对 `TerminalApproval.tsx` 无 `executable`/`unavailableReason` 且绑定新计划。 |
| `plugins/tasks/src/ui/**` | **`#24 08`**（`TaskReminderPlans.tsx`）→ **`#27 05`**（内联 `TaskDetail` + 差量保存 + 离开保护）→ **`#21 09`**（深链 + 窄屏返回 + 会话过期冻结）→ **`UX 06`**（5s 撤销、`Combobox`、`AnchoredPopover`、零抖动与 `tasks.css` 动效、删 L809 Toaster） | 每次交接登记 SHA 与同一 `T2`/`planId`，确认 `#27 05` 草稿保护与 `#21 09` 过期冻结在 `UX 06` 后零回归。 |
| `plugins/mail/src/ui/**` 与 `plugins/ledger/src/ui/**` | Mail：**`#24 08`**（`MailSyncSettings.tsx`/`MailComposer.tsx`）→ **`UX 10`**；Ledger：**`UX 10`**（独占） | `UX 10` 同步移除 `MailModule.tsx:604` 与 `ledger/index.tsx:281` 两处重复 `<WorkbenchToaster>`。 |
| `plugins/homecli/src/ui/**` 与 `plugins/ssh/src/ui/**` | **`#28 03`**（删 `ProtectedLaunchDialog.tsx`，`LaunchMenu.tsx` 加启动环境选择）→ **`#21 09`**（H5 主从 + 移动终端控制条）→ **`UX 11`**（统一 `<Select>`、`defaultAgent`、滑块、SSH 保护与右抽屉） | 核对 `WorkspaceCloseDialog.tsx` 任务/子终端保护未受影响，`LaunchMenu` 环境选择器保留稳定定位器。 |
| `packages/workbench-app/src/workbench.tsx` 与 `apps/desktop/src/main/index.ts` | **`#21 02`（已合入）→ `#21 09`**（15 模块深链与历史同步）→ **`UX 04`**（宿主根唯一自适应 Toaster、无重载切 Vault、`minWidth: 820`、壳层减噪、320px/safe-area） | 核对 `minWidth: 820` 与全仓 `< 820px` 对齐，全仓仅剩 1 处自适应 `<WorkbenchToaster>`。 |
| `packages/workbench/src/{settings,plugins,health,gateway}` | **`#25 06` / `#21 03/04/08`（已入 `main`）→ `UX 05`** | `UX 05` 同步更新 `plugin-center.test.tsx:161` 等受 D07 文案影响的断言，并移除 `SettingsModule.tsx:124` 重复 Toaster。 |
| `scripts/check-lint-rules.mjs`、`oxlint.json`、`package.json` | **`#24 07`**（`lint-scheduling.mjs` 箭头/方法自调用反证）→ **`#28 06`**（`oxlint.json` HomeCLI 规则 + `lint-homecli-terminal.mjs` + `check-homecli-terminal-boundary.mjs`） | 串行追加互不覆盖，核对 `pnpm lint` 与 `node scripts/check-lint-rules.mjs` 双向反证均退出 0。 |
| `docs/upstream/ledger.md`、`THIRD_PARTY_NOTICES.md`、`README.md`、`docs/{mcp,linux-server}.md`、`skills/huhu-guide/*` | 许可台账：**`#28 04` → `#21 10` → 单次 `node scripts/gen-notices.mjs`**；产品文档：**`UX 01`（D07 锁定）+ Wave 5 之后由 `#28 05` 一次写准** | 核对文档与真实 UI 文案、MCP 能力清单及 `huhu --skill` 输出 100% 一致，且 `THIRD_PARTY_NOTICES.md` 无 Go/`creack/pty` 残留。 |
| 共享 E2E：`web-share.spec.ts`、`automation-center.spec.ts`、`shell.spec.ts`、`packaged.spec.ts` | `web-share.spec.ts`：`#25 07`（P40）→ `#21 10`（改名 `web-host.spec.ts`）→ `UX`；`automation-center.spec.ts`：`#25 07`（P36）→ `#24 09` → `UX`；`shell.spec.ts`：`#25 07` → `#28 07` → `UX`；`packaged.spec.ts`：`#28 07` 独占（保持精确 6 用例） | 核对 `P36`、`P40` 断言零丢失，`packaged.spec.ts` 精确 6 用例对齐 `preview-platforms.yml` `[5,1,0,0]` 与 `accept-linux-candidate.sh`。 |

---

## 上游固定提交核验汇总

| 上游仓库 | 固定提交 | 核验状态 | 引用归属 |
| --- | --- | --- | --- |
| DeepSeek Harness | `841f76d3c51966375ebed9b25512ebce4ac02079` | 已在本地 `temp/sources/deepseek-harness` 核验 | `#25` / `#21` |
| Magpie | `a8371c0b93818a180e5e8888ca0ea8aab349f4b3` | GitHub commit API 与 7 个 blob 已核验 | [#21 复用](../2026-12-05-issue-21-web-h5-unified-host/reuse.md) |
| Orca / T3 Code / Cronicle / Kestra | `272f5641` / `6a00740f` / `58594f35` / `61fba498` | GitHub commit API 与 10 个 blob 已核验 | [#24 复用](../2026-12-05-issue-24-automations-refactor/reuse.md) |
| Herdr App / Herdr Core | `a5b0c750` (`src/hc.rs`) / `f3add5ce` (`api/run.rs:185–201`) + 本地 `f1669660` / `779b8639` | 已 via GitHub API 与本地 `temp/sources/` 双重核验 | [#28 复用](../2026-12-06-issue-28-homecli-unified-hc-terminal/reuse.md) |
| Modern Web Guidance（12 篇指南） | `pnpx modern-web-guidance@latest`（2026-12-06 检索） | 12 篇官方指南已完整读取并落盘回退策略 | [UX 复用](../2026-12-06-whole-project-ux-and-apple-motion/reuse.md) |

---

## 资源与派发治理

全批次六个 Change 共享主机 `wta-ubuntu` 同一资源池，由唯一 Lead 统一审批、预留与回收（实时复测见 `free -h` / `df -h` / `df -i`；2026-12-06 19:35 采样：`MemAvailable` 24 GiB、磁盘可用 116 GiB [59%]、inode 16%）：

- **硬上限**：最多 **4 个 Git worktree**（主检出 + 3 个额外检出）、最多 **7 个同时存活的 Agent CLI 会话**（1 Lead + 最多 6 个 worker，含本机其他 Huhu 会话）、同机一次仅允许 **1 项验证或重负载任务**（经 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 串行；Vitest `maxWorkers ≤ 3`、Playwright 固定 `1` worker、全仓 `typecheck` 逐包串行）。
- **启动与熔断门槛**：启 worker / 建 worktree / 跑单文件定向单测前 `MemAvailable ≥ 12 GiB`（及有限祖先 cgroup 余量）；跑 E2E、开发服务器、构建、打包、批量安装或全仓检查前 `≥ 20 GiB`；相关卷可用 `≥ 40 GiB`、磁盘 `≤ 85%`、inode `≤ 90%`。运行中 `< 6 GiB`、出现 OOM 告警或磁盘跌破门槛时立即中止本任务重负载并保全日志。
- **测试职责**：实施者仅运行单个受影响 Vitest 文件（`pnpm exec vitest run <单文件>`），E2E 只写 spec 不跑，不得自行跑构建、打包、全仓 lint、`knip` 或全仓 typecheck；Lead 在 Wave 7 回收全部空闲 worker 与额外 worktree 后于单一干净 detached worktree 串行完成全量验证。

---

## 整体验收（Wave 7 单一候选 · 10 条跨 Change 组合旅程）

六个 Change 的业务验收在同一个冻结候选 SHA 汇合。Lead 串行执行以下 10 条组合旅程与自动化门禁，原始截图、日志、性能 trace 与实包输出全部存放于被忽略的 `temp/dev/2026-12-05-program-issues-21-24-25/`（及成员子目录），不提交入 Git：

1. **全新 Vault 零隐含开启 → 按需启用（`#25` + `UX`）**：冷启动空白桌面与 Web 工作台，核对首屏无已关闭插件闪现，仅 `tasks`/`notes`/`automations` 运行，其余 8 项在插件中心可发现、未拉起后台定时、CLI 与公开 `/mcp` 不暴露其工具；全部可选插件关闭后仍可恢复开启。
2. **插件停用/恢复 × 通用定时 × 跨入口一致（`#25` + `#24` + `#21`）**：启用 `mail`/`homecli`/`mcp` 并建立 Tasks 扫描覆盖、To Do 提醒、Mail 指定版本草稿定时发信；停用 `mail` 后 Automations 显示 `blocked / plugin-disabled` 且零投递，公开 `/mcp` 与 HTTP API 立即拒权；恢复启用后幂等恢复、零重复计划。
3. **同端口统一 Host × 稳定 Web 主体 × 定时对账（`#21` + `#24`）**：无图形栈 Linux amd64 启动 `huhu serve` 发行包、显式 `host init-credentials`（`0600`）并创建 Web Key 与 Tool Key；浏览器经 `#key=` 登录触发 Automations/Tasks 派遣后模拟断线/重启，同一 Web Key 经 `[vaultInstance, "web", webKeyId]` 对账不重复派发；同端口 `/mcp` 经 Tool Key 完成 `tools/list` 与授权扫描，停监听后该 registry 立即注销而不影响私有通道。
4. **真实 HTTP LAN × 非安全上下文 × 浏览器文件与隔离预览（`#21` + `UX`）**：另一客户端访问 `http://<LAN-IP>:<port>`（`isSecureContext=false`），完成登录、Notes 中文与附件、Ledger/SSH UUID v4、剪贴板降级、>32 MiB 流式下载、隔离 HTML 预览与 15 模块深链刷新，且 320px/390px 无横向溢出并避让安全区。
5. **任务子树、内联直接编辑、来源提醒与手机返回（`#27` + `#24` + `#21` + `UX`）**：T1–T6 样例选父分类 A 核对计数/跨类图/稳定配色；在 `TaskDetail` 内联编辑 T2 正文后从来源区快捷改期，核对计划修订递增、任务版本不变与草稿留存；评论并完成走 5s 撤销 + 平滑折叠离场；窄屏返回走离开选择，会话过期时卸载前冻结草稿、零新提交。
6. **HomeCLI 统一 HC 终端全链、明文重读与无人值守（`#28` + `#24` + `#25` + `UX`）**：显式启用 `homecli`/`safe`/`mcp`，验证本地与远端普通交互、在 `LaunchMenu` 既有「启动选项」选启动环境启动、原生回显与关回显、实际 HC `argv`/进程链不含任何套壳或 `protected-launch-helper.cjs`、终端输出与自动化运行记录完整明文且 **Engine 重启后仍可重读存活会话输出**；验证经 `#24` `PlanService` 迁移的无人值守终端自动化同请求幂等、变量轮换与审批撤销；验证外部 `hc` worker 发现、受控 Codex 派遣（`#17` `task-journey.spec.ts`）、MCP 工具开放/关闭双态与非桌面传入 `environment` 拒权；确认无残留 `hc-serve-*`/`hc-hold-*`。
7. **全仓 UX 亲手走查与 Apple 级动效性能实测（`UX` + `#24` 规模基线）**：
   - 在真实 Electron 桌面与独立 Web/H5（320/390/820/1280px，鼠标 + 纯键盘 + 触摸仿真）亲手走通壳层（无重载切 Vault、`QuickCapture` 保草稿、`CommandPalette` 1 字中文不频闪、唯一深浅色自适应 Toast、连点打断弹窗与抽屉）及全部 10 大模块；验证 `data-motion="reduced"` 与系统 `prefers-reduced-motion: reduce` 双路径下位移归零但加载 Spinner 持续运行不冻僵。
   - 性能实测：① `#24` 1,000 计划 × 100,000 发生 SQLite 查询/翻页/恢复基线；② `UX` 1,000 条任务/收件箱/流水夹具 Chromium DevTools Performance trace（60Hz 首次反馈 **P95 ≤ 100ms**、>33.4ms 慢帧 **< 5%**、动效长任务 **= 0**，并另报 120Hz 实测）+ 正常播放连续帧验证无闪烁/重排/溢出；③ `pnpm visual:compare`（4 主题 × 深浅色 × 3 密度 × 3 字号 × 4 视口 × 减少动效）+ 与最终确认原型并排核对 + Gemini 顾问节点 C 体验复核。
8. **实包构建、零 Helper 负向验收与无 Go 交付链（`#28` + `#21`）**：在 Linux 构建并实际启动桌面 AppImage（`scripts/accept-linux-candidate.sh` + `packaged.spec.ts` 精确 6 用例）与 Linux amd64 Server 发行包（`linux-server-package.spec.ts`、`huhu --skill`），验证包内零 `huhu-agent-pty` / `protected-launch-helper.cjs` / 旧环境变量、`pnpm lint`（含 `#24` + `#28` + CSS/OK 全部护栏）、`pnpm knip`、逐包 `typecheck`、`dev-formal-verify-huhu-domains/check.mjs` 与精简 `PATH` 模拟检查全绿。
9. **独立 GPT 两轴只读审查闭环（`UX 12-B` + 全批终审）**：在冻结候选 SHA 上派发与实施者完全隔离的只读 Codex 会话（`gpt-6.2-sol high`，不预设结论），交付 6 变更规格、精确 diff、上述真实运行证据与 1,000 条 trace；修复全部 P0/P1 实质缺陷后由 GPT 独立复核最终 HEAD SHA。
10. **三平台 CI 制品核验、唯一发布与六变更归档（`v0.0.4`）**：推送 `origin/main` 与 `v0.0.4` 标签，核验 GitHub CI 无 `setup-go` 步骤并产出完整 **Windows x64 / macOS arm64 / Linux x64 桌面安装包（零 `huhu-agent-pty(.exe)` / `protected-launch-helper.cjs`）及 Linux amd64 Server/Web 制品**，核对 SHA-256 后公开 Release；为六个 Change 与本批次落盘 `evidence.md`（单列未在 Linux 实测的 Android Chrome / iPhone Safari 与 Win/macOS 实机桌面项，绝不伪造通过）；一次 `dev-archive` 归档全部六个 Change 与本批次文档并更新 `.agents/dev/notes/**` 与 `environment.md`（删 Go 条目），推归档提交后关闭 `#21、#24、#25、#27、#28` 并复核全部本机资源清零。

---

## 可直接用于后续实施的 Goal 提示词

已同步落盘至 [temp/md.md](../../../../temp/md.md)，可直接复制发给 Goal 启动本六变更统一实施、验收、发布与收尾。
