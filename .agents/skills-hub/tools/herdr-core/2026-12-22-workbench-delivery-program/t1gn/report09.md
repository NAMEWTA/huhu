# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task09.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task09.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report09.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\07-tasks-visual-conflict-and-host-drafts.md`（Lead 独占维护）
- 执行结果 — done（待独立复审及 Lead 验收）

## 成果与运行指针

- 依据 — `t1gn/task09.md`、`t1gq/report06.md` 与 `t1gr/report01.md` 甲方案。这次只处理 A07 R1，R2、R3、R4 保持上轮结论。
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a07-tasks-conflict-drafts`。
- 追加提交 — `72f390f90c3a1347f1be2d8adcc8219ee18a8320`，直接父提交 `ee445098e13e5046cd779270769f3da09393e3ae`。开始与提交后 `git status --short` 均为空，已核对暂存清单、提交树、`git diff --cached --check` 和 `git diff --check HEAD^ HEAD`。未推送、合并或改动其他工作树。
- 范围 — `plugins/tasks/src/ui/{task-drafts.ts,index.tsx,TasksModule.tsx,TaskQuickAdd.tsx}`、`plugins/tasks/test/tasks-module.test.tsx` 及 Lead 追加授权的 `packages/workbench-app/src/workbench.tsx` 和 `packages/workbench-app/test/workbench-plugin-filter.test.tsx`。未修改共享工作台、桌面 IPC、其他插件、锁文件、E2E 或业务验收材料。
- 已按 Modern Web Guidance 完成 search 与 retrieve，核对未保存输入、异步写入、断线恢复、客户端存储和定时器清理。

### 实施与证据

| 项目 | 改动与结果 |
| --- | --- |
| ①② 退出保护 | `workbench.tsx:148–163` 在已有 `useInsertionEffect` 内同时绑定退出作用域与原始桌面库 ID。同路径无端点时沿用最近已提交的 A，新路径在首个端点前无身份，Web 不绑定桌面库。`task-drafts.ts:30–69` 由唯一的快速稿退出参与者同步保护所有待写阶段。切库只检查当前库，关窗与未指定原因的销毁检查所有库。`TasksModule.tsx:102–111` 的全局回调只查详情，活动页导航另查快速稿。 |
| ③ 连接补写 | `workbench.tsx:80–104,423` 同时确认桌面、ready、tasks 实际 active 和库可写。`task-drafts.ts:144–179` 以当前 provider 客户端和草稿读写能力调度，按库扫描全部待写资源。普通后台刷新不重建调度，重连重置列表时更新代次，重新确认即可启动。失败后才计时 3 秒，失权、停止或结清时撤销。`TaskQuickAdd.tsx:38` 只订阅失败信息，已删除面板补写逻辑。 |
| ④ 顺序与核实 | `task-drafts.ts:71–142` 复用按 `[vaultId, resource]` 串行的队列。库和连接分别按对象身份判断所有权，最新快照另按记录对象判断，保留修订、完整序列化值、目标、提交意图、清空值和原幂等键。旧工作跳过时向调用者报告未保存，迟到回执交由新连接核实。未知结果直接读取引擎，读失败不写，值一致即结清，值不同时才沿用原键重写。`saved:false` 确认清空。补写不触发建单、更新或提醒。 |

### ⑤ 回归覆盖

- `workbench-plugin-filter.test.tsx:298–318` 使用真实 WorkbenchApp、EngineProvider、PluginFilter、任务贡献与退出注册表。A1 输入两版，明确写失败，同路径掉线并卸载面板后仍拒绝切库和关窗。推进 3100 ms 无旧连接写入，点击关闭资料库未调用宿主。恢复后补写并回读最新值。
- `workbench-plugin-filter.test.tsx:319–353` 模拟已在 B，再取得真实切库许可后返回 A2。分库保存同名资源，B 无草稿读写，关窗仍受保护。A2 首页挂起列表和写回执期间均双拒绝。确认资格后不用打开任务页或输入，在 3 秒内按原键补写一次。核对两库存值、两项放行、无重复与无业务写入。
- `workbench-plugin-filter.test.tsx:354 起` 覆盖停用、等待激活、只读、撤销写权限、插件列表错误、普通刷新与事件流重连。每次失去资格跨过重试点均停写，恢复后立即尝试。
- `tasks-module.test.tsx:2633–2706,2895–3108` 独立装卸面板、库和连接，检查导航、错误提示消退、重开回读、r1 成功及失败迟到、同修订 attempt 变化、同名资源隔离、排队时换代、反序卸载、重连早于旧请求结算、读权限与读失败、未知结果已保存或已清空、多资源补写及退出保护释放。

### 验证记录

Windows 11 Pro 10.0.26300，Node v24.21.0，Vitest 3.2.7。定向验证的工作区差异与提交树 `af2d074510713bc62c558a37fdfeafd6366fec41` 一致。`TEMP` 和 `TMP` 指向 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES` 设为 `D:\Document\code\huhu\temp`。最终一轮逐项启动前可用物理内存 33.0–33.5 GiB，运行中抽测最低 32.5 GiB。C 卷可用 43.1 GiB、使用率 81.9%，D 卷可用 249.3 GiB、使用率 73.2%。NTFS 未提供 inode 占用数据。

