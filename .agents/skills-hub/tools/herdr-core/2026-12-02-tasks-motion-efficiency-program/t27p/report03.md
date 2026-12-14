# Stage 1 · 动效模式与剪贴板 IPC 产品修复

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- terminal_address — `t27p`
- task — `task03.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/task03.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report03.md`
- 执行结果 — done，产品修复和对应单测已交回，实机复验待 Lead。
- 工作区 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency`，基线 `940b4fa8`。改动留在工作区。
- 业务验收报告 — Lead 在工作台交互动效的现有验收记录及阶段一整体验收记录中收取结果。

## 成果与证据

### 动效模式

Pass 4 的 `temp/dev/stage1-e2e-pass4/motion-perf.log` 观察到系统媒体查询未要求减少、页面有效属性却返回 system。旧 `theme.ts` 在应用 Vault 外观时把设置原值写入 `data-motion`，覆盖了旧 `MotionProvider` 的解析结果。旧 AppShell 同时给 React 固定传入 system，所以从设置页选择「减少动效」时，CSS 和 React 转场也可能分歧。

- `packages/ui/src/theme.ts:44` 统一解析设置与系统偏好。系统要求减少时三个设置都得到 reduced。系统未要求减少时，system 与 standard 得到 full，reduced 保持 reduced。
- `packages/ui/src/theme.ts:52`、`:87`、`:96` 由外观控制器同时发布 CSS 的有效属性和 React 策略，设置保存、首帧外观及系统媒体查询变化都走这条路径。 `data-motion-preference` 记录 Vault 原值，`data-motion` 只发布 full 或 reduced。
- `packages/ui/src/components/motion.tsx:28`、`:44` 订阅控制器的快照，移除 Provider 的 DOM 写入。 `packages/workbench/src/shell/AppShell.tsx:279` 使用当前 Vault 的动效设置。桌面和独立 Web 共用该外壳。
- `packages/ui/test/theme.test.ts:150` 覆盖两种系统偏好与三种设置，核对外观事件发布时 DOM 和策略一致。 `packages/workbench/test/app-shell-motion.test.tsx:137` 挂载真实 AppShell，验证设置即时切换、减少动效直达目标、完整动效返回 200ms 同级转场。
- `packages/ui/src/styles/base.css:10` 仍有已失去写入方的 `[data-motion="system"]` 规则。该 CSS 文件在本轮可写范围之外，交由 Lead 整合时清理。

### 剪贴板 IPC

旧 `huhu:copyText` 发起 Electron 异步写入后立即返回。写入拒绝无法通过 preload 的 `invoke` 传给 Safe，界面可能提前报告成功，清理时间也从写入确认前开始。Electron 44 的 `writeText` 与 `readText` 均返回 Promise。 [Electron 44 发布说明](https://www.electronjs.org/blog/electron-44-0)

- `apps/desktop/src/main/index.ts:689`、`:694` 将操作 Promise 返回给 IPC。写入完成后才启动清理计时，异步拒绝由已有 Safe 反馈路径显示。
- `apps/desktop/src/main/index.ts:700`、`:705` 将写入和到期检查串行化。到期后等待实际系统读回，仅在原值仍在且清理尚未失效时清除。一次拒绝不会阻塞后续请求。
- `apps/desktop/test/clipboard-ipc.test.ts:55` 捕获主进程注册的实际 handler，验证未写完时 IPC 仍在等待，成功后才计算 30 秒，到期等待异步读回。其余用例验证异步拒绝、重试、保留用户后来复制的值，以及旧读取和同值重复制的实际顺序。

## 定向验证

定向用例共 76 项通过。检查内存、cgroup 和磁盘，通过共享验证锁逐文件串行执行。改动文件的格式化和 `git diff --check` 通过。

```sh
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/theme.test.ts
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run apps/desktop/test/clipboard-ipc.test.ts
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/dialog-motion.test.tsx
```

依次通过 44、3、13、16 项。未新增工作树或派发 worker。

## 未运行的验证与 Lead 复验

本派发角色未运行 E2E、构建、打包、全仓类型检查、lint 和 knip。请用包含本轮产品修复的候选制品串行复验。

```sh
pnpm e2e tests/e2e/motion-perf.spec.ts -g 'mo11 交互动效首反馈 P95、慢帧占比与长任务预算'
env -u WAYLAND_DISPLAY -u WAYLAND_SOCKET XDG_SESSION_TYPE=x11 xvfb-run -a pnpm e2e tests/e2e/workflows/safe-tags.spec.ts -g '保险箱只复制所选第三个账号，剪贴板拒绝有反馈且锁定拦截迟到复制'
pnpm e2e tests/e2e/shell.spec.ts -g '03/04 转场：标签 200ms 双层交叉渐变，功能图标从各自实际中心展开，连续切换只留最后意图，减少动效直达终态'
pnpm e2e tests/e2e/shell.spec.ts -g '设置：编辑器页的开关真正生效.*外观的导航宽度与紧凑布局'
```

Shell 转场用例包含系统减少动效，设置用例覆盖外观更新路径。本轮新增 AppShell 单测直接切换了 Vault 的动效选择。Lead 的上一候选（`temp/dev/stage1-e2e-pass5/`）已通过 Safe 用例，并跑完 mo11 的两端采样。大 Vault 在部分长任务、慢帧和 Web 收件箱首反馈指标仍超出预算，属于待复验的性能结果。

## Modern Web Guidance

- **motion**。将 OS 减少动效与应用设置统一解析后再交给 CSS 和 React（“Always respect reduced motion preferences”）。
- **copy-button**。以异步写入结果决定桌面复制反馈及清理计时（“clipboard access can be denied: show the failure too”）。

## Lead 验收
