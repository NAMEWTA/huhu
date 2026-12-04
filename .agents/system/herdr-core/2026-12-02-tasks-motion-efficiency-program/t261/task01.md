# Task 01：独立只读 Diff 审查 — nx07 + nx06 后端 + nx09 与 6 项审查修复

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t261`（`codex-review-p1b`，独立只读审查者）
- **派发单**：`task01.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report01.md`
- **审查对象**：主检出 `/home/wta/projects/huhu`，固定提交范围 `e0602f56..6a5e6ebd`（包含 `30d1eedc` nx07+nx06-BE 与 `6a5e6ebd` nx09+6 项审查修复；请严格用 `git diff e0602f56..6a5e6ebd` 和 `git show` 只读审查固定提交！）

## 审查方法（完全只读，禁止修改任何文件）
按 `.agents/skills/dev-review/SKILL.md` 执行**规格符合性**与**项目规范**两轴审查：
1. 对照权威文档：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（S2 复制/删除、S4 批量/实时刷新、S5 派发与准入点、S6 外部入口、S7 一致性与边界）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/06-folders-and-batch.md`、`07-dispatch-admission.md`、`09-external-entry.md`
   - `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（B7 不变量 T2/T3）
   - `.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report03.md`（确认原 7 项 Tasks 问题均已真正闭合无回归）
2. 重点排查：
   - **T3 三道派发准入**：预览、发生冻结、首发前（含本机 HomeCLI 写入回调与远端提交前）是否真正防住前置重开、关闭、`startAt` 未来、配置失效与恢复冻结；`allowEarly` 是否绝不越过前置或 `startAt`；人工与扫描并发争领、同 `dispatchId` 幂等、重启对账；
   - **nx06 后端**：`tasks.folders.copy`（新 ID、重置 `open`/`inputRevision=1`、只保留副本内边、不复制旧评论/运行/凭证/授权/计划、重名递增）；`tasks.folders.delete` / `tasks.batch.delete` / `tasks.deletions.resume`（仅按 `removed` 清边、恢复冻结、跨边无孤儿边、冲突/拒收保留原链路）；`tasks.batch.chain` 预检成环整组拒绝零写入、`tasks.batch.setStatus` 含等待项预检；
   - **nx09**：CLI/MCP 普通创建维持 `open`/`human`、禁止伪造 `origin`/回执、持久 `intentKey` 重放、Inbox 转任务保留 `readConvertedTaskId` 与 `folderId`、工作台事件失效与断线重连不重放派发意图；
   - **原 6 项修复闭合度**：跨设备 Git 同步图环校验、自定义文件名改 `folderId` 不重命名、严格日历与时间校验、迟到 `startAt` 复核、拒绝 `reminders`、色板白名单。
3. 区分 **P0/P1/P2 必须修复**、**规则违反**、**非阻塞优化建议**、**待真实运行验证项**；若无须修复项则明确写 `LGTM`。

## 硬性约束
- **完全只读**：不修改任何仓库文件，不跑写入性命令，不派发子 Agent。
- 完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report01.md`。
