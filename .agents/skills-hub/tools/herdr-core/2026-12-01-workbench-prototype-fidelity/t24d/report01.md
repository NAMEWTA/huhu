# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity
- terminal_address — t24d
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24d/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24d/report01.md
- 业务验收报告 — 由 Lead 整合验收后更新 #19 各票
- 执行结果 — done

## 成果与运行指针

- `wave2/homecli` 提交 `ef4a71d03fd693dd5552ea765a79247e23772495`，改动 56 个文件。工作树干净，提交通过 `git diff HEAD^ HEAD --check`。
- homecli 默认连接宿主全局 HC。按 `HC_SOCKET`、TOML、系统运行目录的优先级解析端点，沿用宿主 CLI 环境。共享 Core 的自动清理只断开客户端。设置页可显式调用 HC 的会话保留式重启。工作区文档使用 32 字符以内的 Vault 命名空间。Vitest、Playwright worker 和 E2E 启动助手启用隔离。执行前后宿主 Core ID 均为 `bf341a064d4a7cf3ad684180ce76bddb`，服务版本 `0.1.22`，PID `637683`。
- 侧栏按机器组织 Spaces，提供 Git 分支、上下游差异、worktree 缩进、状态说明和浮动操作菜单。实时 Agents 支持分组、远端地址、父子树、状态、Peek 和保留到分栏。外部 HC 终端以观察视图保留，避免向已有终端发送输入或关闭它。
- 本机和远端共用 Pane 渲染与 `TabStrip`。主区使用紧凑的 Pane 标题栏、拖动落点、单行状态栏和 Files／Changes／历史工具组。启动器修复搜索、单选与提示词样式。Codex 模型与推理档位按本机模型目录更新。
- 右侧历史按当前 Space 的机器和已验证目录切换。Claude Code、Codex、Pi、Antigravity 四个提供方支持预览及在原目录启动。Antigravity 本机以 SQLite 只读查询为首选，结合历史索引和 transcript，远端通过目标机 JSONL 索引及 transcript 读取。AGY 恢复使用本机帮助确认的 `--conversation`。远端恢复的终端会绑定到当前 Space 的新标签。
- 智能体设置加入机器管理表和运行时详情，展示二进制与服务版本、协议、来源、连接与保活状态。

### 参考

