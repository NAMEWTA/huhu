# Task 03 执行回执 · 通知清已读逐行收缩

- 状态 — **done**。完成 mo10 独立审查第三节第 7 项。
- 工作树 — `/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`，分支 `feat/wave-motion`。
- 基线 — `4354f22fab9cb7b1cc64c11064b5c69fa8f20d0e`。
- 交付 — `0e9bbd879e4b3899056e51e672dc1a54f9b387ab`，`fix(workbench): 清除已读通知时逐行收缩`。提交后工作树干净，变更只涉及 `NotificationBell.tsx` 和 `system-motion.test.tsx`。

## 实现与证据

- 「清除已读」直接调用 `notifications.clearRead`。现有回执只提供清除数量，因此成功且 `changed > 0` 时，以点击时看到的已读行为收缩对象，写入失败和零变化回执都不启动收缩。
- 用通知 ID 稳定地挂载共享 `CollapsibleRow`，移除了整份列表的 `CrossfadeSwitch`。以邻近未读行定位已读快照，即使列表先刷新、新通知插入或有多行先后结束，快照仍在原邻项之间。收缩中快照为 `inert`，其中的通知按钮不可操作。
- 每行收缩结束后释放内容快照。如果查询暂时仍返回旧数据，只保留已清除的 ID 来阻止回弹。减少动效时回执到达即移除已读行。未读按钮和外层行的节点身份不因清除改变。
- 新增四个回归用例。覆盖列表先刷新和动画后再刷新两种顺序、多个已读行各自收缩到零、未读 DOM 引用和焦点稳定、减少动效，以及写入失败和零变化回执。

## 验证

采用 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 串行验证。

| 检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/workbench/test/system-motion.test.tsx` | 11 个用例通过 |
| `pnpm --dir packages/workbench typecheck` | 通过 |
| 改动文件的 `oxfmt --check`、`oxlint -c oxlint.json`、`git diff --check` | 均通过 |

单包检查借用主检出中与当前 vendor 源码一致的 Cordis / Cosmokit 声明，临时链接已回收。未创建新检出或 Agent，核对无本任务残留验证进程。[验证日志](/home/wta/projects/huhu/temp/dev/mo10-notifications-t26c/)

## 未运行验证

验证范围为定向单测与静态检查。浏览器 E2E、全量单测、全仓类型检查、构建及打包未运行。没有改动 CSS 或共享 UI 源码。

### Modern Web Guidance

实现前运行 `pnpx modern-web-guidance@latest search … --skill-version 2026_11_16-268fb9ea`，查询 `collapse removed list rows` 和 `restore focus after row removal`。执行 `retrieve` 查阅 `group-element-transitions`、`swipe-to-remove` 和 `motion`。桌面按已记录的 Electron 44.9.1 / Chromium 152.0.7977.167 核对，Web 沿用共享原语的动效回退。

- **`swipe-to-remove`** 我用共享原语将离场行设为惰性，并保留可交互的未读行（“Mark the row inert”）。
- **`motion`** 我沿用共享原语的减少动效处理，收到成功回执后可立即移除已读行（“Always respect reduced motion preferences.”）。

## Lead 验收

- 2026-12-02 18:06 Lead 核对：`0e9bbd87` 已落在 `feat/wave-motion`，11/11 单测、typecheck 与静态检查全绿。回收 `t26c`（Context 84%），派发新 worker 闭合 `t26k/report01.md` 最后 4 项 P2（`R1`–`R4`）后即可合入 `main`。
