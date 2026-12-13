# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rq
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rq/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rq/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md（由 Lead 写）
- 执行结果 — done（交回 U09 范围内源码和测试，待 Lead 验收）

## 成果与运行指针

- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/alignment-ui，分支 alignment/ui。开工主干 429675fd3cbb01436078e01055377609d304f8d3，复核 HEAD c0a57c74f6df9d0e6725184eaa427a0740717b3a。保留 Lead 更新的 U01 图谱桩。U09 为工作区差异，未暂存、提交或推送。18 个已跟踪文件改动及 5 个新文件，收取时请包含下列标为新增的文件。
- 在 wta-ubuntu 用 `hostname`、`HC_TERMINAL_ID`、`hc server status`、`hc get t2rq`、`pwd` 和 manifest 核对默认 Core 0.1.22，ID bf341a064d4a7cf3ad684180ce76bddb。以 `git rev-parse HEAD`、`git status --short`、`git diff`、逐文件阅读核对基线、调用方和断言。观察由本终端回交，无运行附件。
- 对照任务、J10、J18–20、M01、M04、设计 06.2、P7 HomeCLI 页面及整合计划，先读现有 HomeCLI、U01 和宿主契约，再查本机 temp/sources 下 Orca 的 agents/session-history.mdx 和 herdr-app 的 defaults/mods/peek/main.js。前端方案前在 /tmp 运行 Modern Web Guidance search 和 retrieve，读取 tabs、animate-to-intrinsic-sizes、responsive-design。桌面参考项目记录 Electron 44.9.1 / Chromium 152，Web 以 Baseline Widely available 为目标。P7、公共组件、同步入口、原生运行时及终端协议未动。

### 实施位置

以下 UI 文件均在 `plugins/homecli/src/ui/`。

1. `HomecliModule.tsx`、`WorkbenchChanges.tsx`、`workbench-tools.css` 接入变更及审阅两个图谱入口。检查器初宽 324px，详情默认扩至 600px，受容器可用宽限制。收回详情后恢复原宽。保留终端和隐藏的业务面板，退出时回到原触发器。按资料库、连接代次、Core、机器、Space 及修订、检出根、仓库和入口区分图谱选择，目标机离线时停读。导航栏、检查器可拖动和键盘调宽，窄屏覆盖时隔离底层输入。
2. `WorkspaceCanvas.tsx`、`WorkspaceTabs.tsx`（新增）、`TargetWorkspaceCanvas.tsx`、`pane-tools.ts`、`LaunchMenu.tsx`、`WorkspaceCloseDialog.tsx`、`homecli.css` 处理标签标题、改名、排序、窗格分离、四向拖放、中心换位、双击均分和关闭上下文。嵌套子树递归预留调节空间，鼠标 6px 线两侧各扩 2px，触屏 44px 独立轨道内显示 10px 线。方向键 5 个百分点，Shift 为 10，支持 Home、End 和 Escape。单窗格和缩放使用可用画布，沿用原终端实例、焦点与输入路径。
3. `SessionBrowser.tsx`、`WorkbenchAgentTree.tsx`、`WorkbenchSpaces.tsx` 按机器及父子归属组织分组，收起子树时隔离焦点，按减少动态效果偏好处理过渡。复用现有活动会话、未归属分配、等待、收起、接回及退出流程。
4. `history/catalog.ts`（新增）、`history/HistoryDetail.tsx`（新增）、`history/HistoryFilters.tsx`、`history/HistoryPanel.tsx`、`TargetHistory.tsx` 共用目录、项目、整机范围和详情。整机只枚举本机或当前目标机已授权目录。按最具体路径归属，阻断歧义、隐藏和失效根。本机逐根以 allSpaces=false 及宿主 nextOffset 读页，去重、固定优先、排序分组后每次显示 12 条，任一页拒绝即移除该来源。目标机按提供方核对来源，按游标保序去重，长记录使用受限预览和尾部窗口。目录只记视图偏好，授权上下文切换清空操作和结果。
5. 详情提供首条可读指令、最近消息、展开、复制、固定、定位、恢复及分支。打开本机详情及确认启动前复核原生身份、修订、目录及活动状态。跨检出启动带原 Space、检出根和布局版本。目标机使用目标端历史能力，确认时复读来源，失败保留请求 ID。Pi 由宿主核对文件，agy 仅恢复。Git 数据不作为对话来源。
6. 单测 `plugins/homecli/test/history-catalog.test.ts`（新增）、`workbench-motion.test.tsx`、`workspace-canvas.test.tsx` 涵盖同路径跨机、同前缀兄弟目录、嵌套和失效绑定、第二页撤权、确认前来源失效、目标离线与片段顺序、57 条历史、图谱返回、折叠与分隔轨。E2E `tests/e2e/agents/hc10-change-graph.spec.ts` 只改工作区用例，`tests/e2e/agents/u09-homecli.spec.ts`（新增）含临时 Git 与 Pi 的 54 条记录、取消跨检出恢复和 Web 390px 同向分屏输入保留。

