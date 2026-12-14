# #21 07 普通 HTTP 上的业务 UUID

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2d0`，Lead `t2cw`
- 任务与回执 — [task01.md](task01.md) · [D06 校正](d06.md) · `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d0/report01.md`
- 原票 — [07 实施票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/07-http-lan-browser-capabilities.md) · [D06](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d06)
- 执行结果 — `done`。改动在共享检出 `/home/wta/projects/huhu`，基线 `d1d694976d54458b71b15c634e034ab5ab9d8105`，待 Lead 验收和提交。
- 业务验收报告 — 交 Lead 写入 `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/evidences/07-http-lan-browser-capabilities.md`。

## 交付

- `@huhu/workbench` 公开 `randomUuidV4()`。可用时使用原生 `crypto.randomUUID()`。普通 HTTP 用 `getRandomValues` 填充 16 字节，再设置版本和变体位，保留 122 个随机位。普通 `createRequestId()` 在原生可用时返回原生 UUID，在普通 HTTP 返回 32 位十六进制。依 D06 校正，`createPlanIntentId()` 保留并调用共享函数，计划消费者和测试沿用原接口。已与基线对照核实 Automations、Notes、Tasks 的机械改名全部撤回。[工作台 ID](../../../../../../packages/workbench/src/engine-client/client.ts) · [计划意图入口](../../../../../../packages/workbench/src/state/automation-navigation.ts) · [RFC 9562 §5.4](https://www.rfc-editor.org/rfc/rfc9562.html#name-uuid-version-4)
- 固定收支的暂停或启用、创建草稿、删除三处使用共享函数。删除重试继续复用待确认意图。[Recurring.tsx](../../../../../../plugins/ledger/src/ui/Recurring.tsx)
- SSH 的快速连接、主机编辑内临时连接、高亮规则草稿、终端窗口交接和工作区窗口交接五处使用共享函数。既有桌面宿主限制及手工复制路径沿用。[QuickConnectionDialog.tsx](../../../../../../plugins/ssh/src/ui/QuickConnectionDialog.tsx) · [SshModule.tsx](../../../../../../plugins/ssh/src/ui/SshModule.tsx) · [TerminalHighlightSettings.tsx](../../../../../../plugins/ssh/src/ui/TerminalHighlightSettings.tsx) · [SshTerminalWindow.tsx](../../../../../../plugins/ssh/src/ui/SshTerminalWindow.tsx) · [WorkspaceRunView.tsx](../../../../../../plugins/ssh/src/ui/WorkspaceRunView.tsx)
- 执行 Modern Web Guidance 的 search 和 retrieve，搜索 `generate secure random UUID`、`use Web Crypto getRandomValues` 并取得 JavaScript 指南。UUID 细节依据 Web Crypto API 与 RFC 核对。Web 按 Baseline Widely available，桌面锁定 Electron 44.9.1 对应 Chromium 152.0.7977.167。[批次 JavaScript 指南记录](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-web-guidance.log) · [randomUUID](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/randomUUID) · [getRandomValues](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues) · [Electron 44.9.1](https://releases.electronjs.org/release/v44.9.1)

## 定向验证

修复前 SSH 组件用例点「添加高亮规则」复现 `crypto.randomUUID is not a function`，草稿回调调用次数为零，同文件 11 项通过、1 项失败。Lead 在相同基线从真实普通 LAN HTTP 独立复现固定收支打不开新建对话框、SSH 无法添加高亮规则，浏览器记录 `secure=false`、`randomUUID` 缺失、`getRandomValues` 可用。[SSH 修复前单测](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_workbench-motion.test.tsx.1796481816856138823.log) · [真实浏览器基线](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-before.log)

最终版本按下表逐文件执行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>`。五次均退出 0，共 86 项通过。首次账本试跑中，共享模拟账户 ID 影响了无关筛选用例，已把 UUID 账户限定在新增用例中。[账本首次试跑](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ledger_test_motion-adoption.test.tsx.1796481939117372474.log)

| 测试文件 | 通过 | 覆盖 |
| --- | ---: | --- |
| `packages/workbench/test/engine-client.test.ts` | 45 | 原生路径、非安全上下文的四种变体首位、计划意图入口、请求 ID 及重试幂等键。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench_test_engine-client.test.ts.1796482089476614230.log) |
| `plugins/ledger/test/motion-adoption.test.tsx` | 12 | 从实际组件打开固定收支表单，提交通过 UUID v4 校验的草稿和原修订号，看到创建反馈。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ledger_test_motion-adoption.test.tsx.1796482093009477778.log) |
| `plugins/ssh/test/workbench-motion.test.tsx` | 12 | 从实际高亮组件触发回调，收到 UUID v4 和原草稿字段，Engine 写入次数为零。既有 React/jsdom 告警同样出现在修复前。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_workbench-motion.test.tsx.1796482097451750110.log) |
| `plugins/tasks/test/task-reminder-plans.test.tsx` | 13 | 任务提醒沿用计划意图接口，复核写入和重试行为。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-reminder-plans.test.tsx.1796482102123253106.log) |
| `plugins/automations/test/motion-adoption.test.tsx` | 4 | 计划目录交互与状态观察保存的防重复提交行为。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_motion-adoption.test.tsx.1796482106595304635.log) |

`git diff --check` 通过。源码反查确认账本与 SSH 的目标回调有八处 `randomUuidV4()`。

## 未运行与交接

修复后真实 LAN 浏览器、桌面运行、E2E、类型检查、构建和全量套件由 Lead 验收。本轮测试使用 Vitest 与组件夹具。任务相关单测进程均已退出。

## Lead 验收

已核对 `9ffd51044ed8a8ea7bce7262309b3542c2a333bb` 的八处业务调用、D06 计划意图入口和五份定向结果。Linux Chromium 158 在真实 LAN HTTP 完成固定收支创建、启用与刷新，SSH 高亮设置保存后刷新也保留。四个受影响包逐包类型检查通过。已回收本 worker。[业务证据与截图](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/07-http-lan-browser-capabilities.md)