- 对照 #19 确认原型指纹 `4a87fc9cea86dab9e33034a9a3183e76d6326e8234579dec009cb145f50fc1cd`、规格 §4 和上游侧栏、Agents、Pane 与状态栏。 [herdr-app 固定源码](https://github.com/herdrdev/herdr-app/tree/0ac92e4e9d5dea2097375c26e6a0cb194a75c2f0/defaults/mods)
- 对照 Core 的端点规则和 Windows／Unix 平台约定。 [herdr-core 固定源码](https://github.com/herdrdev/herdr-core/tree/ce81486e3d4032405060bb823687376fadaa087b/crates/herdr-core/src)
- 对照 Orca 的 Antigravity 交互提示词方式，核对本机 `agy --help` 的模型、推理、恢复与权限参数。 [Orca 固定源码](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/shared/agent-launch/catalog/tui-agent-config.ts)
- 版本元数据实读为 Electron `44.9.1`、Chromium `152.0.7977.167`、内置 Node `24.22.0`。

### 定向单测

每行分别运行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。共 12 个文件通过，104 个用例通过，3 个按既有条件跳过。Core 端点和历史测试使用模拟进程、模拟套接字或临时资料目录。

| 文件 | 最终通过结果 |
| --- | ---: |
| `packages/herdr-client/test/herdr-core.test.ts` | 5 |
| `plugins/homecli/test/agent.test.ts` | 27，跳过 1 |
| `plugins/homecli/test/history.test.ts` | 18 |
| `plugins/homecli/test/transcript.test.ts` | 4 |
| `plugins/homecli/test/history-evidence-window.test.ts` | 8 |
| `plugins/homecli/test/target-workspaces.test.ts` | 7 |
| `plugins/homecli/test/workspace-lifecycle.test.ts` | 3 |
| `plugins/homecli/test/workspace-canvas.test.tsx` | 5 |
| `plugins/homecli/test/workbench-tools.test.ts` | 3 |
| `plugins/homecli/test/tool-exposure.test.ts` | 13 |
| `plugins/homecli/test/hc-host-runtime.test.ts` | 6，跳过 1 |
| `plugins/homecli/test/hc-machines.test.ts` | 5，跳过 1 |

初次运行发现远端 agy 启动脚本中的模板字符串转义有误，修复后历史窗口和工作台工具两组通过。目标工作区测试的断言已按新增终端元数据和空布局占位修正，最终通过。

### Modern Web Guidance

- `viewport-aware-dropdowns`、`context-menu` — 我复用 Radix Popover 的触发点定位、视口碰撞处理和 Escape 焦点管理，Space 行另支持右键和 Shift+F10。菜单内容使用普通可聚焦按钮。指南原文 “Do not apply `role="menu"` or `role="menuitem"` unless you fully implement the corresponding keyboard navigation contract.”
- `css-layout` — 我以插件容器的 inline-size 切换右栏与覆盖抽屉，保留顶栏工具组的尺寸，让标签区吸收宽度变化。指南原文 “Name containers … when nested contexts could collide.”
- `forms`、`brand-consistent-forms` — 我保留原生 radio 和 checkbox，限定 15px 并去掉会撑大控件的全局内边距。搜索框通过父标签的 `:focus-within` 显示焦点。指南原文 “use `accent-color` for quick branding of native radios/checkboxes.”
- `responsive-table` — 我使用带行列标题的语义表格、可键盘聚焦的横向滚动容器和固定名称列。指南原文 “Add a `tabindex="0"` attribute to the container.”
- `tabs` — 我采用共享 `TabStrip` 的默认单行溢出菜单、键盘操作和批量关闭，保留用户确认的手动多行选项。指南原文 “move the tabs that don’t fit into a popup menu.”
- `drag` — 我沿用 Pane 的 Pointer Capture 与拖动阈值，把抓取范围放到 Pane 标题栏并排除交互控件。指南原文 “clear the dragging state on `lostpointercapture`.”
- `dialog`、`accessibility` — 我复用共享 Dialog 承载重命名、启动及维护确认，按钮图标和各机器状态提供可访问名称。抽屉支持 Escape。

### 改动文件

- `packages/herdr-client/src/herdr-core.ts`
- `packages/herdr-client/test/herdr-core.test.ts`
- `plugins/homecli/huhu-plugin.json`
- `plugins/homecli/src/engine/capabilities.ts`
- `plugins/homecli/src/engine/detect.ts`
- `plugins/homecli/src/engine/hc-machines.ts`
- `plugins/homecli/src/engine/history/agy-history.ts`
- `plugins/homecli/src/engine/history/evidence-window.ts`
- `plugins/homecli/src/engine/history/history-capabilities.ts`
- `plugins/homecli/src/engine/history/host-files.ts`
- `plugins/homecli/src/engine/history/scanner.ts`
- `plugins/homecli/src/engine/history/transcript.ts`
- `plugins/homecli/src/engine/host-runtime-capabilities.ts`
- `plugins/homecli/src/engine/index.ts`
- `plugins/homecli/src/engine/launch.ts`
- `plugins/homecli/src/engine/machine-capabilities.ts`
- `plugins/homecli/src/engine/sessions.ts`
- `plugins/homecli/src/engine/target-workspace-capabilities.ts`
- `plugins/homecli/src/engine/target-workspaces.ts`
- `plugins/homecli/src/engine/workbench-agents.ts`
- `plugins/homecli/src/engine/workbench-changes.ts`
- `plugins/homecli/src/engine/workbench-git.ts`
- `plugins/homecli/src/engine/workspace-layout.ts`
- `plugins/homecli/src/engine/workspace-package.ts`
- `plugins/homecli/src/shared/catalog.ts`
- `plugins/homecli/src/shared/native-history.ts`
- `plugins/homecli/src/shared/settings.ts`
- `plugins/homecli/src/shared/workbench-agents.ts`
- `plugins/homecli/src/ui/AgentIcon.tsx`
- `plugins/homecli/src/ui/HcMachinesDialog.tsx`
- `plugins/homecli/src/ui/HcRuntimeStatus.tsx`
- `plugins/homecli/src/ui/HomecliModule.tsx`
- `plugins/homecli/src/ui/HomecliSettingsPage.tsx`
- `plugins/homecli/src/ui/LaunchMenu.tsx`
- `plugins/homecli/src/ui/TargetHistory.tsx`
- `plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx`
- `plugins/homecli/src/ui/TargetWorkspacePanel.tsx`
- `plugins/homecli/src/ui/WorkbenchAgentTree.tsx`
- `plugins/homecli/src/ui/WorkbenchChanges.tsx`
- `plugins/homecli/src/ui/WorkbenchMenu.tsx`
- `plugins/homecli/src/ui/WorkbenchSpaces.tsx`
- `plugins/homecli/src/ui/WorkspaceCanvas.tsx`
- `plugins/homecli/src/ui/WorkspaceFilesPanel.tsx`
- `plugins/homecli/src/ui/agent-icons/agy.svg`
- `plugins/homecli/src/ui/history/HistoryFilters.tsx`
- `plugins/homecli/src/ui/history/HistoryPanel.tsx`
- `plugins/homecli/src/ui/homecli.css`
- `plugins/homecli/src/ui/workbench-tools.css`
- `plugins/homecli/test/agent.test.ts`
- `plugins/homecli/test/fixtures/hc-machine-core.ts`
- `plugins/homecli/test/history.test.ts`
- `plugins/homecli/test/target-workspaces.test.ts`
- `plugins/homecli/test/workspace-canvas.test.tsx`
- `plugins/homecli/test/workspace-lifecycle.test.ts`
- `tests/e2e/agents/homecli-machines.spec.ts`
- `tests/e2e/helpers/launch.ts`

## 阻碍与接续

- 远端 Antigravity 扫描使用 JSONL。仅存在 SQLite 摘要且缺少可归属 JSONL 的远端会话尚未覆盖。外部 HC 终端保留为观察视图，已有 Huhu 受管分栏继续使用模板与控制权机制。
- 共享 `packages/contracts` 的知识库证据契约按写入范围保留。四提供方能力定义在 homecli 的工作台历史接口。
- 现有写入范围外的 `tests/e2e/shell.spec.ts` 和部分 `tests/e2e/workflows/` 用例仍查找旧界面的行内历史按钮、直出分栏按钮和分页标题。Lead 整合时需按新交互更新定位。绕过 `testEnv()` 且清理 Playwright worker 环境的打包运行器应显式注入私有 Core 与历史测试目录。
- 按派发约定未运行 Playwright、截图取证、构建、打包、全仓单测、全仓类型检查、全仓 lint、stylelint 或 knip。未跑实机 Windows／macOS 和真实远端 SSH。
- 本轮未创建额外 worktree 或 worker。工作树保留供 Lead 合并验收。

## Lead 验收

- 清单决定：`done`（2026-12-01 11:08，已双亲合入 `main`，已检查写入边界干净、全局 `HerdrCore` 端点/安全释放实现可靠、12 定向测试文件 104 例通过且宿主 Core 未受影响；实机构建、Playwright E2E 与 `#19` 原型目视验收将在全部 4 分支合入 `main` 后的整合候选上统一完成）。
- 后续安排：已回收 `t24d` 与 `wave2-homecli`。

- 建议先运行 `pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g 'homecli 接入宿主模式|homecli Codex 启动菜单|homecli 同名远端历史|#19 09 工作台|homecli 同路径双机'`。关注测试 Core 的外部 live 终端、结束项消失、启动器边界、双机历史及恢复的目标地址。
- 建议运行 `pnpm e2e tests/e2e/agents/homecli-terminal-canvas.spec.ts`，检查跨标签拖动、Esc 取消、分栏控制权、批量关闭，以及单行／多行标签。
- 在 1280×800、1440×800 与 800×600 核对 `01-main-1280.png` 和用户截图 6–10。验收机器分组、单一标题动作、停机指引、Pane 标题地址、顶栏四项与单行状态栏。用 `j4-05-history-box.png` 核对右栏和 Escape，切换本机及两台同目录机器观察历史隔离和 AGY 恢复。核对设置页无额外限宽。