### 未运行的验证

按 task02.md 由 Lead 独占验证名额。未运行任何单测、E2E、类型检查、格式或项目检查、安装、构建、打包、服务器、截图或视觉验收。以上均为源码观察与测试设计。建议 Lead 按本机门槛在整合检出逐项串行运行，先同步下节列出的范围外断言。

```sh
pnpm exec vitest run plugins/homecli/test/history-catalog.test.ts
pnpm exec vitest run plugins/homecli/test/workspace-canvas.test.tsx
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx
pnpm e2e tests/e2e/agents/u09-homecli.spec.ts -g 'U09 本机目录|U09 Web 390'
pnpm e2e tests/e2e/agents/hc10-change-graph.spec.ts -g 'hc10 工作区图谱'
pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts -g 'U01 工作区提交图谱'
pnpm e2e tests/e2e/agents/homecli-workbench-tools.spec.ts -g 'hc05 同标签跨检出|hc05 从所选工作树'
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g 'homecli 同名远端历史'
pnpm e2e tests/e2e/agents/homecli-control-ownership.spec.ts -g 'HomeCLI 本机与目标机历史'
pnpm e2e tests/e2e/agents/homecli-terminal-canvas.spec.ts -g '跨 Tab 中心交换|批量关闭|四个终端标签|窄窗收起辅助栏|收起接回原 Shell|批量终止|非当前 Space'
pnpm e2e tests/e2e/workflows/web-terminal-widgets.spec.ts -g 'G7.2 同包 Web Agent'
pnpm e2e tests/e2e/workflows/t3-ui-05-workspaces.spec.ts -g 'T3 homecli'
pnpm e2e tests/e2e/workflows/ui09-professional-tracks.spec.ts -g 'UI09 Web HomeCLI|UI09 Electron 提交图谱'
```

另需 Lead 在独立 Core、临时目录下按 P7 同视口、主题、字号及密度检查图谱、长路径、命中区、滚动、草稿、焦点、快速折叠、人工等待、实机撤权与恢复分支 ID 隔离。包括实际触控及辅助技术，无实测结论。

## 阻碍与接续

派发范围内无执行阻碍。以下宿主能力缺口及范围外断言请 Lead 纳入接续和验收。

- 历史投影不含可核对的模型、创建时间、历史时点分支、物理日志路径或完整原始文件。界面使用首条可读指令时间、当前检出分支与授权消息投影。对话搜索受可读片段限制，未提供物理日志操作。目标端列表有提供方上限，无继续分页能力。整机范围不扫描未授权目录。
- 目标机没有与本机等价的活动历史定位及分栏启动接口，要求操作者先核对原会话未运行，仅支持目标机新标签。不能据此证明远端无重复进程。`engine/workbench-agents.ts` 将 idle 和 done 投影为 waiting，无可靠未读完成信号，未猜测完成状态。
- `shared/workspace-layout.ts` 按 Space 保存布局，标签只有 id 和 pane。标签改名、检出焦点、缩放与历史偏好属于视图状态。未实现每个检出独立持久化整棵树，也无法保证释放终端后复原关闭前的树。普通新标签仅在本机主目录内、未手选检出时继承已核对的子目录，显式检出和普通目标机启动遵循宿主根目录限制。
- 允许范围外的测试未改。`tests/e2e/agents/homecli-machines.spec.ts:265` 点恢复后需在 history-launch 里先点「确认已核对目标机，原会话未运行」，再点「恢复会话」。`tests/e2e/agents/homecli-workbench-tools.spec.ts:180` 应先选「右侧提交」再断言差异。`tests/e2e/visual-stage3.spec.ts:467` 工作区入口在初始窄栏先选 HEAD 再检查详情。`tests/e2e/agents/u01-commit-graph.spec.ts` 工作区用例先对「调整工作区工具宽度」按 End，确保可容纳原 560px 定宽检查。其他联调请核对旧步长、首窗格标题及打开图谱时终端可见性的断言。

## Lead 验收

[U09](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md) 已收取 d70c75355，六项失败需要接续修正。
