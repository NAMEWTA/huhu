# Task 01 · 闭合 Tasks 打磨第一批复审的最后 8 项缺陷（t26n/report01）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26p`（`codex-tasks-final`）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`，已同步 `main@14a8b3d7`）
- 派发单：`t26p/task01.md`
- 回执：`t26p/report01.md`（完成后原子写入）

## 任务目标

闭合独立复审 `t26n/report01.md` 指出的全部 **1 项 P1 + 7 项 P2**，补齐回归单测与 E2E 更新（E2E 只写不跑），在 `feat/wave-tasks` 提交一次干净修复。

## 逐项必须修复清单（详见 `t26n/report01.md`）

1. **[P1 · 1 · 快速添加将实际提交的 `title`、`folderId`、`due` 与 `intentKey` 完整绑定]**
   - 位置参考：`plugins/tasks/src/ui/TaskQuickAdd.tsx:41–72`、`plugins/tasks/src/ui/TasksModule.tsx:297–301,711–714`、`plugins/tasks/src/ui/TaskCalendar.tsx:47–54`。
   - 问题：在「接下来」用筛选默认夹 A 发送后响应丢失，切筛选到 B 再重试会生成新 `intentKey` 造成重复创建；在日历 D1 发送后回执未到切到 D2，成功清空与错误会错配到 D2。
   - 修复：将实际提交时的完整意图快照 `{ title, folderId, due, intentKey }` 绑定在一起，失败/未知结果时保留原提交目标与截止日重试（不随筛选或选中日漂移生成新键），回执成功清理与错误展示严格匹配对应的提交快照。补齐「默认筛选夹变更后重试复用原键」与「日历切换日期期间迟到回执不清空新日期草稿」回归单测。

2. **[P2 · 2 · Tasks 跨模块卸载重挂保持在途状态写入与冲突重读锁]**
   - 位置参考：`plugins/tasks/src/ui/useTaskStatusChanges.ts:31–37,58–79,140–167`。
   - 问题：离开 Tasks 超过 200ms 后卸载再切回 Tasks，新 hook 实例的 `changes`/`rejectedVersions` 重置为空，在途写入或冲突重读尚未完成时允许同一行再次用旧版本排入提交。
   - 修复：以 Vault / Engine 实例为键保存模块级（非组件实例级）在途写入 promise 与冲突重读锁（并随 Vault 切换/引擎变更清理），重新挂载 Tasks 时自动接管未完结的写入/重读保护，防止重复提交旧版本。补齐卸载后重挂回归单测。

3. **[P2 · 3 · 离场期间产生的全局状态保存失败提示不由即将卸载的 Tasks 实例自动 dismiss]**
   - 位置参考：`plugins/tasks/src/ui/useTaskStatusChanges.ts:26–27,40–55,116–129`、`packages/ui/src/components/feedback.tsx:6–21`。
   - 问题：离开 Tasks 后在 200ms 离场动画结束前保存失败，通过 Tasks 内的 `useWorkbenchFeedback` 发出的 toast 会在组件卸载时被立即 dismiss，用户切到新模块看不到失败反馈。
   - 修复：离场 flush 产生的保存失败通过常驻反馈通道发出（或不在卸载清理中 dismiss 已经发出的离场失败错误提示，保持默认错误通知展示时长），用户留在其他模块期间仍可清晰看到失败提示，返回 Tasks 时亦可见状态恢复。补齐回归单测。

4. **[P2 · 4 · 保存恢复的详细新建草稿不误清用户后来在快速胶囊输入的新文本]**
   - 位置参考：`plugins/tasks/src/ui/TasksModule.tsx:391–399,792–812`、`plugins/tasks/src/ui/TaskQuickAdd.tsx:41–51`。
   - 问题：从胶囊「甲」打开详细新建、修改后关闭保存详细草稿，随后把胶囊改为「乙」，再重开详细新建（恢复甲的详细草稿）并保存，却把未提交的胶囊「乙」清空了。
   - 修复：记录详细草稿最初取用的胶囊文本版本，仅当当前胶囊仍与该来源文本一致（或本次确实从胶囊新建而非恢复独立详细草稿）时才清空胶囊，绝不误清用户后输入的「乙」。补齐回归单测。

