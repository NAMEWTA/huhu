# Task 01 · 修复 mo08 审查缺陷（3 项）+ mo10 外壳收尾（2 项）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26c`（`codex-mo08-shell-fix`）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`，当前提交 `825cd5eb`）
- 派发单：`t26c/task01.md`
- 回执：`t26c/report01.md`（完成后原子写入）

## 任务目标

完整修复两类阻塞合入的清单，在 `feat/wave-motion` 上提交一个清晰干净的修复提交：

### 一、`mo08` 独立审查全部 3 项缺陷（见 `t261/report03.md` 第 1–3 项）

1. **[P1 · 档案行/详情删除确认必须绑定档案身份与目录版本，防止路径被调包误删另一份档案]**
   - 位置参考：`plugins/notes/src/ui/archives/ArchivesViews.tsx:235,261`、`plugins/notes/src/engine/archives/capabilities.ts:111,185`、`plugins/notes/src/engine/archives/service.ts:268,482`、`packages/vault/src/system-deletion.ts:67`。
   - 要求：档案列表行入口与档案详情入口的删除，都必须把首次确认绑定到打开确认时已展示的档案对象身份（如稳定 ID/路径对应身份）与版本/修订；Engine 执行删除前及系统回收前校验当前路径对应对象身份与版本未发生变化，若原档案已被移走/改名且另一档案占用了该路径，立即拒绝并要求用户重新确认，绝不把新对象送入回收站。补齐 Engine 与 UI 回归单测。

2. **[P2 · 档案删除事件刷新先于回执到达时不得跳过行高收缩与邻行焦点]**
   - 位置参考：`plugins/notes/src/engine/archives/service.ts:125,268`、`packages/workbench/src/engine-client/query.ts:185`、`plugins/notes/src/ui/archives/ArchivesViews.tsx:145,225,261`。
   - 要求：主动发起档案删除时在列表层保留被删行的不可交互快照与原位置，即使 `entity.changed` 导致的列表刷新先于删除调用回执到达，收到成功回执后仍完整播放 `SwipeActionRow` 高度收缩，收缩完成后释放快照并将焦点准确移交到相邻行（或兜底入口）；取消、拒收或失败时立即清理待删快照保留原行。补齐「列表先刷新、回执后到达」的回归单测。

3. **[P2 · 知识检索文档类子视图切换（Raw/Wiki/记忆等）使用真实查询视图键触发 200ms 交叉渐变]**
   - 位置参考：`plugins/notes/src/ui/KnowledgeSearch.tsx:80,115,243,276,308`。
   - 要求：不要让所有文档类检索视图共用固定的 `documents` 动画键；使用已执行查询的真实视图作为共享 `CrossfadeSwitch` 的 key，使 Raw / Wiki / 记忆等文档类视图切换同样获得 200ms 交叉渐变，同时保留既有的过期结果屏蔽逻辑。补齐回归单测。

### 二、`mo10` 外壳收尾 2 项（见 `t264/report01.md`「阻碍与接续」1、2）

4. **[`packages/workbench/src/shell/AppShell.tsx` · 保持已打开的 SSH / HomeCLI 模块终端 DOM 跨设置/同级标签切页存活]**
   - 位置参考：`packages/workbench/src/shell/AppShell.tsx:208-246`。
   - 要求：对照 `tasks/10-ssh-homecli-system.md`（终端输入、选区、尺寸与会话归属在任何转场中不变）：
     - 当 `ssh` 或 `homecli` 处于已打开标签集合（`s.openTabs` 或等价的已打开模块列表）且 `engineState === "ready"` 时，像 `notes` 一样在 `AppShell` 的 `panes` 中保持其挂载（非活动时由 `CrossfadeSwitch` 设为隐藏+`inert`），从而用户切到「设置」或其他模块再切回 SSH/HomeCLI 时，实时 PTY DOM、输入、选区与终端实例完全不卸载重建；
     - **关键资源边界**：一旦用户关闭 SSH/HomeCLI 标签或切换 Vault，必须立即卸载释放，绝不常驻未打开的终端模块，也绝不对 `safe` 等其他模块保活（`safe` 仍只在活动或离场时挂载，且不得破坏 `AppShell` 的 `CrossfadeSwitch` 机制！注意：**不要修改 `packages/ui/*`**，避免与并行分支 `wave-motion-adopt` 冲突）。
   - 补齐 `packages/workbench/test/app-shell-motion.test.tsx` 或 `system-motion.test.tsx` 回归单测：验证 SSH/HomeCLI 打开状态下切到 Settings 再切回保持同一 DOM 实例，关闭标签后彻底卸载。

5. **[`packages/workbench/src/shell/shell.css` · 删除已退役的旧通知弹层 CSS]**
   - 位置参考：`packages/workbench/src/shell/shell.css` 中的 `.shell-notification-popover` 及旧弹层头尾规则。
   - 要求：核对仓库中已无任何引用后彻底删除旧通知 Popover 样式（遵循 AGENTS.md 未发布阶段无残留规则），确认 `stylelint` 与 5 项 CSS 门控全绿。

## 必读依据与纪律

- 先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 完成 `search` / `retrieve`（如有前端改动）并记录于报告。
- **不要修改 `packages/ui/*`**（留给 `wave-motion-adopt` 合并）。
- **定向单测（共享锁串行逐文件运行）**：
  `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`
  跑通涉及的 Notes（archives、knowledge-search、motion-adoption）与 Workbench（app-shell-motion、system-motion）单测文件。
- **单包 typecheck 与静态检查（共享锁串行）**：对 `plugins/notes` 与 `packages/workbench` 逐一执行 typecheck，对改动文件执行 `oxfmt --check`、`oxlint -c oxlint.json`、`stylelint`（若改 CSS）、`scripts/check-ui-colors.mjs` / `check-css-layers.mjs` / `check-css-classes.mjs` / `check-css-ownership.mjs` / `check-css-duplicates.mjs` 与 `git diff --check`。
- **不要运行**：全仓单测、Playwright E2E、全仓 `pnpm typecheck`、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `feat/wave-motion` 提交，完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26c/report01.md`。
