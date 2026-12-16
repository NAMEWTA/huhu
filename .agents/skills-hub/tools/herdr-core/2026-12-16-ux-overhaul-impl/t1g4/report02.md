# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g4（codex-impl-d，Windows 本机全局 hc 0.1.23）
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\report02.md
- 业务票 — [06 执行目标](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/06-target.md)、[07 派遣资源](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/07-health.md)
- 业务验收报告 — 由 Lead 在对应 Change 的 evidences/06-target.md、evidences/07-health.md 登记。
- 执行结果 — done（范围内实施完成，待 Lead 验收）

## 成果与运行指针

工作目录为 D:\Document\code\huhu，基线 93ad02760b728577cff26bc57c62679968165d89。沿用共享检出和前票改动，未提交。请一并纳入新增文件 plugins/tasks/src/ui/execution-targets.ts。

- 06 — TaskEditor 和 tasks.css 将 CLI 与模型、会话与最早派遣分组，窄栏单列。工作目录就近显示本机、远端、临时、浏览器限制和失效提示。更换目录或目标清掉失效的模型、推理、快速、权限和会话绑定。详情沿用字段自动保存、运行锁和派发前 flushTaskDetail。编辑器与派遣卡共用目标探测，已删除机器不列为候选，原生历史或原会话失效要求重选。
- Q1 — plugins/tasks/huhu-plugin.json 和 engine/index.ts 新增桌面核对能力 tasks.dispatch.directory。选择器取消不写入，真实路径匹配同机注册项时复用。其他选择只在内存预览，保存前在 Home CLI 本机 runtime 的 space-bindings 登记只读授权。仅把临时 Space ID 写入任务。新目录使用独立 ID 和修订，复核库 ID、库根、机器、任务、真实目录和文件系统身份。复制任务或分类不复制临时授权。解除引用时撤权，有存活会话时延后回收登记，保留原 cwd 和用户文件。
- 启动链 — plugins/tasks/src/engine 下的 agent-dispatch-executor、dispatch、service、task-batch 配合 plugins/homecli/src/engine 下的 spaces、sessions、index。临时目录通过任务作用域参与目标探测、启动冻结与发送复核，常用 Space 列表、打包和普通启动不获得该授权。未编辑 Home CLI 的 dispatch、dispatch-store、codex-dispatch 或 UI。
- 07 — TaskDispatchPanel 移除容量卡和轮询中的资源请求，增加健康中心入口。保留会话定位、问答、停止、原输入重试、新轮次和提前确认。重试只提示排队等待确认。TaskMcpAuthorization 明示默认关闭、适用范围和撤销。TaskDetail、TaskDispatchPanel、TaskFollowUp 与健康日志统一使用 formatVaultInstant。
- 健康中心 — packages/workbench/src/health/HealthModule.tsx 和 health.css 展示本机与当前库占用及三组积压和最早时间，共十项。按能力和库、连接隔离，插件停用卸载并中止请求。独立查询键避免插件停用时 tasks.* 批量失效额外刷新。手动刷新失败保留上次数据和成功时间，分别显示零、无记录、未配置上限和不可用。
- 已执行 Modern Web Guidance 的 search 与 retrieve，复核表单、可访问提示、响应式布局及库时间。终端静态观察 — TypeScript createSourceFile 解析 24 份 TS/TSX 及 JSON.parse 读取任务清单均无语法错误。按本轮路径运行 git diff --check，退出码 0。未生成运行附件。

## 未运行的验证

遵守 task02 的串行验证安排，未执行 Vitest、typecheck、lint、build、全量套件、E2E 或截图。以下均为待 Lead 验证项。

- 定向单测每次一份 — plugins/tasks/test/tasks-module.test.tsx、plugins/tasks/test/dispatch-panel.test.tsx、plugins/homecli/test/spaces-package.test.ts、packages/workbench/test/resources.test.ts。已补选择取消、机器删除、会话和模型清理、跨机跨库隔离、目录替换、延迟回收、重试、健康中心跳转和刷新失败保值等断言。
- E2E — tests/e2e/workflows/task-journey.spec.ts -g '临时目录不注册为常用空间'。同文件既有原生问答场景已将桌面与两个 Web 查看端的资源检查迁到健康中心，返回任务继续回答。
- E2E — tests/e2e/workflows/p7-domains.spec.ts -g '任务转到健康中心查看等待资源'。此 spec 现有文件级门槛为 HUHU_P7_CAPTURE=1。由 Lead 按桌面隔离要求安排。
- 真实 Agent 受理、会话结束回收、MCP 撤权和原生等待释放名额、浅深色、1366×850 与 390×844、键盘及减少动画仍待集成验收。静态语法解析未覆盖类型、运行行为和视觉效果。

## 阻碍与接续

本轮限定范围内无阻碍。临时目录采用只读权限，不授予工作区写入。未保存的预览在引擎重启后需重新选择。票 09 接续 Home CLI 临时会话分组和实际受理验收，可按 space-task 加 32 位小写十六进制的临时 ID 关联会话，不应把临时目录并入常用列表。领域说明、导航和业务验收记录超出本轮写入范围，交 Lead 统一更新。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- Lead 修复与验证：修正 `plugins/tasks/test/tasks-module.test.tsx:1384` 选择器为首个 `.tasks-execution-pair` 内的 2 个下拉框。
- 定向单测验证：`plugins/homecli/test/spaces-package.test.ts`（7/7）、`packages/workbench/test/resources.test.ts`（6/6）、`plugins/tasks/test/dispatch-panel.test.tsx`（10/10）、`plugins/tasks/test/tasks-module.test.tsx`（90/90）全部通过。
- 接续登记：临时目录（`space-task-*`）会话关联由票 09 接续；领域说明与业务证据纳入收口批次统一更新。