`$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'`。逐文件串行使用 `node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run <文件>`，均通过互斥入口执行。

| 文件 | 最终通过 |
| --- | ---: |
| `packages/workbench-app/test/workbench-plugin-filter.test.tsx` | 9/9 |
| `plugins/tasks/test/tasks-module.test.tsx` | 116/116 |
| `plugins/tasks/test/task-quick-add.test.tsx` | 19/19 |
| `plugins/tasks/test/task-drafts-engine.test.ts` | 1/1 |
| `packages/workbench-app/test/settings-pages.test.ts` | 8/8 |

- 最终 153 项通过，失败 0、跳过 0、仍在执行 0。`node "$slot\with-verify-slot.mjs" -- node node_modules/oxlint/bin/oxlint -c oxlint.json --format json <上述七个改动文件>` 检查 7 文件、105 条规则，零诊断。同一互斥入口先执行定向 Oxfmt。
- 工作台首轮 1/7。错误断言要求请求 ID 也复用，且忽略同路径恢复任务页后的回读。挂起的回执未释放又影响后续用例。改为比较来源、能力、完整输入、幂等键，区分原页回读和新首页零读，复验 7/7。追加同客户端重连后 7/8，确认快速返回时 React 可合并列表待定和成功，未触发立即补写。给列表重置增加显式代次后 8/8，补列表错误与再次失权后 9/9。
- 插件首轮 113/116。换真实对象触发引用组件的 `resetQueries`，夹具未提供该方法，另有反序卸载用例漏取 `client`，提前失败遗留记录影响下一例。补齐夹具与调用后 116/116，保留每例拆卸后的退出检查。
- 非阻断提示包括 Node DEP0190、Vitest workspace 弃用提示，以及原虚拟列表与日期选择器用例的 React act 提示。

## 阻碍与接续

无实施阻塞。工作台测试模拟桌面宿主、网络和分库存储。独立引擎用例在临时库验证本机草稿读写、重启、只读与外部拒绝、删除以及原业务意图回查。未落盘快速稿只在当前渲染进程内保留，无法覆盖强杀或断电。

按实施者范围未跑 E2E、真实 Electron、截图、构建、打包、全仓类型检查、全仓 lint、knip 或全量单测。真实桌面断线、切库、首页自动补写落盘与关窗仍由 Lead 在隔离宿主串行验收，原 A07 E2E 清单见 `t1gn/report07.md`。

## Lead 验收

- 清单决定：`done`（独立终审 `t1gq/report07.md` 结论 `APPROVE`；已双亲合入整合分支 `feat/workbench-delivery-integration` `3c7e6e2ea`，`wt-slot-1` 回收复用至下一票 A09）。
