# Task 01 · 修复 mo09（Mail、Automations、Ledger、Safe）全部审查缺陷

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t267`（`codex-mo09-fix`）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-adopt`（分支 `feat/wave-motion-adopt`，当前提交 `56a8373f`）
- 派发单：`t267/task01.md`
- 回执：`t267/report01.md`（完成后原子写入）

## 任务目标

完整修复独立审查 `t261/report03.md` 中关于 `mo09`（`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/09-mail-automations-ledger-safe.md`）的全部 **7 项缺陷（1 P1 + 6 P2）** 及 **1 项样式清理**，补齐针对性回归单测并更新对应 Playwright E2E spec（E2E 只写不跑），在 `feat/wave-motion-adopt` 上提交一个清晰、干净的修复提交。

## 必读依据

1. `.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report03.md`（第 4–10 项及「项目规范轴」中 Safe 样式说明）
2. `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md` 与 `tasks/09-mail-automations-ledger-safe.md`
3. `.agents/skills/zh-modern-web-guidance/SKILL.md`（涉及 HTML/CSS/客户端 TS，先按规范完成 search/retrieve，再确定实现）
4. `AGENTS.md`（未发布阶段不做兼容，清理冗余代码与样式；单测逐文件通过共享锁串行运行；不跑 E2E/构建/全仓检查）

## 逐项必须修复清单

1. **[P1 · 4 · Safe 离开页面时锁定 — 外壳 200ms 离场层仍渲染明文且快速返回可跳过锁库]**
   - 位置参考：`packages/workbench/src/shell/AppShell.tsx:208,467`、`packages/ui/src/components/CrossfadeSwitch.tsx:61,126`、`plugins/safe/src/ui/SafeModule.tsx:72,85,114,151`、`plugins/safe/src/ui/PersonalWorkspace.tsx:294,583,655`（注意：仅在必要且不破坏其他模块接口的前提下调整 `CrossfadeSwitch` / `AppShell` 对外暴露的离场状态信号或上下文，例如让 `CrossfadeSwitch` 通过上下文告知子树 `exiting`，或在 `AppShell` / `ModuleHost` 侧传递 `active`/`leaving` 状态；同时保持与 `main` 的零冲突或极简清晰改动）。
   - 要求：开启「离开页面时锁定」后，只要工作台模块切换开始离开 Safe，**当帧立即**在 React 树中脱敏/隐藏所有明文详情子树、中止正在进行的敏感字段读取请求，并以当前会话立即发起锁库请求；200ms 离场旧层绝不保留密码或敏感详情明文；在 200ms 离场完成前快速返回 Safe 时，不能复用到未锁定的旧明文会话，锁库仍可靠生效。
   - 保持手动锁定、外部锁定事件和普通切换的既有行为完整。

2. **[P2 · 5 · Safe 删除行回弹与目录重读失败残留旧行]**
   - 位置参考：`plugins/safe/src/ui/PersonalWorkspace.tsx:123,255,267,278,371,451`、`packages/ui/src/components/SwipeActionRow.tsx:183`。
   - 要求：条目与账户删除收到成功回执后，立即同步更新本地可见投影或记录已删除对象集合屏蔽重读期间的旧行，确保 `onCollapsed` 结束移除收缩态后绝不回弹到原高度，重读失败时旧目录也不残留可操作的已删对象；普通拒收/失败路径仍保留原行并显示错误。

3. **[P2 · 6 · Safe 隐藏敏感详情时慢读取中止导致控件永远忙态]**
   - 位置参考：`plugins/safe/src/ui/PersonalWorkspace.tsx:294,535,583,646,655`。
   - 要求：分栏态正在读取密码期间打开同一账号编辑/删除弹窗触发门控隐藏并中止请求时，必须由当前请求拥有者安全清除界面 `pending` 忙态，同时保留既有明文丢弃与晚响应保护；关闭弹窗回到该账号后，显示与复制入口恢复可用。

