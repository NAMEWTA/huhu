REQUEST_CHANGES

# A07 二轮外科修复独立终审

`t1gq`（`codex-review-2`）按 `task06.md` 核对 `t1gq/report05.md`、`t1gn/task08.md`、`t1gn/report08.md`。比较 `21c49f05fb474118fa5536ec263998c89bd4ea90..ee445098e13e5046cd779270769f3da09393e3ae`。基准为直接父提交与合并基点，目标与分支 `feat/a07-tasks-conflict-drafts` 及实施者记录的树 `b36caf0f14a9e987b15a835aa5564ede85d8f0ec` 一致。下列行号均指目标提交。

**R2、R3、R4 关闭。R1 部分修复，仍有 1 项 Major。** 从 B 返回 A 的原阻塞已经解除，但 A 的切库保护与补写仍依赖任务页面挂载。未发现其他新增 Blocker、Major、Minor 或越界改动。

## R1 · Major · 桌面引擎掉线卸载任务页后，能切离尚未落盘的 A，返回首页也不会自动补写

1. 在 A 快速栏输入，令草稿写入失败，再让桌面引擎进入非 ready 状态。此时 `apps/desktop/src/renderer/main.tsx:40-46` 清空 endpoint，`packages/workbench/src/shell/AppShell.tsx:384-386,716-723` 移除任务面板。`plugins/tasks/src/ui/TasksModule.tsx:100-111` 的清理函数注销当前库守卫。把守卫提前到时区加载前能覆盖模块内部等待，无法覆盖整个模块卸载。
2. 此时 A 仍是当前库。`plugins/tasks/src/ui/task-drafts.ts:13-21` 唯一跨卸载保留的快速稿守卫对所有 vault 请求放行，只对 window 等销毁请求保留保护。没有其他脏文档时，在 A 请求切库会通过。实际入口见 `packages/workbench/src/shell/AppShell.tsx:244-253,529-532`。无引擎时 `packages/workbench/src/shell/VaultSwitchDialog.tsx:18-23,74-93,104-112` 仍可执行切换。
3. B 可返回 A，且不会读写 A 的缓冲内容。但 `apps/desktop/src/renderer/main.tsx:141-144,168-173` 按库路径重建桌面子树，`packages/workbench-app/src/workbench.tsx:202-205` 默认只打开首页。`packages/workbench/src/shell/AppShell.tsx:368-372` 只给已打开的任务标签创建面板。唯一的补写钩子经 `plugins/tasks/src/ui/TasksModule.tsx:495`、`TaskQuickAdd.tsx:34-38` 才启动 `task-drafts.ts:52-69` 的重连和定时重试。因此即使 A 已恢复可写，停留在首页也不会补写。关窗仍被全局守卫拒绝，须再进入任务页才有机会解除。

**现有测试的盲点**　`plugins/tasks/test/tasks-module.test.tsx:89,197-204,2846-2893` 确实使用真实 `checkExitParticipants`。但第 2863 行卸载 A 后直接换到 B，没有在 A 身份仍有效且模块已卸载时检查切库。第 2882-2885 行又直接渲染 TasksModule，跳过了实际切回 A 的默认首页。

**复验要求**　在测试第 2863 行之后、替换 endpoint 之前检查 A 的 vault 与 window 请求均被拦截。另从 B 返回已连接的 A 时保留首页，不打开任务页，验证最新修订自动补写、成功前保护切离及关窗、成功后放行。保留 B 可返回 A 且不读写 A 的断言。当前库判断和重连补写需能跨任务面板卸载生效，不能重新用所有库的待写总数否决切库。

## 其余三项

- **R2 关闭。** `plugins/tasks/src/ui/TaskEditor.tsx:377-384,806-842,1228-1235,1281-1305` 在另存时重新生成当前抢救全文。修订变化使旧回执失效，仍超限时可另存新稿，采用新版或放弃后撤销旧入口。`plugins/tasks/test/tasks-module.test.tsx:2708-2766,2942-2962` 核对边界、修改后的全文、旧标题缺失、迟到回执及采用和放弃。
- **R3 关闭。** `plugins/tasks/src/ui/TaskEditor.tsx:598-624,632-645,1415-1445,1467-1479` 只在已有 taskId 的任务回读返回 NOT_FOUND 时进入缺失分支。可重试，确认前不清稿，删除失败保留记录，成功后直接关闭，不执行建单或清空快速栏的回调。`plugins/tasks/test/tasks-module.test.tsx:2895-2940` 核对取消、重试、删除失败再确认及同范围另建任务，原任务只创建一次。
- **R4 关闭。** `plugins/tasks/test/tasks-module.test.tsx:45,93,243,2769-2806,2809-2843` 独立递增提醒意图键，在首次建单调用入口读取持久稿，以实际键核对补写的 intentId 与 idempotencyKey，并验证仅生成一次。

## 范围与证据边界

Windows 独立静态复审。执行 git status、rev-parse、merge-base、diff --stat、diff --name-only、diff --check、show 和 grep。4 文件，+247 / −55，均在授权的任务 UI 与单测目录。差异检查退出码 0，未见新增兼容别名、any、TODO 或越界导入。

实施者报告 3 个定向单测文件共 145 项通过。以上 R1 为按宿主与组件生命周期推演的可复现路径，未在运行中的 Electron 验证。终审未运行单测、E2E、类型检查、构建或截图，未改写源码、提交或派发。

## Lead 验收

- 清单决定：`done`（R2/R3/R4 已关闭，R1 经两轮修复仍残留任务模块卸载后的切库保护与首页自动补写边界。严格按全 GPT 团队失败升级规则暂停第 3 次修改，现移交只读顾问 `codex-advisor-1` / `gpt-6.3-astra` `xhigh` 给出根因架构方案后再派发最终修复）。
