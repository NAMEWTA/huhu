# Task 01 · 闭合 Tasks/Automations 后端复审剩余缺口（report04）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t268`（`codex-nx-fix3`）
- 工作区：`/home/wta/projects/huhu`（分支 `main`，当前提交 `2e5576cb`）
- 派发单：`t268/task01.md`
- 回执：`t268/report01.md`（完成后原子写入）

## 任务目标

完整修复复审报告 `t261/report04.md` 中指出的全部剩余缺口（1 项 P1 + 3 项 P2 + 1 项基线只读断言漂移），补齐回归单测并在 `main` 上做一次干净提交。

> **重要工作区纪律**：主工作区当前有用户未提交的 `.agents/dev/context/team/huhu-development.md`、`.agents/dev/context/team/huhu-development-gpt.md` 以及未跟踪的 `.agents/system/herdr-core/...`。**严禁修改、暂存或提交这些文件！** 提交时仅精确 `git add` 本次修复的源码与测试文件。

## 逐项必须修复清单（详见 `t261/report04.md`）

1. **[P1 · 分类删除 `resume` 恢复前与每项删除副作用前复核分类子树范围]**
   - 位置参考：`plugins/tasks/src/engine/task-deletion.ts:75,135,192,249,356`、`plugins/tasks/src/engine/folders.ts:167,221`。
   - 问题：分类 A 下含子分类 B，删除 A 时 B 中任务因回收站拒收返回永久删除确认；期间另一窗口 `tasks.folders.move` 把 B 移出 A，原任务路径/版本/`folderId` 不变；沿原 operation 继续确认时 `resume` 跳过范围核对，直接把已移出的任务永久删除。
   - 修复要求：在恢复前及每次删除副作用前重新核对原分类删除范围（校验该任务当前所属分类仍在待删子树内且未被移出）；对已移出原目标子树的任务返回冲突并停止对其执行删除，提示用户重新预览与确认。
   - 回归单测：在 `plugins/tasks/test/service.test.ts` 补测「删除分类 A 触发 B 中任务永久删除确认 -> 中间 `tasks.folders.move` 将 B 移出 A -> `resume` 携带原确认继续 -> 移出任务保留且返回冲突，不会永久删除」。

2. **[P2 · 分类删除自身清边导致的版本变化与永久删除确认协同]**
   - 位置参考：`plugins/tasks/src/engine/task-deletion.ts:192,249,281,322,349`、`packages/vault/src/system-deletion.ts:78,95`。
   - 问题：A、B 同属待删除分类且 B 依赖 A；系统回收 A 成功、B 拒收并签发永久删除 token 后，本次操作的清边会改写 B 的前置边使 B 版本号变化，导致后续沿同一 operation 确认 B 时直接被 `attempt` 判为终态冲突无法完成。
   - 修复要求：对由**本删除操作自身清边**引起的 B 版本变更做显式记录/追踪，并按清边后的最新修订重新取得明确的永久删除确认（不要静默复用旧修订 token，也不要把自身清边误判为外部编辑冲突）；对真正外部并发编辑的版本变化仍保持原有冲突拦截保护。
   - 回归单测：在 `plugins/tasks/test/service.test.ts` 补测「同分类中 B 依赖 A -> A 回收成功、B 回收拒收 -> 本操作清掉 B 对 A 的边后，仍可通过同一 operation 重新确认并完成 B 的永久删除，同时若期间外部编辑了 B 仍触发冲突保护」。

3. **[P2 · 已有会话目标预检移出 Vault 图写队列，避免慢远端 I/O 阻塞同 Vault 写操作]**
   - 位置参考：`plugins/automations/src/engine/service.ts:323,351`、`plugins/automations/src/engine/task-scan-occurrences.ts:346,359`、`plugins/tasks/src/engine/dispatch.ts:723,783,846,878`。
   - 问题：预览、发生冻结、首次受理与重试在图锁内逐任务调用 `targetEligibility` 触发远端 I/O（单次探测最长可达 7 秒），阻塞同一 Vault 的状态写入、改边、受理和领取。
   - 修复要求：在图写锁**之外**按工作区去重汇集目标可用性证据（缓存/批量采集同一批候选的工作区目标状态），随后在短临界区内重核任务、规则、前置与证据身份一致性；若短临界区内发现任务配置/目标已变，则释放图锁重查或明确返回阻断；完整保留宿主提交前的实际绑定核验与 T2/T3 不变量。
   - 回归单测：在 `plugins/tasks/test/persistence-http.test.ts` 或 `plugins/automations/test/task-scan-occurrences.test.ts` 补测「慢目标预检期间并发普通任务状态写入/改边不被阻塞，且按工作区去重减少重复探测，同时配置并发变更时仍拒绝错误派发」。

4. **[P2 · 补齐 Automations 规则预览新增机器原因码的可读中文文案]**
   - 位置参考：`plugins/automations/src/engine/scan.ts:34`、`plugins/automations/src/engine/service.ts:360`、`plugins/automations/src/ui/i18n.ts:76`、`plugins/automations/src/ui/RuleDetails.tsx:105`、`plugins/automations/src/ui/RuleEditor.tsx:526`。
   - 注意：`plugins/automations/src/ui/RuleEditor.tsx` 当前正在 `wave-motion-adopt` 分支改造，**请只修改 `plugins/automations/src/ui/i18n.ts`**（确认 `RuleDetails.tsx` 与 `RuleEditor.tsx` 均直接查该字典渲染 `session-busy`、`session-unavailable`、`session-unsupported`；如无需改 `RuleEditor.tsx` 千万不要碰它，避免跨分支冲突！）。
   - 回归单测：在 `plugins/automations/test/` 合适测试中验证这三个跳过原因映射到非空中文可读文案（不裸露英文机器码）。

5. **[AW6 AU17 · 同步基线只读库 durable 写入断言漂移]**
   - 位置参考：`plugins/automations/test/task-scan-occurrences.test.ts:1756`、`packages/kernel/src/dispatcher.ts:243`、`packages/contracts/src/errors.ts:89`。
   - 核实并更新只读重启分支（L1756）的外层错误码断言与 `READ_ONLY_VAULT`（`errors.readOnlyVault()`）一致，保留上方源插件停用路径的 `INVALID_INPUT` 及下方 `expect(await read(planId)).toEqual(readonly)` 断言不变，使整个 `plugins/automations/test/task-scan-occurrences.test.ts` 100% 全绿。

## 验证与交付要求

- **定向单测（必须逐文件通过共享锁串行运行）**：
  `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`
  至少跑通：`plugins/tasks/test/service.test.ts`、`plugins/tasks/test/persistence-http.test.ts`、`plugins/automations/test/task-scan-occurrences.test.ts`、`plugins/automations/test/service.test.ts`、`plugins/automations/test/scan.test.ts` 以及任何新增/修改的测试文件。
- **单包 typecheck 与静态检查（共享锁下串行）**：对改动涉及的包逐一运行 `pnpm --dir <包> typecheck`，对改动文件运行 `pnpm exec oxfmt --check <改动文件>` 和 `pnpm exec oxlint -c oxlint.json <改动文件>`，确认 `git diff --cached --check` 通过。
- **不要运行**：全仓单测、Playwright E2E、全仓 `pnpm typecheck`、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `main` 精确提交本次修复文件，并原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t268/report01.md`。
