# task02.md A08 M2（常驻连接接入点与临时流握手失败恢复）只读顾问分析

Lead 发布，发布后保留原文件。只读顾问按本文件严格执行，**严禁改写任何代码或测试**。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gr`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gr`，`codex-advisor-1`（`gpt-6.3-astra` `xhigh` Standard，只读顾问）
- 当前任务 — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gr\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gr\report02.md`
- 工作目录 — `D:\Document\code\huhu`（只读分析，可查看 `wt-slot-2` / `feat/a08-ledger-undo-derived-index` 与 `wt-integration` / `feat/workbench-delivery-integration` 源码，严禁修改任何工作树）

## 升级背景与两次尝试记录

按全 GPT 团队失败升级规则，A08（分支 `feat/a08-ledger-undo-derived-index`，当前提交 `522de494575c4acb774849e209ed417c36e9b498`）的 M2（未知回执原键恢复与退出保护）经两次修复后仍留 2 项 Major（M1、M3、m1、Minor、批量防绕过及主体键均已通过），暂停第 3 次修改并交只读顾问给出根因与最小方案：

1. **第 1 次修复（`f97844203`，见 `t1gp/report10.md` 与复审 `t1gm/report10.md`）**：
   - 假设与改动：新增 `deletion-connection.ts` 与临时 `EventStream`，在 `confirmBatch` 前保存 `unresolved`，但仅按 `vaultId` 索引且断连撤下退出拦截，批量入口仍依赖 `pendingDelete`。
   - 失败点：断连后未确认删除可被批量入口换键绕过、切库关窗放行、Web 同库换 Key 跨主体接管。
2. **第 2 次修复（`522de4945`，见 `t1gp/report11.md` 与终审 `t1gm/report11.md`）**：
   - 假设与改动：改用稳定主体键（`desktop:<vaultId>` / `browser:[vaultId, draftScopeId]`），将未决退出拦截独立于提示，并在 `Records.tsx` 与 `index.tsx`（模块侧栏计数 badge hook）接入新客户端。
   - 仍留 2 项 Major（详见 `t1gm/report11.md`）：
     - **Major 1（窄屏/专注模式无常驻接入点）**：当用户在其他模块（首页/知识库）且窄屏（≤820px）或专注模式下导航抽屉关闭时，`SlideDrawer` 未设置 `keepMounted`，导致 `ModuleRail` 的 badge hook 与 `Records` 均未挂载；桌面同库重启引擎或 Web 同页换 Key A → B → A 时，新 `EngineClient` 与当前活跃主体无法自动绑定，`releaseBlock` 停留在旧主体状态，授权恢复后仍无复核入口或错挡 B。
     - **Major 2（临时流握手失败后无法恢复）**：临时 `EventStream` 仅在收到 `hello` 后断开才刷新一次；若重建的第二条流在 `hello` 前关闭且主连接/HTTP 健康、无其他缓存更新或 `online` 事件，则停在 `disconnected`、复核按钮禁用且切库关窗永久被拒。

## 请顾问只读分析并交付

请检查 `wt-slot-2`（`522de4945`）与 `wt-integration`（`045345f79`，注意 A07 已在整合线的 `packages/workbench-app/src/workbench.tsx` 落地了 `bindTaskQuickDraftVault` 与 `<TaskQuickDraftConnection />` 先例！），给出最小、干净、与 A07/A09 零冲突的架构方案：

1. **Major 1 最小落点设计**：
   - 如何在 `EngineProvider` / `WorkbenchApp`（如导出无界面 `<LedgerDeletionConnection />` 及作用域绑定，沿用 `DocumentSessionConnection` 与 A07 `TaskQuickDraftConnection` 的同一常驻模式）实现**不依赖侧栏抽屉或账本页面挂载**的当前客户端 + 稳定主体实时绑定？
   - 核实该设计下：窄屏抽屉关闭 + 停在首页/知识库 + 桌面同库重启引擎、以及 Web 同页换 Key A → B → A 的 `vault`/`window` 退出检查与原键复核入口是否 100% 闭环？
   - 明确与整合线当前 `packages/workbench-app/src/workbench.tsx`（含 A07 改动，且注意 A09 正在同期注册 `grantPanels`）的最小无冲突接线位置，指出需由 Lead 追加授权的最小文件清单。
2. **Major 2 最小恢复机制设计**：
   - 如何在**不产生立即死循环刷新、绝不换键重写**的前提下，解决临时 `EventStream` 二次握手失败（在 `hello` 前关闭）但主连接/HTTP 健康时卡死在 `disconnected` 的问题？（例如：有界退避重试或按主连接/HTTP 主动核权 + 允许用户在 `disconnected` 态点击“重新核对删除结果”直接经当前健康客户端执行一次权限复核 + 原 `intentKey` `readOperation`，断开或换主体立即取消旧尝试！）
   - 核实是否甚至根本不需要依赖临时 `EventStream` 握手成功才能做 `readOperation` 复核（即区分“5 秒倒计时阶段需要实时断连/撤权感知”与“已进入未确认原键复核阶段可直接通过主连接查询 + 授权校验核实回执”）？请对比给出最简洁可靠的设计！
3. **给出必须满足的回归测试清单**（覆盖窄屏抽屉关闭 + 首页/知识库 + 桌面换客户端 + Web A→B→A，以及二次握手失败后无人工写缓存、不切页即完成原键复核且 `confirmBatch` 仅 1 次）。

## 交付要求

- 只读分析，**严禁改写任何源码或测试、严禁提交、严禁派发子 Agent**。
- 原子发布 `t1gr/report02.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