5. **[P2 · 5 · 关系图仅在画布所在表面实际可见可交互时捕获 Esc]**
   - 位置参考：`plugins/tasks/src/ui/TaskGraphView.tsx:128–147`、`plugins/tasks/src/ui/TasksModule.tsx:562–570,588–614`。
   - 问题：窄屏导航打开（主区 `hidden`）或窄屏堆叠详情覆盖列表/画布时，隐藏的关系图仍注册 window 捕获 Esc，连线模式下按 Esc 先取消不可见的连线并拦截冒泡，导致导航/详情关不掉。
   - 修复：向 `TaskGraphView` 传入画布实际表面活跃状态（要求同时满足 `CrossfadeSwitch` 活跃、窄屏导航未打开、窄屏堆叠详情未遮挡画布，且无顶层模态遮挡），非可见可交互表面绝不捕获 Esc。补齐窄屏导航打开与堆叠详情遮挡两条回归单测。

6. **[P2 · 6 · 关系图删边确认底部「保留」按钮服从忙碌保护，且旧回执只关闭对应确认]**
   - 位置参考：`plugins/tasks/src/ui/TaskGraphView.tsx:170–184,320–339`、`plugins/tasks/src/ui/dependency-edit.ts:16–35`。
   - 问题：删除 A 边写入/重读挂起期间，底部「保留」按钮仍能关闭对话框，且离场后点 B 边打开新确认，A 的旧回执返回时调用 `closeUnlink` 把 B 的确认关掉。
   - 修复：忙碌期间禁用「保留」按钮并阻止触发关闭；`requestUnlink` 忙碌期防重入；为每次确认分配唯一请求序号/身份，A 结算时仅关闭属于 A 自己的确认弹窗。补齐回归单测。

7. **[P2 · 7 · 关系图平移途中切换系统减少动效立即落位终态]**
   - 位置参考：`plugins/tasks/src/ui/TaskGraphView.tsx:116–126`。
   - 问题：300ms 平移开始后、目标节点刚进入视口但尚未到达最终居中位置时切换系统减少动效，`effect` 因可见性已为真跳过 `setViewport({ duration: 0 })`，旧 300ms 动画继续。
   - 修复：记录正在进行的平移目标与到期时刻；当 `reduced` 变为 `true` 且仍有未结束平移时，立即以 `duration: 0` 将视口落到最终目标状态。补齐播放途中切减少动效的回归单测。

8. **[P2 · 8 · 关系图 E2E 补齐首屏与首次分类列表的 Worker 观察窗口（只写不跑）]**
   - 位置参考：`tests/e2e/workflows/tasks-layout.spec.ts:114–122,127–184`。
   - 修复：在进入 Tasks 首屏之前即挂好 `page.on("worker")`、请求失败监听与 `addInitScript` Worker 构造探针，确认首屏与首次分类列表阶段零 Worker 创建，切入关系图后实际收到同源 ELK Worker 创建与布局响应（不再仅依赖后装监听和硬编码 `elk.bundled` 字符串）。仅做语法检查，不运行 E2E。

## 验证与交付要求

- **定向单测（共享锁串行逐文件）**：
  `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`
  跑通 `task-quick-add.test.tsx`、`task-status-changes.test.tsx`、`task-graph-view.test.tsx`、`tasks-module.test.tsx` 及任何改动关联单测。
- **静态检查（共享锁串行）**：改动文件 `oxfmt --check`、`oxlint -c oxlint.json`、`git diff --check`、E2E 语法检查，以及对比 `plugins/tasks` typecheck 确认 0 新增错误。
- **不要运行**：全仓单测、Playwright E2E、全仓 typecheck/lint、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `feat/wave-tasks` 提交，完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26p/report01.md`。
