# Task: Stage 1 Pass 4 —— Tasks 派发、转任务、命令面板与流程用例收口

- **工作树**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`，基线 `f66bd24a`）。另一名 worker 在同一工作树并行修改不相交的文件，**不得 commit、stash、reset、checkout 或格式化可写范围以外的文件**；改动留在工作区，由 Lead 统一提交。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report01.md`
- **失败原件**：`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass3/*.log` 与 `*.context.md`（Pass 3 在真实 Linux Electron 44.9.1 与独立 Web 下的输出和 DOM 快照）。
- **硬约束**：
  1. 未发布阶段不做兼容（根 `AGENTS.md`），直接替换旧实现，删除被替代的代码。
  2. 修改 HTML/CSS/客户端 TS 前，先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search/retrieve。
  3. 不得通过放宽、删除或跳过断言让用例变绿。用例与已确认规格/原型（`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/`）一致时修产品；用例自身选择器或时序错误时修用例，并在报告写明依据。
  4. 每次只跑 1 个受影响的 Vitest 文件，且必须串行加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`。禁止运行 E2E、构建、打包、全仓 typecheck、lint、knip。需要 E2E 复现时把精确命令写进报告，由 Lead 运行。
  5. 不派发其他 agent，不改 `.agents/`（报告除外）。
- **交付**：报告写明每项的根因（含文件:行号证据）、改动文件、定向单测命令与结果、需 Lead 复验的 E2E 用例（`pnpm e2e <spec> -g '<用例名>'`）。报告写完后在终端输出一行 `DONE t27p`。

- **可写范围**：`plugins/tasks/**`、`plugins/homecli/**`、`plugins/inbox/src/engine/**`、`plugins/inbox/src/index.ts`、`plugins/safe/**`、`packages/contracts/**`、`packages/workbench/src/command-palette/**`、`packages/workbench/src/state/**`、`apps/desktop/src/renderer/**`、`tests/e2e/helpers/**`、`tests/e2e/motion-perf.spec.ts`、`tests/e2e/perf.spec.ts`、`tests/e2e/workflows/{acceptance,task-journey,automation-center,tasks-layout,safe-tags}.spec.ts`。

## 待修项

1. **`tests/e2e/motion-perf.spec.ts:313`（mo11）**：`ReferenceError: treeItem is not defined`，从 `perf.spec.ts` 拆出时漏了 helper 导入。补齐并检查该文件其他漏导入。
2. **`tests/e2e/workflows/acceptance.spec.ts:818`（首页看板）**：`.hu-dashboard-drop-preview, .hu-dashboard-grid .placeholder-resizing` 的 `.first()` 命中了 RGL 隐藏的 `.placeholder-resizing`，应只取可见的 `.hu-dashboard-drop-preview`。
3. **`tests/e2e/workflows/task-journey.spec.ts:2029`（nx10 CLI 创建到派发回执与人工完成）与 `automation-center.spec.ts:944`（任务解锁至自动派发仅受理一次）**：两条都用固定 Codex 0.170.0（`HUHU_CODEX_DISPATCH_BIN`），启动正常但 45s 等不到结果；而 `shell.spec.ts:3268` 用同一二进制 12s 通过。上一轮已发现派发返回「此 Agent 或会话目标不支持受控派遣」/ `target_unsupported`。查 `plugins/tasks/src/engine/dispatch.ts`、`plugins/homecli/src/engine/dispatch.ts`、`codex-dispatch.ts`、`tests/e2e/helpers/task-codex.ts`：任务的执行目标（spaceId / provider / target.mode）如何映射到受控派遣准入，为何这两条用例的目标被判不支持；修正真实缺陷（产品或夹具），保持 nx 规格中的派发准入规则。
4. **`tests/e2e/workflows/acceptance.spec.ts:1536`（工作流 W-A）**：`inbox.convert` 以 `fields: { title, body, type: "agent", execution: { spaceId, provider: "codex", target: { mode: "new" } } }` 调用时抛 `INTERNAL 发生未预期错误`。查 `plugins/inbox/src/engine/` 与 `tasks.create` 的 v3 输入契约，修掉未预期错误（契约不接受的输入应是明确的校验错误，合法输入应成功）。
5. **`tests/e2e/workflows/acceptance.spec.ts:2094`（命令面板：桌面和 Web 按命中身份打开任务）**：点击命中后 `task-detail` 里找不到标题「定位任务甲」。查 `CommandPalette.tsx`、`state/open-request.ts`、`TasksModule.tsx` 的 `tasks.read` 兜底与选中流程；需要 DOM 快照时在报告里写出精确 E2E 命令请 Lead 跑。
6. **`tests/e2e/workflows/tasks-layout.spec.ts:189`（分类轨道与关系图共用依赖）**：图已可见，但 `performance.getEntriesByType("resource")` 里没有 `TaskGraphView-*.js`。查是否资源计时缓冲（默认 250 条）被 `/api/v1/call` 占满，或 chunk 名/加载方式变了；用可靠方式断言关系图 chunk 按需加载（B8），不要删掉懒加载断言。
7. **`tests/e2e/workflows/tasks-layout.spec.ts:345`（U04 1280×800 125%）**：100% 通过，125% 时 `trigger.press("Enter")` 后编辑器未打开、`name.fill` 超时。见 `tasks-layout-2.context.md`。
8. **`tests/e2e/workflows/safe-tags.spec.ts:269`（保险箱只复制所选第三个账号）**：`safe.lock` 之后 `clipboard.readText() === sentinel` 为 false。查 `plugins/safe/`：若锁定会主动清空剪贴板（这是规格要求的安全行为），按规格修正用例断言；若是迟到的复制写入了剪贴板，修产品。
