# Stage 1 Pass 5 · t27p 四项复验

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- terminal_address — `t27p`
- task — `task02.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/task02.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report02.md`
- 执行结果 — done，四条 E2E 用例的范围内改动交回，完整实机结果待 Lead。两项产品代码调整需要扩展可写范围。
- 工作区 — `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `90ef435e`。改动留在工作区。
- 原件 — 工作区 `temp/dev/stage1-e2e-pass4/`。

## 根因、改动与证据

1. **mo11 动效状态**。 `motion-perf.log` 在小 Vault Electron 的预热后首次测量前失败，系统媒体查询为 false，根属性却是 system。规格 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md:19` 规定系统减少动效优先。 `packages/ui/src/components/motion.tsx:54`、`:67` 将 system 加上不减少动效解析为 full。 `packages/ui/src/theme.ts:41` 随后可将同一个 DOM 属性写回未解析的设置值。直接选「完整动效」也会遇到这个冲突，因为设置值是 standard。 `tests/e2e/motion-perf.spec.ts:309` 先固定浅色，再让媒体查询从实际初始值翻转，并等待工作台应用目标模式。正常采样严格检查 full，减少动效采样严格检查 reduced。所有性能预算、次数和终态比较保留。已逐段检查其余旅程，原件的小 Vault Electron 完成了全部五个预热旅程。计时、大 Vault 与独立 Web 仍需复验。产品中属性双写及 `packages/workbench/src/shell/AppShell.tsx:279` 固定传 system 的问题需另行授权处理。
2. **命令面板**。 `r/acc-palette/**/error-context.md` 的失败 DOM 显示知识库的「记忆 → 检索」已打开。trace 中点击的是「选项内含完整查询词」这个定位器。 `packages/workbench/src/command-palette/CommandPalette.tsx:235`、`:236` 在异步索引命中返回前就提供「在知识库检索」，提示文字正好是输入的查询。 `:357` 用 strong 呈现标题，`:358` 用 small 呈现提示。原选择器会先匹配提示，执行了正确的知识库搜索动作。真实 task kind 的路由仍在 `apps/desktop/src/renderer/workbench.tsx:85`、`:86` 按 ID 去 Tasks。 `tests/e2e/workflows/acceptance.spec.ts:2090` 仅匹配选项的标题。桌面与 Web 均继续检查活动模块、任务 ID 和可见标题。
3. **B8 关系图懒加载**。 `tl-graph.log` 在图已经显示时仍只观测到四个初始资源。实际候选的初始 HTML、modulepreload 与静态 import 闭包共 24 个资产，均无 `TaskGraphView-BAGizimQ.js` 和 `TaskGraphView-b8TCO2xi.css`。构建入口在 React lazy 内动态 import 该 JS，`plugins/tasks/src/ui/TaskFolderViews.tsx:90` 是源入口。 `apps/desktop/src/main/index.ts:323`、`:333` 通过 `huhu-app` 协议和 `net.fetch(file:)` 提供桌面资源。 `tests/e2e/workflows/tasks-layout.spec.ts:113` 在主进程包住真实 `net.fetch`，清缓存后刷新，保留真实请求和响应。先检查已看到入口 HTML、未请求图 JS 或 CSS，打开后要求两者均成功，并保留 Worker 启动、返回布局和请求失败断言。 [Electron 协议文档](https://www.electronjs.org/docs/latest/api/protocol)
4. **Safe 系统剪贴板**。 `safe-copy.log` 与 `safe-copy-host.log` 都在发起延迟复制和锁定前失败。固定 Electron 44.9.1 的安装类型 `apps/desktop/node_modules/electron/electron.d.ts:7380`、`:7390` 表明读写均返回 Promise。原夹具比较的是 Promise 和字符串，等待或切换宿主显示都无法改变比较结果。 `tests/e2e/workflows/safe-tags.spec.ts:209`、`:242`、`:262` 等待系统读写和恢复，记录写入的包装也继续返回实际 Promise。真实粘贴第三账号、拒写反馈、锁前与锁后读回以及零迟到写入仍受检查。另发现 `apps/desktop/src/main/index.ts:688`、`:691` 的复制 IPC 没有等待系统异步写入，可能早报成功和丢失异步拒绝。这不是 Pass 4 哨兵比较失败的来源，修产品需单独授权该文件。 [Electron 44 发布说明](https://www.electronjs.org/blog/electron-44-0)

## 定向验证

检查内存、各级 cgroup 和磁盘后，通过共享锁串行执行。共 63 项通过。

```sh
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/command-palette-search.test.tsx
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/task-graph-view.test.tsx
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/safe/test/personal-workspace.test.tsx
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/dialog-motion.test.tsx
```

命令面板 10 项、关系图 23 项、Safe 14 项、对话框动效 16 项。四份用例文件的格式化及 `git diff --check` 通过。未启动其他 worker 或新增检出。

## 未运行的验证与 Lead 复验

按约定未运行 E2E、构建、打包、全仓类型检查、lint 和 knip。以下命令待 Lead 在候选制品上运行。

```sh
pnpm e2e tests/e2e/motion-perf.spec.ts -g 'mo11 交互动效首反馈 P95、慢帧占比与长任务预算'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g '命令面板：桌面和 Web 按命中身份打开任务、收件项与带井号的笔记'
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g '^分类轨道与关系图共用依赖$'
env -u WAYLAND_DISPLAY -u WAYLAND_SOCKET XDG_SESSION_TYPE=x11 xvfb-run -a pnpm e2e tests/e2e/workflows/safe-tags.spec.ts -g '保险箱只复制所选第三个账号，剪贴板拒绝有反馈且锁定拦截迟到复制'
```

## 阻碍与接续

动效产品调整涉及 `packages/ui/src/theme.ts`、`packages/ui/src/components/motion.tsx` 和 `packages/workbench/src/shell/AppShell.tsx`。剪贴板产品调整涉及 `apps/desktop/src/main/index.ts`。这些文件超出 task02 的显式可写范围，已发出授权请求，回执发布时尚未收到授权。现有严格断言继续在 E2E 验收。

## Modern Web Guidance

- **motion**。保留系统减少动效优先，测试在媒体查询和应用状态都已更新后才采样（“Always respect reduced motion preferences”）。
- **performance**。沿用关系图动态导入，在实际资源请求端验证加载时机（“Split routes or heavy UI libraries using standard import() specifications”）。
- **copy-button**。夹具按异步剪贴板接口等待成功和拒写流程，同时验证可见反馈（“clipboard access can be denied: show the failure too”）。

## Lead 验收
