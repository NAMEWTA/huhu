# Task 01 · 闭合 feat/wave-motion 最后 4 项 P2（R1–R4）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26m`（`codex-motion-r1r4`）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`，当前提交 `0e9bbd87`，已含 `useCrossfadeActive`）
- 派发单：`t26m/task01.md`
- 回执：`t26m/report01.md`（完成后原子写入）

## 任务目标

闭合独立复审 `t26k/report01.md` 中最后剩余的 **4 项 P2（R1–R4）**，补齐回归单测并提交，使 `feat/wave-motion` 达到 0 P0 / 0 P1 / 0 P2 的合入就绪状态。

## 逐项必须修复清单（详见 `t26k/report01.md`）

1. **[R1 · P2 · 后台保活的 SSH / HomeCLI 标签不得保留打开状态的原生模态弹窗阻塞新模块]**
   - 位置参考：`plugins/ssh/src/ui/SshModule.tsx:773,901,953`、`plugins/homecli/src/ui/HomecliModule.tsx`（及对应 `Dialog`/`FormDialog`/`SlideDrawer` 调用点）、`packages/ui/src/components/CrossfadeSwitch.tsx`（已有 `useCrossfadeActive()`）。
   - 问题：SSH 或 HomeCLI 因 PTY 保活处于后台挂载时，若原本打开着传输中心、新建主机或 HomeCLI 表单等原生 `<dialog>` 模态弹窗，且用户经系统通知等入口直接 `openModule` 切到另一模块，原生 top-layer 模态会越过祖先 `inert` 与 `display: none` 继续阻塞整个文档。
   - 要求：用 `useCrossfadeActive()`（或模块 `active` 门控）控制 SSH 与 HomeCLI 内所有可阻塞外壳的原生 `Dialog`/`FormDialog`/`SlideDrawer` 的 `open` 状态：离开当前模块时立即退出原生模态（正常动效与减少动效均不阻塞新模块），同时保持 PTY DOM 与非敏感表单草稿完好，切回该模块时恢复可正常操作。补齐回归单测。

2. **[R2 · P2 · HomeCLI 历史分类确定吸附期间保留离场页数据与已匹配的预览内容]**
   - 位置参考：`plugins/homecli/src/ui/TargetHistory.tsx:29,44,81,178`、`plugins/homecli/src/ui/history/HistoryPanel.tsx:58,82,213`。
   - 问题：拖动切换提供方并松手确认后，`TargetHistory` 清空唯一目录、`HistoryPanel` 按第 1 页读取离场类别缓存，导致仍在吸附移动的源面板和已预览的目标面板在查询返回前瞬间变回占位提示。
   - 要求：离场面板在吸附/查询期间保留其原页数据，对已读取且范围吻合的目标面板延续已有预览结果，并继续只在确认分类后才发起真实查询。在 `plugins/homecli/test/workbench-motion.test.tsx` 补齐「松手后挂起查询期间离场面板分页内容与目标预览均保持可见，不被占位覆盖」的回归单测。

3. **[R3 · P2 · SSH 窄屏返回焦点按当前最新分组校验候选]**
   - 位置参考：`plugins/ssh/src/ui/HostDirectory.tsx:75,84,339`、`plugins/ssh/src/ui/SshModule.tsx:553,569`。
   - 问题：「全部分组」下从分组甲的 A 打开详情，另一窗口把原邻项 B 移到分组乙后删除 A，当前 `resolveReturnFocus` 仍把焦点交给已移到分组乙的 B 而不是分组甲剩下的 C。
   - 要求：回焦时根据最新主机列表过滤原候选，仅保留仍属于原分组的候选主机（优先同组就近项，同组为空再回退对应搜索/新建入口）。在 `plugins/ssh/test/host-sidebar.test.tsx` 补齐「邻项 B 被移到其他分组后删除 A -> 焦点落到同组剩余的 C」的回归单测。

4. **[R4 · P2 · Versioning `ConflictView` 迟到成功回执按发起会话 ID 门控本地重置]**
   - 位置参考：`plugins/versioning/src/ui/conflicts/ConflictView.tsx:44,93,110,139,228,290`。
   - 问题：会话 A 解决或取消成功后，在 `useCall` 等待查询刷新期间列表已切到会话 B 且用户开始为 B 选择路径/区块；A 的成功回调随后无条件清空路径选择和所有决策，覆盖 B 的选择。
   - 要求：A 的解决/取消成功分支仅在当前活跃冲突会话仍是 A 时才执行本地路径与决策状态重置，绝不清空已切换后的新会话 B 的状态。在 `plugins/versioning/test/workbench-motion.test.tsx` 补齐「A 解决/取消成功后查询延迟返回期间切换到 B 并做选择 -> A 回执到达不清空 B 的选择」的回归单测。

## 验证与交付要求

- **定向单测（共享锁串行逐文件）**：
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ssh/test/host-sidebar.test.tsx`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ssh/test/workbench-motion.test.tsx`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/versioning/test/workbench-motion.test.tsx`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx`
- **单包 typecheck 与静态检查（共享锁串行）**：对 `plugins/ssh`、`plugins/homecli`、`plugins/versioning`（及如改动 `packages/workbench`）逐包执行 typecheck，改动文件执行 `oxfmt --check`、`oxlint -c oxlint.json`、`git diff --check`。
- **不要运行**：全仓单测、Playwright E2E、全仓 typecheck/lint、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `feat/wave-motion` 提交，完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26m/report01.md`。
