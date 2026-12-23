# t1hp · A12 S5 单项提前完成独立复核

**REQUEST_CHANGES。** 原来的布尔确认漏洞已封住。新增的回执处理有一条无法恢复的失败路径，影响同一工作台会话内的后续操作和离场保存。

2026-12-23，Windows。先执行 `git status --short --branch`，主检出 `main...origin/main [ahead 2]` 已有编排与其他回执改动。已核对 `HC_TERMINAL_ID=t1hp`、主检出 topic、manifest（t1hp task06.md active）、根 AGENTS、dev-review、A12/K12、A07 离场与原意图核实要求、[原审查](report01.md)、[调用链分析](../t1hn/report03.md) 和 [实施单第 2 项](../t1gw/task06.md)。前端按 zh-modern-web-guidance 执行 `search "confirmation modal dialog"` 和 `retrieve dialog,accessibility,html`。

只读 `git -C D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1 diff 580de533b..a26caaf8a` 及固定提交的 `git show`。目标 `a26caaf8a6b257b514b742a3bbd517b1f0281915`。下文 T、U、P 分别指 `plugins/tasks/src/engine`、`plugins/tasks/src/ui`、`plugins/tasks/test`。仅裁定 S5，全部结论来自静态阅读。

## 规格

### Major · 未受理的提前完成可能一直占用任务并使离场保存失败

1. **最小反例。** 在任务列表确认提前完成 B，五秒预览期间另一端停用任务插件，让原工作台提交到已停用的引擎。之后恢复插件，保留同一个 EngineClient。也可在提交时让 POST 在抵达引擎前断线，随后恢复网络，保持原会话。两种情况下 B 都没有写入，原键均无受理记录。
2. `packages/kernel/src/dispatcher.ts:697–704,761–764,793–811,367–380` 在认领持久意图前就能返回 `PLUGIN_DISABLED`。`packages/contracts/src/errors.ts:108–112` 只带 plugin 详情，`packages/kernel/src/server/capability-http.ts:139–150` 和 `packages/workbench/src/engine-client/client.ts:150–163` 透传结构化错误。它不在 U/task-drafts.ts:324–338 的拒绝列表，也没有 rejected 或 not-accepted 标志。断网时 client.ts:94–104 也可直接抛出 fetch 异常。
3. U/useTaskStatusChanges.ts:206–224 将该提前完成标为 pending。dispatcher.ts:278–289 查不到原键返回 `NOT_FOUND`。Hook 第 131–181、319–323 行每次重查都在刷新列表和删除 change 之前退出。即使列表已恢复、插件已启用，原键也不会凭空出现。父提交在相同写失败后走失败提示及列表回读，新增的提前完成分支引入了这条死路。
4. 同一客户端重挂仍复用状态。计时器已清空，撤销和再次完成均无效。每次 flush 复用已返回 false 的 write，注册期间 `runFlushers` 持续报告 failed。见 Hook 第 73–83、188–194、237–275 行，U/TasksModule.tsx:363–373,1468，U/HomeWidget.tsx:74,138–144 及 `packages/workbench/src/state/flushers.ts:21–34`。这里没有证据表明 B 被误写。

**修复与判别。** 明确未受理的拒绝应提示失败并在成功回读后解除占用。真正失联时保留原键及原披露，提供核实和恢复路径。单次 NOT_FOUND 也可能因插件停用或记录不可见，不能据此宣告成功或换键自动重发。建议在 P/task-status-changes.test.tsx:446–463 旁补两支用例，分别注入上述明确拒绝和发送前断线，恢复后检查原键核实、任务可再次操作、离场可完成、未自动二次写入。保留已有的在途转完成用例。

### 原反例及正常路径

- **旧确认被拒。** B 依赖未完成的 A 和已完成的 C，弹窗只披露 A。C 在请求到达前或授权回调中重开，即使 B 版本没变，原集合也无法覆盖 A、C。`plugins/tasks/src/shared/task-board.ts:15–39` 把标题与前置 ID 组成原文，文件或依赖问题另列。T/service.ts:615–659 在首次核盘及提交回调授权后再次核盘，校验目标版本和路径，按集合大小及成员比对，语义与 T/task-batch.ts:164–186 一致。同名换 ID、改名、减少或清空也拒绝旧披露，返回 `early_completion_required` 和当前原因。仅变序可通过。无等待的常规完成、同状态不写、只读限制和重开仍保留。
- **实际入口。** U/EarlyTaskCompletionDialog.tsx:19–40、format.ts:25–27 仅在展示时去掉 ID。U/useTaskStatusChanges.ts:269–332 在开窗、确认时分别复制原文。U/TasksModule.tsx:279–286,828,1468–1471,1508–1511 和 U/HomeWidget.tsx:86–106 共用这条路径，覆盖详情、评论后完成、列表和首页。取消或预览期撤销不写，离场提前提交仍用原数组。已受理但响应丢失时按原意图键查回执，校验能力、已知操作 ID 和成功结果中的任务 ID、状态，不根据新列表代签。
- **测试证据仅为断言。** P/service.test.ts:2396–2413,2434–2469 覆盖两处时序、原字节与事件不变、新集合逆序成功、一次关闭及重开。P/persistence-http.test.ts:436–511 覆盖非法参数和同意图重放。P/task-status-changes.test.tsx:143–191,427–463 覆盖取消、预览、撤销、离场保留原 ID 和已有回执后续完成，未覆盖始终无记录。`tests/e2e/workflows/tasks-layout.spec.ts:53–90` 检查取消初始焦点、旧确认失败与回读、重新展示两项、Enter 确认只关闭一次。

## 规范

**通过。** 未见新增兼容分支或扩大授权。上述恢复问题只计规格轴。

- T/index.ts:718–734,1409–1412,1624–1627 的严格输入复用 `packages/contracts/src/task-mutations.ts:50–59` 非空原因数组，原样交给服务，并保留写入授权检查和持久意图。旧布尔及空数组被拒。首页的布尔值仅选择本地确认动作，没有传入能力。
- `apps/cli/src/main.ts:383–422` 的 `--confirm-early-completion <json>` 用同一契约解析。省略版本时只取当前版本，提供意图键时要求显式版本，均不补签新原因。`apps/cli/test/cli.test.ts:525–566,651–663` 核对非法输入和透传。`skills/huhu-guide/references/cli.md:23–25` 说明原文、ID、版本、意图键、变化后再确认及未知结果查回执。

**未验与剩余风险。** 按单未派发，未运行单测、E2E、服务或其他验证。未实测跨端停用时序、网络恢复、桌面退出或键盘交互。上述故障范围限定于复用同一客户端，未推断重启后的表现。

规格 1 项，最高 Major。规范 0 项，无新增阻断。
