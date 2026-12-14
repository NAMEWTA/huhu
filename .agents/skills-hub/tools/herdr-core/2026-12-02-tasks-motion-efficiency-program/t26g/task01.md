# Task 01 · 闭合 mo09 剩余 2 项 P2 + SwipeActionRow 严格 > 90px 阈值

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26g`（`codex-mo09-p2`）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-adopt`（分支 `feat/wave-motion-adopt`，当前提交 `6dabf900`）
- 派发单：`t26g/task01.md`
- 回执：`t26g/report01.md`（完成后原子写入）

## 任务目标

完成以下 3 项小而精确的收尾修复，使 `feat/wave-motion-adopt` 达到 0 P0 / 0 P1 / 0 P2 的可合入状态：

1. **[P2 · Safe 窄屏账号删除后重读失败的可见反馈与就地重试（见 `t26b/report01.md` 二·1）]**
   - 位置参考：`plugins/safe/src/ui/PersonalWorkspace.tsx:136,279,294,366,437,456`。
   - 问题：窄屏下删除账号后停留在账号列表，自动重读失败时 `loadError` 只渲染在外层条目目录（已被 `MasterDetailPane` 设为 `inert` + `aria-hidden`），用户在当前账号列表看不见失败提示与「重新读取」入口。
   - 修复：让当前可见且可操作的账号列表区域同样渲染 `loadError` 与就地「重新读取」入口（宽屏与窄屏不重复显示两份冗余横幅，或按可见区域精准呈现），并在 `plugins/safe/test/personal-workspace.test.tsx` 补窄屏账号删除重读失败并就地重试成功的回归单测。

2. **[P2 · Ledger 更换来源时先解析校验新来源，成功后再释放原预览（见 `t26b/report01.md` 二·2）]**
   - 位置参考：`plugins/ledger/src/ui/ImportWizard.tsx:67,83,371`、`plugins/ledger/src/engine/imports.ts:226,232,285`。
   - 问题：已核对若干行后返回文件步骤、选了一个可读但无法解析的新文件点「更换来源并预览」，代码先取消旧预览并清空本地预览/勾选，再请求解析新文件；解析失败后原账单和已核对结果丢失，「返回核对」入口消失。
   - 修复：更换来源时先请求解析新来源生成新预览；新预览成功后再释放旧服务端预览并切换本地状态（若旧预览释放失败不阻断新预览，或按既有安全语义处理）；若新文件解析/请求失败，完整保留原账单、原预览、已核对结果与「返回核对」入口，并在当前页展示错误原因。在 `plugins/ledger/test/motion-adoption.test.tsx` 补齐「已核对行 -> 换坏文件预览失败 -> 原预览与返回核对保留」的回归单测。

3. **[P2 · `SwipeActionRow` 右滑完成严格采用 `> threshold`（见 `t261/report02.md` 第 8 项，批次 Q4）]**
   - 位置参考：`packages/ui/src/components/SwipeActionRow.tsx`（`swipeRight` 阈值判定，当前 `pulled < threshold` 导致刚好 90px 也会触发，与规格「右滑超过 90px 完成」不符）。
   - 修复：将触发判定改为严格超过阈值（`pulled <= threshold` 时不触发，严格 `pulled > threshold` 才触发），同时确认点击吞没、取消、纵向滚动与 5 秒撤销不受影响。在 `packages/ui/test/swipe-action-row.test.tsx` 补齐刚好 `90px`（不触发）与 `91px`（触发）边界断言。

## 验证与交付要求

- **定向单测（共享锁串行逐文件）**：
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/safe/test/personal-workspace.test.tsx`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ledger/test/motion-adoption.test.tsx`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ledger/test/import-engine.test.ts`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/swipe-action-row.test.tsx`
- **单包 typecheck 与静态检查（共享锁串行）**：对改动涉及的包（`packages/ui`、`plugins/safe`、`plugins/ledger`）逐一跑 `pnpm --dir <包> typecheck`，对改动文件跑 `oxfmt --check`、`oxlint -c oxlint.json`，确认 `git diff --check` 通过。
- **不要运行**：全仓单测、Playwright E2E、全仓 typecheck/lint、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `feat/wave-motion-adopt` 提交一次干净修复提交，完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26g/report01.md`。