4. **[P2 · 7 · Mail 阅读区容器与断点对齐 700px]**
   - 位置参考：`plugins/mail/src/ui/mail.css:962,969,983`、`plugins/mail/src/ui/MailModule.tsx:864,944,1102`（对比基线 `700px` 命名容器 `mail`）。
   - 要求：让分栏与推入继续基于统一的 `mail` 模块容器与既有 `700px` 阈值（不要在内部改用 600px 导致约 650px 提前分栏与外层空态/搜索/撰写不一致），确保窗口宽度跨阈值变化时会话选择和撰写草稿均不丢失。

5. **[P2 · 8 · Mail 草稿附件改回直接移除 + 共享收缩]**
   - 位置参考：`plugins/mail/src/ui/MailComposer.tsx:619`、`packages/ui/src/components/SwipeActionRow.tsx:227`。
   - 要求：草稿附件属于未保存表单项，不应包裹在持久对象的 `SwipeActionRow` 隐藏删除手势里。保留可见的直接移除按钮入口，复用共享高度收缩能力（必要时从 `@huhu/ui` 复用或导出轻量的高度收缩原语/支持直接收缩模式，严禁模块内自写一套重复动效），并继续以成功的草稿更新回执作为收缩起点。

6. **[P2 · 9 · Ledger 窄屏筛选弹窗改为草稿暂存，应用时一次提交]**
   - 位置参考：`plugins/ledger/src/ui/Records.tsx:82,195,494`。
   - 要求：窄屏筛选弹窗打开时暂存全部筛选条件（含账户、记录类型、搜索词、清除筛选等）；点击「应用」时一次提交并重置页码/选择；点击「取消」/Esc/遮罩关闭时完全沿用打开弹窗时的结果与行选择，不提前触发查询或清空选择；宽屏常显筛选沿用即时行为。

7. **[P2 · 10 · Ledger 导入向导保留已核对行并正确处理返回/取消失败]**
   - 位置参考：`plugins/ledger/src/ui/ImportWizard.tsx:52,90,302,366`、`plugins/ledger/src/ui/primitives.tsx:66`、`plugins/ledger/src/engine/imports.ts:226,257,273,285`。
   - 要求：
     - 处理 A 后再处理 B 并勾选「保存映射」重建预览时，保留 A 此前已提交的核对结果（跳过、时间消歧、手工映射、已选行状态），不要丢失；
     - 明确区分「返回核对」「返回修改文件来源（仅用户确认改换来源或显式取消时才销毁预览）」与「取消导入」；
     - 取消预览请求失败时（捕获错误后），向导保持开启并保留当前预览及可重试的取消/继续入口，不静默清空预览导致服务端悬空。

8. **[规范清理 · Safe 未使用命名容器]**
   - 位置参考：`plugins/safe/src/ui/safe.css:35`。
   - 要求：清理 `safe-workspace` 这一已无对应 `@container` 查询的旧容器命名，确认内联尺寸约束不影响布局。

## 验证与交付要求

- **定向单测（必须逐文件通过共享锁串行运行）**：
  `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`
  为上述 1–7 项补齐针对性回归单测并全部运行通过（Safe 离场脱敏/快返锁库、删除后不回弹与重读失败、慢读中止清忙态；Mail 700px 阈值与草稿附件直接移除收缩；Ledger 窄屏筛选取消不变与导入映射保存保留核对/取消失败可重试）。
- **Playwright E2E（只写不跑）**：如有必要补充对应 E2E 断言（如 `mail.spec.ts`、`ledger.spec.ts`、`safe-tags.spec.ts`），在报告中列出需由 Lead 执行的 spec 与用例名。
- **单包类型检查与静态检查（共享锁下串行运行）**：对改动涉及的包逐一运行 `pnpm --dir <包> typecheck`，并对改动文件运行 `pnpm exec oxfmt --check <改动文件>` 和 `pnpm exec oxlint -c oxlint.json <改动文件>`，确认 `git diff --check` 通过。
- **不要运行**：全仓单测、Playwright E2E、全仓 `pnpm typecheck`、`pnpm build`、`pnpm knip`、打包或启动开发服务器。
- **提交**：在 `feat/wave-motion-adopt` 上完成一次干净提交（仅含本任务源码与测试改动）。
- **报告**：完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t267/report01.md`，逐项列出 1–8 的修复点、回归用例、实际运行命令与结果、未运行验证清单及提交哈希。
