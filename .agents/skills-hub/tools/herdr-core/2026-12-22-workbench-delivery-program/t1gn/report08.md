# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task08.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task08.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report08.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\07-tasks-visual-conflict-and-host-drafts.md`（Lead 独占维护）
- 执行结果 — done（待独立复审及 Lead 验收）

## 成果与运行指针

- 依据 — `t1gn/task08.md` 与独立复审 `t1gq/report05.md`。R1、R2、R3、R4 均已返修并补回归，待独立终审。
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a07-tasks-conflict-drafts`。
- 追加提交 — `ee445098e13e5046cd779270769f3da09393e3ae`，直接父提交 `21c49f05fb474118fa5536ec263998c89bd4ea90`。已核对暂存清单与提交树，`git diff --cached --check` 及 `git diff --check HEAD^ HEAD` 通过。任务开始与提交后 `git status --short` 均为空。未推送、合并或修改其他工作树。
- 范围 — 仅 `plugins/tasks/src/ui/{task-drafts.ts,TasksModule.tsx,TaskEditor.tsx}` 和 `plugins/tasks/test/tasks-module.test.tsx`。未改宿主、共享包、样式、E2E 或业务验收材料。
- 已按 Modern Web Guidance 完成检索与读取，核对退出保护、确认对话框、复制与出错反馈。

### 返修与证据

| 项目 | 实施与回归 |
| --- | --- |
| R1 | `task-drafts.ts:13-21` 将跨库保护限于销毁窗口等退出请求。桌面关闭与退出应用经 `apps/desktop/src/renderer/main.tsx:85-98` 统一传入 `window`。`TasksModule.tsx:96-114` 在当前活动库登记离开和切库守卫，覆盖工作台加载阶段。`tasks-module.test.tsx:2846` 经真实 `checkExitParticipants(localExitRequest("vault"))` 验证 A 未落盘时不能切离，重挂 B 后 B 不取得、不补写 A 的内容，能通过切库检查返回 A。B 以及 A 补写完成前均拒绝关窗，落盘后正常放行。 |
| R2 | `TaskEditor.tsx:806-844` 复制和另存统一读取当前待抢救稿，另存时重新生成全文。编辑时撤销旧状态，仍超限时可继续另存当前稿。采用新版或放弃修改后移除旧入口，过时的文件保存回执不再报告成功。`tasks-module.test.tsx:2708,2942` 覆盖完整文本恰好 100,000 字符、超限、另存取消、标题修改后全文相等且无旧标题、迟到回执、采用新版和放弃本地修改。 |
| R3 | `TaskEditor.tsx:598-645,1419-1480` 仅在持久化任务 ID 的 `tasks.read` 返回 `NOT_FOUND` 时提示找不到原任务。保留重试，用户经 `ConfirmDialog` 明确确认后只删除本地续办记录并关闭，不打开已删除任务、不清理快速栏、不重新建单。`tasks-module.test.tsx:2895` 从创建响应丢失、核查提醒失败开始，验证删除后重开、取消确认、重试、删除本地记录失败保留、再次确认及同范围新建其他任务，原任务创建请求始终仅一次。 |
| R4 | `tasks-module.test.tsx:93,2769-2843` 使用独立递增的提醒意图桩。在首次 `tasks.create` 调用入口读取事先持久化的 `reminderIntentId`，与恢复后的 `intentId`、`idempotencyKey` 逐一比较。各恢复路径均断言提醒键只生成一次。 |

### 验证记录

Windows 11 Pro 10.0.26300，Node v24.21.0，Vitest 3.2.7。验证差异与提交树 `b36caf0f14a9e987b15a835aa5564ede85d8f0ec` 一致。`TEMP`、`TMP` 指向 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES` 设为 `D:\Document\code\huhu\temp`。每步前和运行中复查资源，最终一轮启动前可用内存 33.7–33.8 GiB，运行中抽测最低 32.9 GiB。C 卷可用 43.1 GiB、使用率 81.9%，D 卷可用 249.3 GiB、使用率 73.2%。NTFS 未提供 inode 占用数据。

`$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'`。用 `node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run plugins/tasks/test/<文件>` 互斥串行逐文件执行。

| 文件 | 最终结果 |
| --- | ---: |
| `tasks-module.test.tsx` | 109/109 |
| `task-quick-add.test.tsx` | 19/19 |
| `task-reminder-plans.test.tsx` | 17/17 |

- 原实现配新回归首轮 106/109。失败场景为 B 切回 A 受阻、编辑后旧另存成功状态残留、已删除任务缺少放弃入口。修复后 109/109，追加另存回执迟到及本地删除失败断言后再次通过。
- 最终 145 项通过，失败 0、跳过 0、仍在执行 0。`node "$slot\with-verify-slot.mjs" -- node node_modules/oxlint/bin/oxlint -c oxlint.json --format json <上述四个文件>` 零诊断。同一互斥入口执行定向 Oxfmt。
- 非阻断输出包括 Node DEP0190、Vitest workspace 弃用提示，以及虚拟列表和日期控件原有 React act 提示。

## 阻碍与接续

无实施阻塞。结论限于上述定向单测和静态检查。已调用真实退出参与者，工作台测试中的桌面存储、系统剪贴板、保存窗口与引擎异常使用测试替身。未落盘稿只在当前渲染进程内保留，不能覆盖强杀或断电。

依派发范围未运行 E2E、构建、打包、截图、全仓类型检查、全仓 lint、knip 或全量单测。真实桌面切库与关窗、文件另存、已有 A07 E2E 仍由 Lead 串行验收，原用例清单见 `t1gn/report07.md`。

## Lead 验收

- 清单决定：终审 [t1gq/report06.md](../t1gq/report06.md) 确认 R2/R3/R4 关闭，R1（B1 跨库切库守卫与首页自动补写）经两次修复后仍留 1 项 Major。按失败升级规则暂缓第 3 次动手，已交只读顾问分析根因与最小接口方案后另派最终修复。
