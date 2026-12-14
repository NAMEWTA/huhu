# Task 01 · Tasks 统一打磨第一批：清零 nx04（7 项）+ nx05（10 项）全部审查缺陷

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26j`（`codex-tasks-polish`）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`，当前提交 `60b12154`，已合入 `main@b2770389`，含 `CrossfadeSwitch` 活动态传递 `useCrossfadeActive`、`CollapsibleRow` 与 `SwipeActionRow` 严格 `> 90px` 阈值）
- 派发单：`t26j/task01.md`
- 回执：`t26j/report01.md`（完成后原子写入）

## 任务目标

完整修复两份独立审查报告中 `nx04`（`t261/report02.md` 第 1–7 项 + E2E 同步；注：第 8 项 `SwipeActionRow > 90px` 已在 `main@b2770389` 修复）与 `nx05`（`t261/report05.md` 全部 10 项 + E2E 同步）的 **17 项缺陷**，补齐回归单测与 E2E 更新（E2E 只写不跑），在 `feat/wave-tasks` 上提交一次干净修复。

> **隔离边界**：本批只修改 `plugins/tasks/src/ui/*`、`plugins/tasks/src/shared/*`（如需）、`plugins/tasks/test/*` 及 `tests/e2e/workflows/tasks-layout.spec.ts`；**不要修改 `packages/ui/*`、`packages/workbench/*` 或其他插件**。

## 必读依据

1. `t261/report02.md`（`nx04` 全部审查细节与行号）
2. `t261/report05.md`（`nx05` 全部审查细节与行号）
3. `packages/ui/src/components/CrossfadeSwitch.tsx`（确认已提供的活动态 hook/context，直接复用）
4. `.agents/skills/zh-modern-web-guidance/SKILL.md`（按要求检索并记录于报告）

## 第一部分：`nx04` 审查缺陷（7 项 + E2E，详见 `t261/report02.md`）

