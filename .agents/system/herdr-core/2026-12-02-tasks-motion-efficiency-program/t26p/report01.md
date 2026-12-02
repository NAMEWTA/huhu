# Task 01 · Tasks 工作台与关系图末轮修复

- 状态 `done`。已修复复审中的 1 项 P1 和 7 项 P2，逐项补充回归覆盖。
- 分支 `feat/wave-tasks`，基线 `cef1218b538fa8e9cb43ba9ed2798b580aaea3d1`，交付提交 `f452a220cdcc6364dea162e0f3b2489b9f874fa3`。工作树干净。
- [派发单](task01.md) · [独立复审](../t26n/report01.md)

## 修复与回归覆盖

| 项 | 实现及证据 |
| --- | --- |
| 1 · 快速添加意图 | `TaskQuickAdd` 在发送时绑定实际标题、分类、截止日期与意图键。默认筛选夹变化后仍用原目标和键。日历快速草稿按日期保存，回到原日期可重试。成功清空和失败提示按提交快照认领。单测覆盖筛选夹变化，以及迟到成功或失败时保留另一日的同名草稿。 |
| 2 · 状态写入与重读锁 | 按 Engine 实例共享写入 promise、串行重读和冲突版本。Tasks 卸载重挂仍可观察原写入和冲突锁，替换 Engine 或 Vault 后使用新状态。单测覆盖写入中和冲突重读中分别重挂、权威列表读回后拒绝旧版本并接受新版本。 |
| 3 · 离场失败反馈 | 离场错误交给常驻 `reminders` Toaster，沿用 7 秒的默认错误时长。真实 Toaster 单测覆盖保存失败后卸载 Tasks，错误仍可见，重挂后可见失败信息且状态预览已恢复。 |
| 4 · 详细新建草稿 | 保存详细草稿时保留最初取用的胶囊版本。恢复后提交时，仅清理仍为来源版本的胶囊。单测覆盖甲的详细草稿保存后保留乙，以及胶囊仍为甲时清空。 |
| 5 · 关系图 Esc | 图层激活、主区可交互且无模态遮挡时，关系图才消费 Esc。单测覆盖窄屏导航、堆叠详情、模态框与图层失活。 |
| 6 · 删边确认 | 写入和重读期间禁用「保留」并阻止重入。确认和离场回调按请求身份结算。单测覆盖写入与重读分别挂起，以及写锁解除与旧回执继续执行之间打开下一条确认的时序。 |
| 7 · 减少动效 | 记录平移终点与到期时刻。系统偏好在平移途中变化时，即使目标节点已进入视口，也用零时长落到原定终点。单测通过系统媒体查询变化触发该路径。 |
| 8 · Worker E2E | 在进入 Tasks 前注册 Playwright Worker、请求失败监听与页面初始化构造探针。用例分别检查 Tasks 首屏和首次分类列表零创建，再匹配同源 Worker 返回的布局坐标和当前图的任务 ID。更新用例为 [tasks-layout.spec.ts](/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks/tests/e2e/workflows/tasks-layout.spec.ts:103) 中的「分类轨道与关系图共用依赖」。 |

## 已运行的验证

- 使用共享 `verify.lock` 逐文件运行 Vitest，6 个文件共 102 项通过。
  - `task-quick-add.test.tsx` 9 项
  - `task-status-changes.test.tsx` 15 项
  - `task-graph-view.test.tsx` 23 项
  - `tasks-module.test.tsx` 41 项
  - `task-folder-views.test.tsx` 9 项
  - `task-graph-layout.test.ts` 5 项
- 12 个改动文件通过 `oxfmt --check`、`oxlint -c oxlint.json` 和 `git diff --check`。E2E 文件通过 `node --check tests/e2e/workflows/tasks-layout.spec.ts`。
- `pnpm --filter @huhu/plugin-tasks typecheck` 的前后日志逐字一致。现有 105 条类型诊断来自 `vendor/cordis`、`vendor/cosmokit` 等基线依赖，本次新增 0 条。日志见 [修改前](/home/wta/projects/huhu/temp/dev/t26p-typecheck-before.log) 和 [修改后](/home/wta/projects/huhu/temp/dev/t26p-typecheck-after.log)。定向单测日志位于 `/home/wta/projects/huhu/temp/dev/t26p-*.log`。

## 未运行的验证

- Playwright E2E 按派发要求只更新脚本并检查语法，实际 Electron Worker 创建及布局返回仍由 Lead 在候选产物上复跑上述用例。
- 本轮未运行全仓测试、全仓类型检查或 lint、构建、打包、`pnpm knip` 或视觉验收。没有启动额外 worker、开发服务器或额外 worktree。

## Lead 验收

- 2026-12-02 18:51 Lead 核对：`f452a220` 已落在 `feat/wave-tasks`，6 份单测 102/102 通过、0 新增类型错误与静态检查全绿。已立即下发 `t26p/task02.md`（最后 7 项），完成后即合入 `feat/wave-tasks` 进 `main`、回收 `wave-tasks` 工作树并冻结阶段一候选进入全套 Linux 验证！
