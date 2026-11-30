# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report05.md
- 业务验收报告 — [09 工作台工具](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/09-workbench-tools.md)
- 执行结果 — done

## 成果与运行指针

- #19 09 工作台提交 `cc5fd4bfb314aaf5862a10e5c2b6bb77a798dea1`，实施证据与复用台账 `b4363550e11f179709f2560079955ec07191fbcc`。按原型 `4a87fc9c` 使用本机与 HC 机器分组侧栏、可折叠 Agent 父子树、Peek 与按需历史、Files、Changes、Worktree。复用 08 的真实画布及已管理终端的正式分栏与 park。删除常驻历史栏、Spaces 标题操作组和虚线新建控件。
- Huhu 全局命令与模块命令接入搜索、历史、文件和变更。工作台命令带近期动作。Shell、Agent 高级参数、目标机 HC 模板、设备布局预设、侧栏和辅助栏开关及终端字体与主题均有入口。桌面文件拖放和图片粘贴要求原进程的输入租约，只插入目标机确认写入的路径，保留原终端代次且不附加回车。
- #19 04 第二轮 P1 修复 `daeddd671c3a673fc9d7aed07639dd6719a75c40`。移除预览绑定原目标、暂存数据与待删除文件字节，同一文件改写后旧确认失效。
- #19 05 第二轮修复合同 `839c37295439d98757c0d70f3507a8295cdb39de`，提供方 `c17ced56cdada9c59a85acd107d229e0a94bd732`。Codex、Claude 和 Pi 有界返回工具回执，并显式标记无法投影与超长内容。已回告 t240。t240 回报同合同已由消费端 `5052f119` 同步，10 项摄取测试及 Contracts 和 Notes 包级类型检查通过。
- #19 06 第二轮修复 `7ef3b5c622aa7a077fef23a6ec083a2925daec7e`。远端提交前取消释放原输入预留，重开后状态可核对为 `not_sent`。已进入原生提交的尝试仍以签名回执核对。三项补充业务记录提交 `dcee4d7a1ee9f1920be0e4ff0d01a24f74e74b30`。

### Linux 定向验证

以下命令均使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 与 `volta run --node 24.22.1`，每次一个文件或包。原件位于 [09-workbench-tools](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/09-workbench-tools/)。

| 参数 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/agent-cli/test/workbench-tools.test.ts` | 3 项通过，含实际 Engine 与 Git 仓库的限定提交。 |
| 同命令分别运行 `plugins/agent-cli/test/workspace-canvas.test.tsx`、`tool-exposure.test.ts`、`target-workspaces.test.ts` | 分别 4、12、4 项通过。初次目录回归揭示缺少能力描述符，补齐后 12 项全过。 |
| 同命令分别运行 `packages/ui/test/terminal-content.test.ts`、`terminal-paste.test.ts`、`terminal-view.test.tsx`，以及 `apps/desktop/test/settings-pages.test.ts` | 分别 5、3、2、8 项通过。 |
| 同命令分别运行 `plugins/agent-cli/test/history-evidence-window.test.ts`、`transcript.test.ts`、`remote-task-dispatch.test.ts` | 第二轮审查补充分别为 8、4、1 项通过。 |
| `pnpm --filter <包名> run typecheck` | `@huhu/plugin-agent-cli`、`@huhu/ui`、`@huhu/desktop` 和审查补充使用的 `@huhu/contracts` 均退出 0。 |

### Lead 待运行

- `tests/e2e/agents/homecli-machines.spec.ts`「#19 09 工作台在同路径双机查看文件，从 Agents 与搜索定位原终端」「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」。
- `tests/e2e/agents/homecli-workbench-tools.spec.ts`「#19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车」。

未运行 E2E、打包、截图与冻结版 herdr-app 的实机同态对照。候选的窗口缩放、DPR 与可视验收由 Lead 按票执行。物理远端、真实 SSH/密钥、Windows/macOS 与发布打包未验证（用户自测）。

## 阻碍与接续

现有已管理终端可保留到正式分栏并 park，原生子终端的 Peek 是只读观察。设备布局预设按 Space 保存一套几何。文件传输入口面向桌面控制者，支持普通文件和图片。工作台的业务验收记录列出实际支持范围。

## Lead 验收

清单：t244 task05.md → done（派发层面）。E2E 由 Lead 运行。后续：task06.md（#19 10）。
