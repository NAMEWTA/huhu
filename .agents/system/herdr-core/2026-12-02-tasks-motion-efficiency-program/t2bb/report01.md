# B04a/B07 观察计划递送派发回执

- 共享根 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- `terminal_address` 为 `t2bb`，当前 `task` 为 `task01.md`。
- 任务文件 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t2bb/task01.md`
- 回执文件 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t2bb/report01.md`
- 业务验收报告由 Lead 更新。
- 执行结果 `done`，等待 Lead 验收。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基准 `0ffc7eb47097d91ea474b355a5f39bd89c06c7ab`，修改留在工作树。

## 根因与运行证据

**用例的终端夹具过期。** F31 规格要求在没有页面的情况下，对持续等待达到阈值的会话递送计划效果。旧用例通过交互式 Shell 的一条 `printf` 上报 `blocked`，随后立即返回提示符。HC 0.1.22 会在根交互式 Shell 处于前台时清除已上报的状态。Home CLI 的状态订阅随即解除等待，`observeStatus` 在采样时返回 `running`，达不到持续等待 1 秒的条件。[F31 验收条款](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-11-24-issue-inventory/tasks/074-f31.md) · [HC 前台状态清理](/home/wta/projects/huhu/temp/sources/herdr-core-latest/crates/herdr-core/src/foreground.rs:175) · [会话观察](/home/wta/projects/huhu-program-work/plugins/homecli/src/engine/sessions.ts:1433) · [观察阈值](/home/wta/projects/huhu-program-work/plugins/automations/src/engine/observations.ts:333)

修复前用真实 `hc` 跑 B04a，初次等待断言和计划创建均通过。探针记录的所有采样都是 `running`。落盘计划为 `status: "running"`、`alerted: false`、`lastOccurrenceId: null`，递送目录尚未创建。临时 Vault 状态目录的 inode 和 `birthtimeNs` 均为正值，提醒归属所需的文件系统身份可用。[修复前日志](/home/wta/projects/huhu/temp/dev/t2bb-b04a.sM313n/before.log)

```text
[t2bb-probe] state-dir identity { ino: '14028277', birthtimeNs: '1796296971822560858' }
[t2bb-probe] observeStatus { targetMatches: true, status: 'running' }
[t2bb-probe] reminder-deliveries null
Caused by: AssertionError: expected [] to deeply equal [ ObjectContaining{…} ]
 Test Files  1 failed (1)
      Tests  1 failed | 52 skipped (53)
```

## 改动

- `apps/engine/test/engine.test.ts` 中的 B04a/B07 现在启动前台 `sh -c` 夹具。它上报 `blocked` 后等待显式输入，收到输入才上报 `working`，并保持会话存活。测试按会话 ID 查找等待状态，核对递送后仍是同一次等待，再解除等待。保留无页面递送、通知标题／模块／发生关联、同名任务及两种效果各一次的断言。诊断探针已撤掉。[修改入口](/home/wta/projects/huhu-program-work/apps/engine/test/engine.test.ts:939)

## 定向验证

在共享 `verify.lock` 下使用 Node 24.22.1、HC 0.1.22 运行 `pnpm exec vitest run apps/engine/test/engine.test.ts -t B04a`。同一文件的 `pnpm exec oxfmt apps/engine/test/engine.test.ts` 与 `pnpm exec oxlint -c oxlint.json apps/engine/test/engine.test.ts` 均退出 0。检查了本任务运行后的进程及临时 Vault，未发现残留。[修复后日志](/home/wta/projects/huhu/temp/dev/t2bb-b04a.sM313n/after.log)

```text
 ✓ Engine 启动与关闭 > B04a/B07：同一会话的等待状态继续显示，显式观察计划在无页面时递送  3945ms
 Test Files  1 passed (1)
      Tests  1 passed | 52 skipped (53)
```

### 未运行的验证

全量单测、E2E、构建、打包、全仓类型检查、全仓 lint、Knip。

## 阻碍与接续

当前无阻碍。

## Lead 验收

- 2026-12-03 Lead 复核 diff：夹具改为前台 `sh -c` 保持等待，断言未放宽（无页面递送、通知与任务各一次仍保留），根因与 HC 前台状态清理一致。清单标 `done`。
- 修复随候选 7 的修复提交合入，全量单测在候选 7 上复跑。worker 已回收。
