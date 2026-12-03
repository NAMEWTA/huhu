# Stage 1 Pass 4 · Tasks 与流程用例

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- terminal_address — `t27p`
- task — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report01.md`
- 业务验收报告 — 关联 Tasks NextTodo 和工作台交互动效现有同名验收报告，Lead 收取后回填
- 执行结果 — done，工作树改动交回，实机复验待 Lead。命令面板和系统剪贴板的 Pass 3 原因仍待补证。
- 工作区 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency`，基线 `f66bd24a`。改动留在工作区，供 Lead 统一提交。
- 失败证据 — 工作区 `temp/dev/stage1-e2e-pass3/` 下的日志及快照。

## 成果与运行指针

1. **mo11**。 `motion-perf.log` 报未定义的 `treeItem`。拆分后的共享图片旅程在 `tests/e2e/motion-perf.spec.ts:100` 调用它，`tests/e2e/perf.spec.ts:17` 已从树定位器模块导入。 `motion-perf.spec.ts:8` 补上同一 helper。逐段核对拆出的旅程和采样入口，未见其他漏导入。
2. **首页拖动与缩放**。 `acceptance-fixes.log` 显示缩放时联合选择器首个匹配项是隐藏的 RGL placeholder。 `packages/workbench/src/home/DashboardGrid.tsx:195` 为拖动与缩放共用预览回调，`:212` 渲染应用预览，`packages/workbench/src/home/dashboard.css:275` 在预览生效时隐藏 RGL placeholder。 `tests/e2e/workflows/acceptance.spec.ts:804` 直接定位应用预览，保留显示、消失、位置及尺寸断言。
3. **NX10 与自动解锁派发**。 `automation-nx08.context.md:163` 记录不支持受控派遣。两条用例给真实 Space、`codex` 和 `new`，Tasks 根据三者在 `plugins/tasks/src/engine/agent-dispatch-executor.ts:119`、`:136` 查询并匹配 HomeCLI 目标。共享夹具把进程 `CODEX_HOME` 和 `HUHU_CODEX_DISPATCH_HOME` 指向同一目录。HomeCLI 在 `plugins/homecli/src/engine/codex-dispatch.ts:199`、`:215` 明确拒绝重叠目录，`:241` 因此拒绝受控配置。预检在 `plugins/homecli/src/engine/dispatch.ts:96` 映射为 `provider_acceptance_unavailable`，Tasks 在 `plugins/tasks/src/engine/agent-dispatch-executor.ts:145`、`dispatch.ts:1437` 映射为 `target_unsupported`。通过的 Shell 夹具已使用独立的普通与受控目录（`tests/e2e/shell.spec.ts:3275`、`:3294`）。 `tests/e2e/helpers/task-codex.ts:72`、`:87`、`:104` 为夹具分开两种目录。工作区配置仍可查询受控历史，固定二进制、准入和仅受理一次的断言原样。
4. **W-A 收件转任务**。 `plugins/inbox/src/engine/index.ts:131` 以 Inbox 插件身份调用 v3 `tasks.create`，原判断把受信 Inbox 来路拦在外部普通写入权限外。Engine 插件转调以带 `code` 的普通 Error 传播拒绝（`apps/engine/src/boot.ts:246`），Inbox 回滚后直接抛给只识别 HuhuError 的网关（`packages/kernel/src/dispatcher.ts:548`），故返回 `INTERNAL`。 `plugins/inbox/src/engine/index.ts:178` 在保留原调用身份的入口限制 Agent 字段。 `plugins/tasks/src/engine/index.ts:1170` 仅对具备两项转换标识的内置 Inbox 通路接受 Agent 转换，并继续核验已配置目标和 profile。 `plugins/inbox/src/engine/service.ts:139` 确认无目标并撤回转换后，把已知拒绝转换为 HuhuError。 `plugins/tasks/test/persistence-http.test.ts:1531` 覆盖合法转换读回、重交、错误目标、外部代建拒绝及零落盘。
5. **命令面板命中任务**。Pass 3 只有标题定位失败栈，所附 `acceptance-fixes.context.md` 是看板快照。核对了 `packages/workbench/src/command-palette/CommandPalette.tsx:172` 到 `apps/desktop/src/renderer/workbench.tsx:86` 的命中 ID、`packages/workbench/src/state/open-request.ts:54` 的挂载前排队，及 `plugins/tasks/src/ui/TasksModule.tsx:135`、`:149` 的消费、`tasks.read` 和选中。定向测试通过。本仓 Playwright 的角色名称计算也能从当前可编辑标题的简化 DOM 取到「定位任务甲」。实际失败当帧的面板、任务 ID 和标题状态仍缺证据。 `plugins/tasks/src/ui/TaskDetail.tsx:234` 暴露详情的任务 ID。 `tests/e2e/workflows/acceptance.spec.ts:2078` 依次断言活动模块、详情任务 ID 与可见标题，失败时附上桌面或 Web 活动页面 ARIA 快照。
6. **B8 关系图按需加载**。 `tasks-layout-2.log` 中图已可见，按内容扫描产物也发现图 JS 与 CSS。原断言仅读打开后的有限 Resource Timing 缓冲，失败输出列出多个 `/api/v1/call`。原件没记录条目总数，缓冲溢出仍待实机核实。动态导入见 `plugins/tasks/src/ui/TaskFolderViews.tsx:90`。 `tests/e2e/workflows/tasks-layout.spec.ts:111` 在页面刷新前注册资源观察器，累积同来源 JS 和 CSS 路径，读取时并入待投递记录。保留打开前缺席、打开后出现、Worker 启动、实际布局及请求失败检测。 [Resource Timing](https://www.w3.org/TR/resource-timing/)
7. **U04 125% 第二次键盘创建**。 `tasks-layout-2.context.md` 确认第一次键盘创建已保存，第二次进入失败。保存后会选中新任务（`plugins/tasks/src/ui/TasksModule.tsx:862`），此时堆叠详情覆盖列表，列表的新增按钮处在 `packages/ui/src/components/MasterDetailPane.tsx:261` 所设的 inert 容器下。 `tests/e2e/workflows/tasks-layout.spec.ts:358` 先确认首个保存打开对应详情。125% 时用 Enter 激活返回按钮并确认堆叠关闭，再从新增按钮键盘打开 Agent 表单，继续检查焦点、可访问校验、两栏、视口和持久化。
8. **Safe 迟到复制**。 `safe-copy.log` 只记录哨兵比较失败，总用时约 4.5 秒。锁定事件取消会话信号（`plugins/safe/src/ui/PersonalWorkspace.tsx:89`、`:113`），复制在调用宿主前检查信号（`:650`、`:663`）。宿主只在 30 秒到期且剪贴板仍是原密码时清理（`apps/desktop/src/main/index.ts:687`）。原证据不足以确定实际写入者。 `plugins/safe/test/personal-workspace.test.tsx:359` 放行忽略取消的迟到响应，验证手动锁定后桌面写入次数为零。 `tests/e2e/workflows/safe-tags.spec.ts:241` 在拒写检查后设置哨兵，核验锁后放行前、放行后的系统内容，并记录应用进程的写入与清除次数。真实粘贴第三账号合成密码和拒写反馈的检查仍在。Linux 用独立 X11 显示复验，避免宿主剪贴板参与。

## 定向验证

检查了内存、cgroup 和卷空间。各次验证通过共享锁串行执行。

```sh
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/persistence-http.test.ts -t '工作台转 Agent 任务保留收件来源，拒绝无效目标和外部代建'
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/persistence-http.test.ts -t '工作台转 Agent 任务|UX06 / TW8|命令行分别授权 Agent 任务创建'
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/safe/test/personal-workspace.test.tsx
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/command-palette-search.test.tsx
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/inbox/test/service.test.ts
```

- 修复前新增 HTTP 回归失败，外部调用预期 `PERMISSION_DENIED`，实际为 `INTERNAL`。修复后的最终 HTTP 定向复跑通过 3 项，按名称过滤 69 项。
- Safe 14 项、Tasks 模块 45 项、命令面板 10 项、Inbox 服务 13 项通过。定向通过合计 85 项。
- 只对本任务的改动文件运行格式化及 `git diff --check`，通过。未新增工作树或启动 worker，未留下本任务验证进程。

## 未运行的验证与 Lead 复验

按派发边界未运行 E2E、构建、打包、全仓类型检查、lint、knip。以下用例使用合并候选产物串行运行。第 3 至第 5 条沿用 Pass 3 的固定 Codex 0.170.0 白名单二进制，环境需包含 `HUHU_CODEX_DISPATCH_BIN` 与 `HUHU_HOMECLI_HC_BIN`。

```sh
pnpm e2e tests/e2e/motion-perf.spec.ts -g 'mo11 交互动效首反馈 P95、慢帧占比与长任务预算'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g '首页看板：宽屏拖动与缩放预览保持草稿，退出拖动恢复原位置'
pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '^CLI 创建到派发回执与人工完成$'
pnpm e2e tests/e2e/workflows/automation-center.spec.ts -g '^任务解锁至自动派发仅受理一次$'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g '工作流 W-A：收件箱想法进入 Agent 任务后，自动化在任务详情留下同一笔受控派遣'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g '命令面板：桌面和 Web 按命中身份打开任务、收件项与带井号的笔记' --trace retain-on-failure
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g '^分类轨道与关系图共用依赖$'
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'U04 1280×800 (100|125)% 个人待办和 Agent 双栏键盘创建'
env -u WAYLAND_DISPLAY -u WAYLAND_SOCKET XDG_SESSION_TYPE=x11 xvfb-run -a pnpm e2e tests/e2e/workflows/safe-tags.spec.ts -g '保险箱只复制所选第三个账号，剪贴板拒绝有反馈且锁定拦截迟到复制'
```

命令面板如仍失败，请保留 ARIA 附件和 trace，确认是否已导航，以及详情的身份和可见状态。保险箱如仍失败，请保留哨兵前后比较与应用写入次数，用于定位系统剪贴板变化的来源。

## Modern Web Guidance

我执行了资源时序、动态脚本加载及键盘焦点的 search/retrieve。保留关系图点击后的动态导入，并用实时资源观察核对拆包（`performance` 的 “Split routes or heavy UI libraries using standard `import()` specifications”）。125% 的测试沿现有返回按钮完成键盘导航（`accessibility` 的 “Manage focus correctly to and from updated content”）。

## Lead 验收
