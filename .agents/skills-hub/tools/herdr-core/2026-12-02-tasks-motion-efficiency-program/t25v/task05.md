# Task 05：nx09（外部入口与实时刷新）+ 修复 t25y/report03.md 其余 6 项 Tasks 审查问题

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25v`（`codex-nx-core`）
- **派发单**：`task05.md`（承接 `task04.md` / `30d1eedc`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report05.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/09-external-entry.md`
- **参考审查报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report03.md`

## 目标与要求

### 一、nx09：从外部创建，在打开着的待办页继续处理（S4 实时刷新 + S6 + S7）
1. **CLI / MCP / Inbox / 规则模板外部入口对齐**：
   - 核对并完善 `huhu tasks create`、`huhu tasks list`、`huhu tasks status`（`apps/cli/src/main.ts`）以及 MCP 网关/能力描述符（`plugins/tasks/src/engine/index.ts`、`packages/kernel/src/server/mcp-http.ts`、`plugins/agent-guide/src/shared/guide-files.ts`）：
     - 支持 `--category next|today|completed|all`、`--folder <folderId|root>`、`--include-descendants`、`--prerequisite <id>`、`--start-at <iso>`、`--confirm-early-completion`，帮助文本与 Agent Guide 完整反映新分类与依赖入口；
     - 外部创建普通待办默认 `open` / `human`（运行 CLI 或 MCP 的调用者是 Agent 时，绝不自动把任务 `type` 变成 `agent`）；外部创建可派发 Agent 任务仍走既有 Agent 写能力与目标核验；
     - 严格禁止外部调用伪造 `origin`、回执或运行确认；未授权/隐藏能力/只读 Vault/未授权执行目标均拒绝且零副作用；
     - 支持写操作持久 `intentKey` 重试只产生一次；
     - 核对 Inbox 转任务（`plugins/inbox/src/engine/service.ts`）：保留 ef05 的 `readConvertedTaskId` 领域读口与 N5 幂等语义，支持可选 `folderId` 输入，重交对应原任务；规则模板按 `occurrence` 去重。
2. **工作台实时刷新与重连对账**（`packages/workbench/src/engine-client/query.ts` 及 Tasks 刷新消费点）：
   - CLI / MCP / Inbox / 自动化规则创建任务、更新分类或改依赖边后，同 Vault 打开着的 Tasks 页面经 `entity.changed` 与查询失效自动刷新前置、后续、列表和相关分类计数；
   - 刷新期间保留查询文字、折叠状态、选中项、滚动和未提交本地编辑；选中项被外部删除时关闭详情并给出可读原因；
   - 断线或漏事件重连后重读权威列表、图版本和原回执，绝不按重连事件到达顺序重放用户派发意图。
3. **E2E spec**：
   - 更新/补充 `tests/e2e/workflows/external-task-web.spec.ts` 中场景「CLI 与 MCP 创建的待办即时进入 Tasks」（**只写不跑 E2E**）。

### 二、修复 `t25y/report03.md` 中的其余 6 项 Tasks 审查问题（逐项补回归单测）
（注：report03 的 P1 #2 首发前重开复核已在 `30d1eedc` 落地，请确认其边界无遗漏。）
1. **[P1 #1 · T2 跨设备 Git 同步图环校验]**（`plugins/versioning/src/engine/sync.ts`、`apps/engine/src/boot.ts`、`plugins/tasks/src/engine/`）：
   - 在同步合并候选发布前，通过清晰的引擎/领域校验端口对合并后的工作树任务依赖图执行校验（检查环路与悬空/孤儿边）；若离线两份副本（甲加 A→B，乙加 B→A）合出环或孤儿边，拒绝静默发布，保留双方证据并转入既有冲突处理流程！补双副本同步合出环被拦截的回归单测。
2. **[P2 #3 · 只改分类不重命名物理文件]**（`plugins/tasks/src/engine/service.ts`、`packages/vault/src/semantic/repository.ts`）：
   - 当用户已自定义任务 Markdown 文件名且 `tasks.update`（或移动分类）未修改标题时，禁止按标题重算标准文件名并删旧写新；保留用户原物理文件路径，避免破坏指向原文件名的双链！补自定义文件名改 `folderId` 保持原路径单测。
3. **[P2 #4 · 严格校验真实日历日期与有效完成时刻]**（`packages/contracts/src/kinds/common.ts`、`task.ts`、`dto/task.ts`）：
   - 对 `due`（`YYYY-MM-DD`）和 `completedAt` / `startAt` / `availableAt`（ISO instant）做真实日历有效性校验（拒绝 `2026-99-99`、`2026-02-30`、`2026-99-99T12:00` 等无效日期/时刻）；写接口直接拒绝非法输入，已有异常文件进入文件问题路径不进入正常查询！补单测。
4. **[P2 #5 · 跨过 `startAt` 的迟到快照自动复核]**（`plugins/tasks/src/ui/useTaskToday.ts`、`TasksModule.tsx`）：
   - 当 UI 收到任务列表快照时，若包含 `readiness === "waiting"` 且其 `startAt` 已 `<= Date.now()`（请求发出在 `startAt` 之前、响应晚到在之后），立即调度一次权威重读（带防抖/防循环上限），绝不让该任务卡死在等待态！补单测。
5. **[规范 #1 · 拒绝 v3 文件中已退役的 `reminders` 属性]**（`packages/contracts/src/kinds/task.ts`）：
   - 在 schema 3 文件校验中明确拒绝已退役的 `reminders` 字段（与 `project` 一样进入 `INVALID_SCHEMA` 文件问题并保留用户原字节，绝不经 `looseObject` 静默留存）。补单测。
6. **[规范 #2 · 分类色板符合 `check-ui-colors` 守护]**（`plugins/tasks/src/shared/folder-look.ts`、`TaskFolderEditor.tsx`、`scripts/check-ui-colors.mjs`）：
   - `TaskFolderEditor.tsx` 不再硬编码 `#2071f3`，统一引用 `folder-look.ts` 导出的默认色常量；在 `scripts/check-ui-colors.mjs` 为数据型色板文件 `plugins/tasks/src/shared/folder-look.ts` 登记精确白名单例外，并运行 `node scripts/check-ui-colors.mjs` 确认 0 报错通过！

## 硬性约束
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后在 `feat/wave-tasks` 分支提交干净的 commit（可拆 1–2 个清晰 commit）。
- 不修改 `.agents/dev/changes/` 验收报告；绝不自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report05.md`，逐项列出 `nx09` 改动、6 项审查修复与回归测试、`check-ui-colors.mjs` 输出、单包 typecheck 结果及未运行 E2E 用例名。
