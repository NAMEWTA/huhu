# task09.md A07 R1 按只读顾问甲方案最终修复（桌面库作用域绑定与首页连接级补写）

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gn`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gn`，`codex-impl-1`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task09.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task09.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report09.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（当前分支 `feat/a07-tasks-conflict-drafts`，父提交 `ee445098e13e5046cd779270769f3da09393e3ae`）
- 接续依据 — 承接独立终审 `t1gq/report06.md`（R2/R3/R4 已关闭，仅余 R1）与只读顾问方案 `t1gr/report01.md`（Lead 已全面采纳甲方案并明确追加授权 2 个 `workbench-app` 文件）。

## 目标与实施方案（严格按 `t1gr/report01.md` 甲方案落地）

请逐字阅读 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gr\report01.md` 的甲方案与第 ①–⑤ 节，按其精确不变量与最小改动清单实施：

1. **①② 活动桌面库作用域绑定与唯一退出参与者（`task-drafts.ts` + `index.tsx` + `TasksModule.tsx` + `workbench.tsx`）**：
   - 导出 `bindTaskQuickDraftVault(vaultId)`，在 `packages/workbench-app/src/workbench.tsx` 的 `WorkbenchApp` 现有 `useInsertionEffect` 中与 `bindVaultExitScope` 成对装卸（使用同一份最近非空作用域携带的桌面 `vaultId` 原始值；A → `null` 掉线保持 A；换库路径销毁旧绑定，新树等自己的首个 endpoint；Web 不绑定桌面身份；不在 render/工厂/该 effect 内发请求）。
   - `task-drafts.ts` 保持唯一模块级退出参与者（有任一条待写记录含排队中/写入中/失败/补写中即同步注册，全部确认后注销）：
     - `reason === "vault"`：仅在当前绑定的桌面库存在待写记录时拒绝（A 掉线时仍为 A → 拒绝；已在 B 且 B 无待写 → 放行允许切回 A）；
     - `reason === "window"` 或未给 `reason` 的销毁请求：任一库有待写即拒绝；
     - `reason === "navigation"`：交给当前活动 `TasksModule` 的本页离开守卫；
   - `TasksModule.tsx` 移除全局参与者里按面板 `engine` 决定切库的重复快速稿判断，仅保留详情离开检查与活动页导航离开检查。
2. **③ 无界面连接级补写组件 `<TaskQuickDraftConnection />`（`task-drafts.ts` + `index.tsx` + `TaskQuickAdd.tsx` + `workbench.tsx`）**：
   - 在 `packages/workbench-app/src/workbench.tsx` 的 `PluginFilter` 中按“桌面 endpoint + `shellState === "ready"` + `plugins.list` 中 `tasks` `runtimeState === "active"` + `vault.info` `readOnly === false`”条件挂载 `<TaskQuickDraftConnection />`（参考 `DocumentSessionConnection` 先例；不把 `enabled` 选择或 `awaiting-activation` 当运行就绪）；内部再检查 `useEngine()` 与 `useHasCapability("tasks.drafts.write")`（核实未知写入时亦核查 `tasks.drafts.read`）。
   - 拆出唯一连接级调度：`TaskQuickAdd.tsx` 仅保留只读失败订阅与错误提示，彻底删除第二套补写调度（零兼容直替）。
   - 合格连接就绪、连接代次更换、或 `tasks` 从停用/只读恢复可写时，**无需打开任务页、无需击键**，立即按当前 `vaultId` 扫描全部待写/失败资源每键补写一次（不等首个 3 秒）；仍失败才启 3 秒定时器，成功/失权/解绑即停。
3. **④ 修订、对象令牌、所有权与未知回执保护**：
   - 作用域绑定与连接绑定各持独立对象令牌，旧卸载不得撤销新绑定或复活旧连接；
   - 登记完整快照记录（含 `revision`、序列化值、`target`、`attempt`、`null` 清除及首次写入的 `idempotencyKey`），旧记录结算不可删除或覆盖新记录；
   - 区分明确失败与回执未知：结果未知时先在原库用 `tasks.drafts.read`（不走内存缓存、不在同一队列回调内自等待）核实完整值，一致即确认，重写时复用该记录首次 `idempotencyKey`；确认 `saved: false` 清空正常结清；绝不重放业务 `tasks.create` / 更新 / 提醒。
4. **⑤ 补齐顾问第 ⑤ 节全部 4 组最小回归测试**：
   - 在 `packages/workbench-app/test/workbench-plugin-filter.test.tsx` 中复用真实 `WorkbenchApp` / `EngineProvider` / `PluginFilter` / 真实 `checkExitParticipants`（按 `[vaultId, resource]` 分库存值）补齐：
     1. 同路径掉线卸载 `TasksModule` 后 `vault` 与 `window` 双拒绝 + 跨 3100ms 零旧连接写入 + 恢复后自动补写放行；
     2. 已处 B 时 B 不读写 A、B 的 `window` 为 false、`vault` 实测为 true → 切回 A2 停留在默认首页（`home-module` 可见、`tasks-module`/`task-quick-title` 全程不存在）→ 列表待定时零写双拒绝 → 放开后未到 3 秒立即补写最新值，完成后双放行且无业务建单；
     3. 停用/只读/撤权期间不补写、恢复后立即补写一次。
   - 改造并扩展 `plugins/tasks/test/tasks-module.test.tsx`（第 197–204、2610–2657、2846–2893 行附近，按 `[vaultId, resource]` 分库存值）覆盖独立装卸库绑定/连接/面板、r1/r2 竞态、旧连接迟到/新旧卸载反序、回执丢失核实、清空确认与无残留参与者。

## 读写范围与产物

- 可写范围 — `wt-slot-1` 内严格限于顾问甲方案列出的 7 个文件：
  1. `plugins/tasks/src/ui/task-drafts.ts`
  2. `plugins/tasks/src/ui/index.tsx`
  3. `plugins/tasks/src/ui/TasksModule.tsx`
  4. `plugins/tasks/src/ui/TaskQuickAdd.tsx`
  5. `plugins/tasks/test/tasks-module.test.tsx`
  6. `packages/workbench-app/src/workbench.tsx`（Lead 明确追加授权）
  7. `packages/workbench-app/test/workbench-plugin-filter.test.tsx`（Lead 明确追加授权）
- 禁止改动 — 严禁修改 `packages/workbench/**`、`apps/desktop/**`、其他插件、锁文件或 `.agents/skills-hub/dev/changes/**`；不新增兼容入口。
- 预期产物 — 在 `feat/a07-tasks-conflict-drafts` 追加干净提交（以 `ee445098e13e5046cd779270769f3da09393e3ae` 为父提交，`git status --short` 为空），原子发布 `t1gn/report09.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。

## 验收与验证

- 经互斥锁逐文件串行运行以下 5 个测试文件及全部 7 个改动文件的定向 Oxlint：
  1. `packages/workbench-app/test/workbench-plugin-filter.test.tsx`
  2. `plugins/tasks/test/tasks-module.test.tsx`
  3. `plugins/tasks/test/task-quick-add.test.tsx`
  4. `plugins/tasks/test/task-drafts-engine.test.ts`
  5. `packages/workbench-app/test/settings-pages.test.ts`（复验工作台插件贡献集成无回归）
