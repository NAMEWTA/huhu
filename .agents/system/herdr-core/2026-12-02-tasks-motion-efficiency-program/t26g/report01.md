# Task 01 · mo09 与右滑阈值修复

分支 `feat/wave-motion-adopt` 的三项修复已完成。基准提交 `6dabf9009ee2e7e4c76ac02bb72bc2cd3073a6ee`，修复提交 `a8a084a16d7ae02d906a8d34f3c1fbe4a5033732`。工作树干净。

## 修复与回归

| 项目 | 修复前复现 | 修复与通过证据 |
| --- | --- | --- |
| Safe 窄屏账号删除 | 删除成功且自动重读失败后，当前账号列表里查不到错误提示 | 重读失败时，单栏在当前面板显示提示和「重新读取」，分栏在条目目录显示一份。测试从账号列表就地重试，确认提示消失且已删账号未出现。分栏用例断言提示只出现一次。 |
| Ledger 更换来源 | 新文件无法解析时，原预览已取消，可操作的「返回核对」消失 | 先解析新来源。解析失败时在来源页显示原因，用户可返回原预览并按原核对和勾选提交。新预览成功后尝试释放旧预览，释放失败仍进入新核对页，旧预览由引擎过期回收。用户主动取消导入时，取消失败仍保留预览并提示重试。 |
| `SwipeActionRow` 阈值 | 释放时刚好拉出 90px，触发回调一次 | 只有超过阈值才触发。组件单测断言 90px 无触发、91px 触发一次，并覆盖释放后的点击吞没和触摸取消。纵向平移由样式断言核对，5 秒撤销由 Tasks 定向单测核对。 |

三条新增回归断言均在各自修复前观察到预期失败，修复后通过。

## 已运行的验证

以下命令均在共享 `temp/dev/verify.lock` 下串行执行。运行记录在 `temp/dev/t26g-motion-fixes/`。

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/safe/test/personal-workspace.test.tsx` | 13 通过 |
| `pnpm exec vitest run plugins/ledger/test/motion-adoption.test.tsx` | 11 通过 |
| `pnpm exec vitest run plugins/ledger/test/import-engine.test.ts` | 4 通过 |
| `pnpm exec vitest run packages/ui/test/swipe-action-row.test.tsx` | 17 通过 |
| `pnpm exec vitest run plugins/tasks/test/task-status-changes.test.tsx` | 6 通过 |
| `pnpm --dir packages/ui typecheck` | 通过 |
| `pnpm --dir plugins/safe typecheck` | 通过 |
| `pnpm --dir plugins/ledger typecheck` | 通过 |
| `pnpm exec oxfmt --check`（6 个改动文件） | 通过 |
| `pnpm exec oxlint -c oxlint.json`（6 个改动文件） | 通过 |
| `git diff --check` | 通过 |

## 未运行的验证

按派发范围未运行全仓单测、Playwright E2E、全仓 typecheck/lint、构建、`pnpm knip` 或打包。触屏实机纵向滚动和跨分支合并后的 Tasks 手势未运行实机验证。

## 前端规范

使用 `modern-web-guidance` 的 `accessibility` 指南。Safe 把重读失败提示挂在可操作的面板，依据是 “Don't add live-region updates to inert DOM”。

## Lead 验收

- 2026-12-02 17:40 Lead 核对：`a8a084a1` 已落在 `feat/wave-motion-adopt`，3 项回归修复均经先红后绿验证、5 份单测 51/51 通过、3 包 typecheck 与静态检查全绿。`mo09` 审查项已清零；回收 `t26g`，待 `t26h` 在 `main` 提交完毕后即合并 `feat/wave-motion-adopt` 入 `main` 并回收 `wave-motion-adopt` 工作树。
