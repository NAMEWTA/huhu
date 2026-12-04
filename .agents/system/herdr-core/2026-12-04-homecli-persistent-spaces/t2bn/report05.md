# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report05.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

分支 `hc/int-fix` 提交 `b8782080cc21b6db503ea76ded737a3d651ab5ff`，父提交 `c6a97b99df8703ae7820eab4d111be31bd12ec02`。工作树干净。

### 回归原因与修改

| 回归 | 原因、处理与证据 |
| --- | --- |
| A10 · Escape 后文件辅助栏仍可见 | 产品缺陷。旧 trace 记录了点击 `empty/`、目录空态已出现和发送 Escape 的顺序，历史焦点和事件传播路径未采集。Electron 44.9.1 / Chromium 152 的隔离组件探针复现了失效路径，焦点位于 Shadow DOM 内的 `empty/`，退出动画让 Radix 保留已关闭的分支提示及文档捕获监听，监听将 Escape 标为 `defaultPrevented`。在 `HomecliModule.tsx` 用现有 `Hint` 给该提示加标识，在 `workbench-tools.css` 仅取消它的退出动画，移除 `WorkbenchPalette.tsx` 中上一轮的 `body` 失焦假设补丁。探针加载实际样式后，提示会立即卸载，Escape 能到达面板。单测核对打开的提示仍可先收起，焦点进入目录行后 Escape 关闭面板并回到 Files。A10 新增显式焦点断言。 |
| hc02 · 文件标题入口未出现选中文件预览 | 用例输入时序。旧 trace 实际为 **End → 鼠标 click**，不是 Enter。快照已列出 `readme.txt` 且滚动区到达尾部，文件未选中。Pierre 在滚动过程中暂时禁用列表的指针事件。探针在实际 Chromium 环境验证 End 后可从末尾通过 ArrowUp 聚焦 `readme.txt`，共享文件树单测验证 Enter 激活文件。`homecli-machines.spec.ts` 走完按键序列并分别断言焦点、选择和预览，保留往返滚动位置检查。 |
| shell · 授权仓库的新分支 | 用例抢在提交完成前读 Git。旧断言等待的主 Space 按钮提交前已处于选中态，无法证明异步操作完成。`WorkspaceWorktrees.tsx` 将本机目录作为 `dir`、分支作为 `branch.trim()` 提交，服务返回后才打开新检出并关闭工具。`shell.spec.ts` 等待 Git worktree 工具关闭，再读取真实分支并核对仍属原 Space。现有 CLI 和 HTTP MCP 用例用真实 Git 验证传入分支。 |
| shell · 关窗保存后重开 | 用例仍查旧空态文案。失败快照中原进程仍可接入，已显示 v5「视图已收起」。`shell.spec.ts` 断言该标题、零标签和「打开原终端」入口。 |
| shell · 启动响应丢失 | 用例使用旧「待核实」文案。失败快照已显示「启动结果待核对。可使用原请求找回终端。」。`shell.spec.ts` 同步 hc03 文案，继续核对重试复用了同一请求及目标分栏。 |
| shell · 临时 Core 收尾 | 三个用例原来已有 `finally`，但解除路由或关闭 Electron 一旦抛错，后续 `stopVaultCore` 会跳过，首次启动异常也可能在 `try` 之外。`shell.spec.ts` 共用 `closeHomecliFixture`，在嵌套 `finally` 中保证停止指定 Vault 的 Core，成功后才清除临时目录。关窗用例先释放拦截的回执，重开时继续使用同一 Vault。只读检查时本机只见持久 Core 的 serve/hold，旧残留已不在场，无法逐一归属。 |

行为依据为已确认原型 v5 固定版本的[空状态与「视图已收起」](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L178-L187)、[Escape 优先关闭可见提示](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L1073-L1082)、[文件面板工作树动作](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md#L116)及 [hc03 启动结果待核对](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/03-checkout-launch.md#L14)。

改动文件如下。

- 产品 — `plugins/homecli/src/ui/HomecliModule.tsx`、`plugins/homecli/src/ui/WorkbenchPalette.tsx`、`plugins/homecli/src/ui/workbench-tools.css`。
- 单测 — `plugins/homecli/test/workbench-motion.test.tsx`。
- E2E — `tests/e2e/agents/hc09-shared-file-tree.spec.ts`、`tests/e2e/agents/homecli-machines.spec.ts`、`tests/e2e/shell.spec.ts`。

### 已运行验证

按文件串行执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。运行日志与临时 Chromium 组件探针源文件在 [task05 附件目录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task05)。

| 文件 | 结果 |
| --- | --- |
| `plugins/homecli/test/workbench-motion.test.tsx` | 17 通过 · `workbench-motion.final.log` |
| `packages/ui/test/file-tree.test.tsx` | 6 通过 · `file-tree.final.log` |
| `plugins/homecli/test/tool-exposure.test.ts -t 'worktree 创建与打开只作用于授权仓库和真实候选目录'` | 2 通过，11 个未命中过滤 · `tool-exposure.log` |
| 临时 `plugins/homecli/test/escape-renderer-probe.test.ts` | 1 通过 · `escape-renderer-probe.final.log`。隔离 Electron 仅挂载 Radix 提示和 Pierre 树，验证焦点、Escape 与虚拟导航。探针已移至附件目录。 |

`git diff --check`、改动文件的 `oxfmt --check` 和改动 TS/TSX 文件的 `oxlint -c oxlint.json` 通过。按 Modern Web Guidance 核对了提示、键盘和焦点行为，并核对 Electron 捆绑 Chromium。

### Lead 重跑 E2E

- `tests/e2e/agents/hc09-shared-file-tree.spec.ts` · A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换
- `tests/e2e/agents/homecli-machines.spec.ts` · hc02 文件标题工作树入口保留所在检出和文件，创建、取消及移除都沿用原 Space
- `tests/e2e/shell.spec.ts` · Agent 文件面板按两个 Space 开文件，并从授权仓库建立和打开 worktree
- `tests/e2e/shell.spec.ts` · homecli 关窗等分栏保存回执，再打开看到已提交布局
- `tests/e2e/shell.spec.ts` · homecli 的启动响应丢失后，用原请求找回原终端及目标分栏

shell 运行前后核对私有 Core 数量及 Vault 归属，以确认失败清理路径也没有新增残留。

### 未运行的验证

E2E、整套测试、构建、打包、类型检查、全仓 lint、`pnpm knip` 和视觉截图均未运行。完整 Electron 应用的五条 E2E 和运行后的 Core 数量仍待 Lead 核对。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：整合回归修复通过。在 `b8782080` 上运行五个 homecli spec，34 项全部通过；shell、workbench-baseline、acceptance 的 homecli 相关用例 22 通过、1 跳过。[五 spec](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-03/summary.txt) · [shell 等](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-03b/summary.txt)。第二组运行后仍新增 3 个临时 Core（`/tmp/huhu-e2e-*`），已由 Lead 回收，收尾缺口转 task06。`hc/int-fix` 将在 t2bk、t2bm 下一任务开始时并入各自分支。
