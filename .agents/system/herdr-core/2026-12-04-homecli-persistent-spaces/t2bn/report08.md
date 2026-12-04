# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report08.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

分支 `hc/frame` 提交 `d2e9c01be4fc5a98cf6ff9562a17650d3027e357`，起点 `d7905506`。工作区干净。业务改动位于 Home CLI 的 `HomecliModule.tsx`、`LiveWorkspaceTerminal.tsx`、`TargetWorkspaceCanvas.tsx`、`WorkbenchAgentTree.tsx`、`WorkbenchPalette.tsx`、`WorkbenchSpaces.tsx`、`WorkspaceCanvas.tsx`、`homecli.css`、`workbench-tools.css` 和 `i18n.ts`。另更新 `workbench-motion.test.tsx`、下列 E2E、共用 E2E 历史页签助手及外部视觉状态清单。[本地差异文件清单](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task08/files.txt)

| 项目 | 实现与原型依据 |
| --- | --- |
| Space 页头 | 采用「所属机器 / Space」面包屑、项目标题和所选检出的根目录与分支。页头显示连接状态、主按钮「新建会话」及现有 Space 菜单。本机与远端启动沿用已核对的布局和检出，关闭启动表单后焦点回到原按钮。临时附着已保存的 Space 时，共用同一个项目页头。[HomecliModule.tsx](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:1391) · [TargetWorkspaceCanvas.tsx](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx:166) · [原型页头与检出元数据](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L132-L146) · [原型页头样式](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L367-L419) |
| 四个视图页签 | 「终端／文件／变更／历史」使用共享页签焦点原语和下划线选中态。方向键及 Home、End 移动焦点，Enter 或空格打开右侧辅助栏。切换页签时保留终端实例，Escape 继续支持返回文件和关闭辅助栏。[HomecliModule.tsx](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:1554) · [WorkbenchPalette.tsx](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/WorkbenchPalette.tsx:88) · [workbench-tools.css](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/workbench-tools.css:738) · [原型页签](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L147-L154) · [原型下划线样式](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L420-L444) |
| 侧栏 | 顶部「全部会话」、可滚动的「机器与 Space」和底部固定的「机器管理」。机器行显示状态和新增入口。Space 与主工作树／worktree 行显示会话数，嵌套会话保留定位、状态、父子缩进和所属 Space 分色。「未归类 · N」沿用 hc04 的入口。首选项仍可由工作台命令「智能体与 HC 设置」进入。[HomecliModule.tsx](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:1610) · [WorkbenchSpaces.tsx](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/WorkbenchSpaces.tsx:18) · [原型侧栏](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L42-L87) |
| 空 Space | 页头主按钮与内容区的空态说明、次级「启动第一个会话」按钮同时存在。没有终端标签时隐藏空的标签工具条。[本机空态](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:2062) · [远端空态](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx:681) · [原型空态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L179-L188) · [原型空态样式](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L636-L659) |
| 截图夹具 | 五个工作台和关闭相关状态使用相同相对路径 `src/workspace.ts`。终止时随 Shell 选主工作树，收起后在实际显示的主工作树中重新选中该文件。空态等待运行时 ready 和宿主检查消失。图谱等待提交详情与差异，Vault 同步等待差异，笔记等待正文与加载提示消失。[夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:266) · [视觉状态清单](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/states.md:7) · [原型文件选中依据](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/review-data.js#L36-L48) · [评审 b1](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r2/b1.md:4) · [评审 b2](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r2/b2.md:4) · [评审 b3](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r2/b3.md:4) |

### 已运行验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` 通过，28 个用例。新增覆盖工具页签键盘顺序、保活、合并侧栏会话数和定位，扩展本机与远端的检出、启动、焦点回交用例。[单测日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task08/unit.txt)
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .` 通过。[类型检查日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task08/types.txt)
- 改动文件通过 `oxfmt --check`、`oxlint -c oxlint.json` 和 `git diff --check`。用 Modern Web Guidance 核对页签键盘行为、可见焦点及选中态，桌面环境为 Electron 44.9.1 / Chromium 152.0.7977.167。[检查附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task08/)

### Lead 复跑的功能用例

| E2E spec | 用例 |
| --- | --- |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换 |
| `tests/e2e/agents/homecli-machines.spec.ts` | homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响<br>homecli 同名远端历史分别预览和固定，恢复时在所选主机启动<br>#19 09 工作台在同路径双机查看文件，从 Space 树与搜索定位原终端<br>P04 接入宿主模式的测试端点，关闭视图和窗口保留共享 Core<br>P04 外部终端交互、租约和代次重连<br>homecli Codex 启动菜单在 1280 和 1440 宽度保留完整顶栏和原生单选控件<br>hc01 A1 A7 A12 同路径按机器保存，重开恢复上次选择与颜色，隐藏恢复和删除只影响配置<br>hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space<br>hc02 同机独立项目保留同名检出，添加关联目录定位原 Space<br>hc02 文件标题工作树入口保留所在检出和文件，创建、取消及移除都沿用原 Space<br>hc02 本机关联工作树添加后只保存主 Space，分离 HEAD 可直接打开文件<br>hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态<br>hc07 A5 A7 断线保留布局并撤销旧输入，同代重连、改名和地址复用逐一核对 |
| `tests/e2e/agents/homecli-terminal-canvas.spec.ts` | #19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次<br>#19 08 批量关闭只弹一次，安全焦点和取消返回后可收起视图<br>mo10 HomeCLI 四个终端标签切回时保持原实例与会话<br>hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点<br>A6 收起接回原 Shell，中断前台后单独确认终止<br>A6 批量终止显示原 Shell 的逐项退出结果<br>A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | #19 09 狭窄终端拖入文件和粘贴图片，确认送达后插入路径且不回车<br>hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格<br>hc05 从所选工作树恢复原生历史并按新进程定位原分栏<br>hc05 Home CLI 与 Vault 同步对比来回切换，分别恢复差异文件和原终端 |
| `tests/e2e/agents/linux-environment.spec.ts` | Linux 普通 Agent 环境可编辑并在保护服务缺席时进入真实 Core<br>Linux 受保护 Agent 在 Safe 三态使用真实 PTY、键盘和 resize，并回收后代 |
| `tests/e2e/perf.spec.ts` | 终端吞吐：10 MiB 输出期间界面输入响应 p95 ≤ 100 ms |
| `tests/e2e/shell.spec.ts` | ACC-AG-08<br>ACC-AG-04 homecli<br>四个 `homecli 历史：` 用例（Claude／Codex 只读扫描，Codex／Pi 分页，Claude／Codex 分支和恢复，Windows Pi 分支和恢复）<br>Agent 文件面板按两个 Space 开文件，并从授权仓库建立和打开 worktree<br>homecli 递归分栏在两个 Space 隔离，终端身份、比例和收起的会话在重开后保留<br>homecli 跨标签移动分栏与重排标签保留实际终端<br>homecli 关窗等分栏保存回执，再打开看到已提交布局<br>homecli 的启动响应丢失后，用原请求找回原终端及目标分栏<br>homecli：shell 里 exit 之后，会话标记为已结束（带退出码），不再提供终端<br>homecli 变更审查（ACC-AG-10） |
| `tests/e2e/workflows/acceptance.spec.ts` | ACC-AG-11 本机没有任何受支持 CLI<br>ACC-AG-05 切换 Space<br>homecli 历史固定<br>homecli 新建会话（选择智能体及模型、附加提示词后启动）<br>homecli 智能体设置页（检测状态、默认模型与菜单入口） |
| `tests/e2e/workflows/task-journey.spec.ts` | W8.2/W8.3 候选安装包：跨 Space 分栏、原生会话重连、消费 ACK 重交与历史恢复<br>W8.1 候选安装包：Vault 数据包恢复分栏与未绑定终端，保持零隐式启动 |
| `tests/e2e/workflows/web-terminal-widgets.spec.ts` | G7.2 同包 Web Agent 观察、接管并刷新原 shell 会话 |
| `tests/e2e/workflows/workbench-baseline.spec.ts` | 普通 Herdr 事件拆分中文与 emoji 时，工作区标签和输出仍准确<br>U0 真实 PTY 分栏拖动后的末行与光标<br>UX08 实际 PTY 随分栏、视口和字号同步，末行完整可见<br>UX09 Space 树定位同一终端，标签按工作区分组且刷新保留布局<br>UX10 按需启动器支持模型搜索、键盘返回和窄窗启动 |
| `tests/e2e/workflows/ux-matrix.spec.ts` | `U09 W1 homecli 工作台` 下的 18 个场景，含明暗 1280×800 和 1920×1080 的 DPR 1、1.25、1.5 及补充窄窗、大字场景 |
| `tests/e2e/visual-audit.spec.ts` | `h19-sidebar`、`h19-workbench`、`h19-theme`、`h19-runtime`、`h19-new-space`、`h19-gate-offline`、`h19-agents`、`h19-history`、`h19-agent-terminal`、`h19-files`、`h19-changes`、`h19-changes-confirm`、`h19-same-path`、`h19-launch-menu`、`h19-close` 及 `v001-homecli-{derived,terminal,space-terminal,saved,after-exit,offline}` |

### Lead 重拍的阶段三状态

从最终候选运行 `tests/e2e/visual-stage3.spec.ts` 的 23 个状态。优先核对修订取景和等待条件的状态。

- 文件栏背景与选中项 — `stage3-workbench`、`stage3-workbench-dark`、`stage3-parked`、`stage3-terminate`、`stage3-close-all`、`stage3-files`、`stage3-files-dark`。
- 首会话与内容就绪 — `stage3-empty`、`stage3-graph`、`stage3-vault-graph`、`stage3-vault`、`stage3-notes`。
- 共用页头、页签及侧栏 — `stage3-launch`、`stage3-changes`、`stage3-space-menu`、`stage3-remote-menu`、`stage3-machines`、`stage3-sessions`、`stage3-sessions-dark`、`stage3-unclassified`、`stage3-offline`、`stage3-reconnected`、`stage3-hc-check`。

按[采集与拼图命令](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/states.md#lead-运行)复验。

### 未运行的验证

E2E、截图和视觉对照由 Lead 在最终候选执行。全量单测、构建、打包、全仓类型检查、全仓 lint 和 `pnpm knip` 未运行。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：在 `d2e9c01b` 上运行 homecli 五个 spec（36 通过、7 失败）与 shell/acceptance/workbench-baseline 的 homecli 子集（20 通过、2 失败、1 跳过）。其中 Space 菜单项禁用（acceptance :2389、hc01 A16 :757、canvas A16 :263）属 hc/core 已修复的 task11 回归；hc05 :204 待与 t2bm task09 核对。其余为页头、侧栏和页签改动引入：hc01 A1 :691 页头文本、hc02 :1034 侧栏按钮重名、A6 :207 与 hc05 :129 找不到 space-session、shell :1699 history-locate。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/frame-01/summary.txt) · [子集](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/frame-01b/summary.txt)。转 task09。

2026-12-04 Lead：已由 task09–10 接续并通过。done。
