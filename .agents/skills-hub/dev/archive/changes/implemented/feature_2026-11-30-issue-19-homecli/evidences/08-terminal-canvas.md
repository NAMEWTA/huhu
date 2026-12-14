# 08 在可恢复的分栏中操作同一真实终端验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/08-terminal-canvas.md)

## 实施记录

**实施完成，待 Lead 验收。** 代码提交 `29560d09fb17b69cce93ab03238b28b8e83da4f6`，复验修复提交 `9b561e0b5f6303720603e40cc118ee334d5f01a6`。工作分支 `wave/remote` 已包含 U01 的 `2febaf03`。

- 本机和目标工作区使用 U01 TabStrip。单行溢出、多行换行和批量关闭走生产标签栏。画布显示四向和中心落点，经过其他 Tab 可切换目标。一次拖放只提交一次布局 CAS，Escape、失焦和丢失 capture 丢弃预览。Alt + 方向键切换分栏，Alt + Shift + 方向键交换，按 Tab 恢复选中分栏。
- pane、多个 Tab 和 Space 共用一个关闭对话框和一份影响清单，列出真实地址及终止、保留运行或已结束。初始焦点为取消，取消返回触发控件。确认重新核对布局修订、进程代次、依随父进程结束的子终端及当前控制权。远端关闭只认可仍连接的控制 socket 所持凭据，观察者和受控 Task 原进程继续运行。
- settle 收起标签，收到新的需处理状态时恢复显示。park 和 keep 用 HC `terminal.keep` 处理原终端。本机从 Agents 选回原进程，远端用同一 Space 的收起列表放回原进程。远端布局 CAS 按 Vault、机器、Core 与 Space 区分。启动前检验布局版本和四向目标，投递后遇到冲突可刷新并以原请求重试放置。重试先核对原启动收据，复用同一 ID 提交不同程序会返回冲突。
- 公共 TerminalView 隐藏时停止键盘、粘贴和程序化输入，继续消费输出并推进 SSH ACK。重新可见后按当前容器和 DPR 拟合；保留缓存按 pane ID 复用原附着，淘汰后可按原身份重新附着。SSH 仍使用原输入、尺寸和输出确认协议。
- 上游固定提交和复用位置写入 [上游台账](../../../../../../../../docs/upstream/ledger.md)，依据 [herdr-app 标签与分栏](https://github.com/herdrdev/herdr-app/tree/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods)、[herdr-app 窗口生命周期](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/window.rs) 和 [HC OpenRPC](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json)。

### 已运行

Linux、Node 24.22.1。以下每行独立持有 `/home/wta/projects/huhu/temp/dev/verify.lock` 后运行，Vitest 一次一个文件。原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/08-terminal-canvas/`。

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/agent-cli/test/split-layout.test.ts` | 7 项通过，覆盖四向布局及同 Tab／跨 Tab 中心交换。 |
| `pnpm exec vitest run plugins/agent-cli/test/workspace-canvas.test.tsx` | 4 项通过，覆盖键盘空间导航及隐藏缓存保持 pane 身份。 |
| `pnpm exec vitest run plugins/agent-cli/test/workspace-lifecycle.test.ts` | 3 项通过，覆盖单次 CAS、当前子终端范围和控制权、原身份 park/keep。 |
| `pnpm exec vitest run plugins/agent-cli/test/tool-exposure.test.ts` | 12 项通过，覆盖 MCP 能力暴露及关闭入口。 |
| `pnpm exec vitest run plugins/agent-cli/test/target-workspaces.test.ts` | 4 项通过，另定向复验「远端分栏按原进程保留，观察者无法借用控制证明，批量关闭只提交一次」。验证停放前后 `box/t3` 的 PID、进程代次不变；同次关闭中只有当前控制者持有的 `box/t4` 结束，进程总创建数为 3。 |
| `pnpm exec vitest run plugins/agent-cli/test/hc-machines.test.ts`、`pnpm exec vitest run plugins/agent-cli/test/terminal-bridge.test.ts` | 机器夹具 5 项通过。加 `HUHU_TEST_HOMECLI_HC=$(command -v hc)` 后定向运行双本机官方 HC 0.1.22 的转发及重新附着用例，1 项通过。终端桥 2 项通过，远端中继断流后旧凭据失效。 |
| `pnpm exec vitest run apps/engine/test/agent-workspace.test.ts` | 4 项通过、3 项需官方 HC。加 `HUHU_AGENT_LAUNCH_TEST_BIN` 后定向运行「真实 Core 在旧分栏版本下既不会启动，也不会终止已收起的会话」，实测通过。 |
| `pnpm exec vitest run packages/ui/test/terminal-view.test.tsx` | 1 项通过，隐藏期丢弃输入、维持同一 socket 并对确切代次、字节位置回 ACK。 |
| `pnpm exec vitest run plugins/ssh/test/terminal-runtime.test.ts`、`pnpm exec vitest run plugins/ssh/test/workspace-device-layout.test.ts` | SSH 回归分别 5、11 项通过。 |
| `pnpm --filter @huhu/plugin-agent-cli run typecheck`、`pnpm --filter @huhu/ui run typecheck`、`pnpm --filter @huhu/engine run typecheck` | 均通过，0 错误。 |

### 待 Lead 验收

- [homecli-terminal-canvas.spec.ts](../../../../../../../../tests/e2e/agents/homecli-terminal-canvas.spec.ts) 的「#19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次」及「#19 08 批量关闭只弹一次，安全焦点和取消返回后可收起视图」。
- [homecli-machines.spec.ts](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts) 的「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」。远端工作区现从画布确认实际地址。
- [web-terminal-widgets.spec.ts](../../../../../../../../tests/e2e/workflows/web-terminal-widgets.spec.ts) 的「G7.2 同包 Web Agent 观察、接管并刷新原 shell 会话」及 [workbench-baseline.spec.ts](../../../../../../../../tests/e2e/workflows/workbench-baseline.spec.ts) 的「普通 Herdr 事件拆分中文与 emoji 时，工作区标签和输出仍准确」「U0 真实 PTY 分栏拖动后的末行与光标」「UX08 实际 PTY 随分栏、视口和字号同步，末行完整可见」「UX09 Space 树定位同一终端，标签按工作区分组且刷新保留布局」。
- [shell.spec.ts](../../../../../../../../tests/e2e/shell.spec.ts) 的「ACC-AG-04 Agent CLI：在 Space 里启动 shell，经 xterm 输入并看到输出；关闭视图后进程仍在，可重新打开」「ACC-AG-08：有运行中的会话，退出 HUHU 再打开同一 Vault，会话仍在运行并可重新连接」「Agent CLI 递归分栏在两个 Space 隔离，终端身份、比例和收起的会话在重开后保留」「Agent CLI 跨标签移动分栏与重排标签保留实际终端」「Agent CLI 的启动响应丢失后，用原请求找回原终端及目标分栏」「Agent CLI：shell 里 exit 之后，会话标记为已结束（带退出码），不再提供终端；其他会话不受影响」，以及 [acceptance.spec.ts](../../../../../../../../tests/e2e/workflows/acceptance.spec.ts) 的「W05-W06 Agent 入口随插件启停，最近活动在看板内筛选」「Agent CLI：Space 可以编辑（改名）与删除（只删配置，不动目录文件）」。
- 浏览器及 Electron 的真实 IME、长粘贴、备用屏幕、Ctrl-C、终端搜索、链接、缩放、DPR 与慢输出场景留给 Lead。真实远程 HC machine、SSH 主机及密钥、Windows/macOS 和 release 打包 **未验证（用户自测）**。

### 第三轮审查复验（task06）

修复提交 `873f9f3e75856995d434c7d1484abda6398ea1ac`。远端 park 在移除布局分栏前写入并复核 HC 恢复标记。布局 CAS 已接受但调用取消时，Agents 可以沿同一机器和 Core 核对原终端。标记随终端保留，以当前布局判断是否显示为已收起。放回后正式 pane 不会在已收起列表重复出现。

- Linux、Node 24.22.1，持共享验证锁运行 `pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts`，6 项通过。失败基线在 `doc.set` 已接受后取消，原收起列表为空。修复后同一注入点保留原进程，Agents 返回同一地址、状态和会话。放回再次核对原 PID、进程代次及 HC keep。
- `pnpm --filter @huhu/plugin-homecli run typecheck` 通过。日志目录为 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/08-terminal-canvas/review03/`，失败基线 `target-red.log`，复验 `target-verified.log` 和 `types-verified.log`。
- Lead 复跑 [homecli-terminal-canvas.spec.ts](../../../../../../../../tests/e2e/agents/homecli-terminal-canvas.spec.ts) 的「#19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次」及「#19 08 批量关闭只弹一次，安全焦点和取消返回后可收起视图」。真实远程 HC、SSH 主机及密钥、Windows/macOS 和 release 打包 **未验证（用户自测）**。

### 第六批 E2E 后续修复（2026-12-01）

实现提交 `b1868c5f`。修正 `e2e-6-22` 中机器夹具的远端启动调用。夹具先读取所选工作区的 `homecli.layout.get`，再提交当时的 `baseVersion` 与 `target: { kind: "tab" }`。已核对产品的 `TargetWorkspaceCanvas` 及双机候选调用也提供当前版本与明确落点。

Linux、Node 24.22.1 持共享锁运行 `target-workspaces.test.ts` 6 项、`workspace-canvas.test.tsx` 4 项通过，homecli 包级类型检查通过。Lead 复跑 [homecli-machines.spec.ts](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts) 的同路径双机、Agents 与搜索定位用例。整批指针见 [11 候选](11-candidate.md#第六批-e2e-后续修复2026-12-01)。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`split-layout.test.ts`、`workspace-canvas.test.tsx`、`workspace-lifecycle.test.ts`、`packages/ui/test/terminal-view.test.tsx` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/agents/homecli-terminal-canvas.spec.ts`（`c2-e2e-agents-1.log`）、`tests/e2e/workflows/web-terminal-widgets.spec.ts`（`c2-e2e-workflows-2.log`）、`tests/e2e/workflows/workbench-baseline.spec.ts`（`c2-e2e-workflows-2.log`）与 `u09c-7.log`（18/18）通过。Windows/macOS 缩放与 IME 为未验证（用户自测）。
