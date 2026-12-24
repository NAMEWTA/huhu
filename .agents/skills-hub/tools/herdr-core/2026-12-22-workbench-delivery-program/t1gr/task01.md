# task01.md A07 R1（桌面未落盘快速草稿跨卸载守卫与首页自动补写）只读顾问分析

Lead 发布，发布后保留原文件。只读顾问按本文件严格执行，**严禁改写任何代码或测试**。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gr`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gr`，`codex-advisor-1`（`gpt-6.3-astra` `xhigh` Standard，只读顾问）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gr\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gr\report01.md`
- 工作目录 — `D:\Document\code\huhu`（只读分析，可查看 `wt-slot-1` / `feat/a07-tasks-conflict-drafts` 提交与源码，严禁修改任何工作树）

## 升级背景与两次尝试记录

按全 GPT 团队协作规范，A07（分支 `feat/a07-tasks-conflict-drafts`）中同一类 Bug（桌面未落盘快速草稿的跨库退出保护与重连补写）经两次修复后仍残留边界问题，暂停第 3 次修改并移交只读顾问给出根因分析与最小架构方案：

1. **原始问题（B1，见 `t1gq/report04.md`）**：提交 `7704b669c` 仅由 `TaskEditor` 参与退出守卫，桌面快速输入写稿失败时用户退出/重挂载即丢稿。
2. **第 1 次修复尝试（提交 `21c49f05f`，见 `t1gn/report07.md` 与复审 `t1gq/report05.md`）**：
   - 假设与改动：在 `task-drafts.ts` 引入模块级 `pending` 缓存与全局 `registerExitParticipant`，对所有非 `navigation` 请求以 `pending.size > 0` 一律拦截；补写钩子挂在 `TasksModule` → `TaskQuickAdd`。
   - 失败点（R1）：当库 A 有未落盘快速稿，用户已重挂载到库 B 后，全局守卫因 `pending.size > 0` 拒绝了 B 的 `vault` 切库请求，导致无法从 B 切回 A 完成补写。
3. **第 2 次修复尝试（提交 `ee445098e`，见 `t1gn/report08.md` 与终审 `t1gq/report06.md`）**：
   - 假设与改动：把 `task-drafts.ts` 全局守卫缩小到仅拦截 `window`（关窗/退出），把 `vault` 切库与 `navigation` 守卫移到 `TasksModule.tsx` 的活动库 effect 中。
   - 失败点（R1 仍未关闭）：
     - **缺口 1**：当库 A 快速栏写稿失败后，若桌面引擎进入非 `ready` 状态，`apps/desktop/src/renderer/main.tsx:40-46` 清空 `endpoint`，`AppShell.tsx:384-386,716-723` 卸载任务面板，`TasksModule` 清理函数注销了当前库守卫；此时 A 仍是当前库，但 `task-drafts.ts` 全局守卫放行所有 `vault` 请求，导致 `VaultSwitchDialog` 可直接切离尚未落盘的 A！
     - **缺口 2**：当用户从 B 切回已连接的 A 时，`main.tsx:141-144,168-173` 按库路径重建桌面子树，`packages/workbench-app/src/workbench.tsx:202-205` 默认仅打开首页（不挂载 `TasksModule` / `TaskQuickAdd`），导致即使 A 引擎已恢复可写，停留在首页时**永远不会自动补写**，且关窗仍被全局守卫阻断！

## 请顾问只读分析并交付

请检查 `wt-slot-1`（`ee445098e13e5046cd779270769f3da09393e3ae`）及相关宿主代码（`apps/desktop/src/renderer/main.tsx`、`packages/workbench-app/src/workbench.tsx`、`packages/workbench/src/state/exit-participants.ts`、`packages/workbench/src/shell/AppShell.tsx`、`plugins/tasks/src/ui/{index.tsx,TasksModule.tsx,TaskQuickAdd.tsx,task-drafts.ts}`），给出可执行的根因与最小方案：

1. **根因确认**：为什么把状态守卫和补写钩子绑在 `TasksModule` 挂载期必然同时触发“引擎掉线卸载失守”和“返回首页不补写”？
2. **推荐最小方案（比较 2 个可选落点并推荐最优解）**：
   - 如何让“当前活动 Vault 标识（含引擎非 ready 期间仍留在库 A）”与“当前连接恢复后的自动补写（即使停留在首页、未打开 Tasks 面板）”脱离 `TasksModule` 挂载期，在工作台/插件贡献层（如 `createTasksContributions`、`bindVaultExitScope`、`Workbench` 已有的插件级挂点或最小扩展）稳定生效？
   - 明确需要修改的最小文件集合（指出哪些在 `plugins/tasks/**` 内，哪些若确需改动 `packages/workbench-app/**` 或 `packages/workbench/**` 须由 Lead 明确追加授权），遵守零兼容与最小侵入原则（不破坏 A05/A06/A08 及后续 A11/A17 边界）。
3. **必须同时满足的 5 条不变量与回归验证清单**：
   - ① A 有未落盘稿、引擎掉线导致 `TasksModule` 卸载时，A 仍是当前库，`vault` 切库与 `window` 关窗均被拦截；
   - ② 已在库 B 时，B 绝不读写 A 的草稿，且 B 的 `vault` 切库请求放行（允许切回 A），`window` 关窗仍被拦截保护；
   - ③ 从 B 切回已连接的 A 后停留在默认首页（**不打开任务页**），最新修订立即自动补写落盘；补写完成前 `vault`/`window` 均拦截，补写完成后自动放行；
   - ④ 停用 `tasks` 插件、旧修订迟到回执、跨库同资源键、多实例卸载竞态均无污染；
   - ⑤ 给出精确的最小单元测试设计，防止再次绕过真实 `checkExitParticipants` 或跳过默认首页。

## 交付要求

- 只读分析，**严禁改写任何源码或测试、严禁提交、严禁派发子 Agent**。
- 原子发布 `t1gr/report01.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