1. **[P1 · nx04 #1 · `TaskDetail` 行内改标题固定打开时的 `version` 与 `editHash`]**
   - 进入行内编辑时冻结原始 `version` 和 `editHash`（与完整编辑器一致），绝不使用编辑期间外部刷新来的新版本覆盖并发改名；冲突或写入失败保留本地草稿并让用户决定。
2. **[P1 · nx04 #2 · `TaskQuickAdd` 页面级草稿持有目标、意图键与结果]**
   - 将快捷添加草稿（文本、归属目标覆盖、提交 `intentKey`、错误结果）提升到页面级保存，跨视图切换（接下来/已完成/日历/搜索/文件夹）不丢失未确认写入的 `intentKey` 或手选归属；清空输入框严格绑定到已提交的草稿文本，不因甲的迟到成功清空用户正在输入的乙。
3. **[P2 · nx04 #3 · `useTaskStatusChanges` 依赖投影统一切换与冲突重读期防重提交]**
   - 状态写回成功后等权威列表快照就绪再统一切换受影响投影（避免先移走前置、稍后才出现解锁项或保留已失效后续）；冲突/失败重读期间暂停该项重试提交，直到新版本读回。
4. **[P2 · nx04 #4 · 离开 Tasks 模块时立即 flush 挂起的 5 秒完成预览并可见反馈错误]**
   - 复用 `packages/ui` 的 `CrossfadeSwitch` 活动态 hook（同 Safe 模块的做法）：当工作台离开 Tasks（哪怕 200ms 内快返）立即同步触发一次挂起预览 flush（保留单次写入幂等保护），若离场 flush 失败通过仍可见的反馈渠道提示（如外层通知/保留恢复状态），不依赖离场结束才卸载。
5. **[P2 · nx04 #5 · `TaskFilterDialog` 与 `TaskEditor` 受控离场 + 详细新建草稿恢复]**
   - 改用受控 `open` + `onClosed` 触发共享 `Dialog`/`FormDialog` 的 144ms 离场动画，不再直接卸载跳过离场；详细新建改过字段后关闭（取消/Esc/遮罩）再重开恢复完整详细草稿（成功创建后清空）。
6. **[P2 · nx04 #6 · 窄屏关导航交接焦点 & 详情关闭兜底跳过折叠隐藏行]**
   - 单栏打开导航搜索框按 Esc 或 Enter 回到列表时，把焦点交回页面标题或导航切换按钮（不留在隐藏控制区）；详情原行消失时的回焦逻辑跳过折叠组中的隐藏行，优先选原行或可见相邻行，最后回到页面标题。
7. **[P2 · nx04 #7 · 任务删除事件先于调用回执到达时仍完整播放 `SwipeActionRow` 收缩]**
   - 主动发起删除时保留惰性行快照与原位置，即使 `entity.changed` 先刷新列表移除该行，收到成功回执后仍完整播放收缩动画并移交焦点；取消、拒收或失败时清理快照保留原行。
8. **[nx04 规范与 E2E]**
   - 确认无末尾多余空行（`git diff --check` 零告警）；更新 `tests/e2e/workflows/tasks-layout.spec.ts` 的 `P03 键盘完成与只读行` 适应「接下来」完成后移除任务的新默认行为，并将 `task-page-title`/`task-list` 定位限定到 `.tasks-views > [data-layer="active"]`。

## 第二部分：`nx05` 审查缺陷（10 项 + E2E，详见 `t261/report05.md`）

9. **[P1 · nx05 #1 · 关系图删边确认固定打开时的 `expectedGraphVersion`]**
   - 点边和 `GraphKeys` 打开删边确认时同时冻结 `{ beforeId, afterId, expectedGraphVersion }`，绝不提交弹窗打开期间刷新来的新 `graphVersion`；遇冲突刷新并提示用户重新确认。
10. **[P1 · nx05 #2 · `GraphKeys` 按节点和当前可见候选重置 `before`/`after` 选择]**
    - 切换选中节点或切换显隐已完成导致旧候选离开下拉列表时重置无效选择，提交前二次校验候选仍属于当前节点的合法可见候选集。
11. **[P1 · nx05 #3 · 隔离 ELK Worker 实例/使用计数，双图交叉渐变离场绝不终止新图 Worker]**
    - 让 `graph-layout.ts` 的 Worker 所有权/引用计数或每实例取消机制隔离并发挂载的多个 `TaskGraphView`（图 A 离场卸载时绝不能 terminate 图 B 正在使用的 Worker，被取消的等待布局 promise 也必须干净结算）。
12. **[P1 · nx05 #4 · Worker 异步加载/脚本错误事件与超时接入布局 promise 并安全回退同线程]**
    - 监听 Worker 的 `error` 与 `messageerror` 事件及合理启动超时，使脚本加载失败或启动崩溃必然 reject 当前布局 promise 并仅让仍存活的图实例回退 `elk.bundled.js` 同线程布局，绝不留在永久空画布。补齐真实触发 Worker `error` 事件的回归单测。
13. **[P2 · nx05 #5 · 图加载失败恢复路径区分资源加载失败、组件异常与布局失败]**
    - 修复重试逻辑：避免 Vite 动态 CSS/chunk 预加载失败被 `seen` 锁死导致第二次无样式或仍失败；提供可靠的重新加载与错误分类反馈。
14. **[P2 · nx05 #6 · `graph-scene.ts` `widest` 改迭代/防环，外部 Markdown 含环不栈溢出]**
    - 消除无环保护递归（如加入 visiting 栈检测或迭代计算），外部文件已有环时安全展示涉及节点并允许在图/详情中移除显式边，绝不抛 Maximum call stack size exceeded。补齐含环图回归单测。
15. **[P2 · nx05 #7 · 按需构建边索引并直接使用服务端权威 DTO `readiness`]**
    - 停止在非文件夹页面跟随列表重跑整份 `computeTaskBoard`；轨道线与图节点直接使用服务端权威 DTO 的 `readiness`（含恢复中/文件问题注入的 `problem`），消除前端重算把恢复中任务误标为可做的不一致。
16. **[P2 · nx05 #8 · 两点连线自环展示说明 & 仅活跃图画布捕获 Esc]**
    - 连线模式再次点击同一节点时展示清晰的不可自环提示而非静默清掉前置；仅在当前图位于 `CrossfadeSwitch` 活跃层时捕获 Esc（离场画布不再吞掉当前页 Esc），且让展开的原生控件/输入正确优先消费 Esc。
17. **[P2 · nx05 #9 · 文件夹页头与列表/关系图分段控件稳态不重建 + 宽态关详情返焦至图节点]**
    - 将文件夹标题与列表/关系图分段切换保持在 `CrossfadeSwitch` 之外的稳定节点（切视图不丢键盘焦点）；宽态由图节点打开详情再关闭时，允许对应图节点按钮作为合法返焦目标。
18. **[P2 · nx05 #10 · 图自动平移与高亮过渡尊重减少动效 + 删边确认受控离场]**
    - 接入工作台 `useMotionPolicy()`：减少动效时 `fitView`/节点平移时长为 0ms、禁用节点/边过渡动画；删边确认弹窗改用受控 `open` + `onClosed` 播放 144ms 离场动画。
19. **[nx05 E2E 稳固]**
    - 更新 `tests/e2e/workflows/tasks-layout.spec.ts` 的「分类轨道与关系图共用依赖」：限定活跃层 `.tasks-views > [data-layer="active"]`、键盘入口实际走键盘操作选点提交、增强按需加载资源/Worker 观察断言（只写不跑）。

## 验证与交付要求

- **定向单测（共享锁串行逐文件运行）**：
  `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`
  补齐上述 1–18 项回归单测并跑通全部相关 `plugins/tasks/test/*` 文件。
- **静态检查（共享锁串行）**：改动文件 `oxfmt --check`、`oxlint -c oxlint.json`、`stylelint`（如有 CSS 改动）、5 项 CSS 门控、`git diff --check`、E2E 语法检查，以及对比 `plugins/tasks` `tsc --noEmit` 确认新增 0 错误。
- **不要运行**：全仓单测、Playwright E2E、全仓 typecheck/lint、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `feat/wave-tasks` 上提交，完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26j/report01.md`。
