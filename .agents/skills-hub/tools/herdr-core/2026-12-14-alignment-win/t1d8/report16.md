# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task16.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task16.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report16.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\09-terminal.md 和 17-integration.md（由 Lead 维护）
- 执行结果 — done（产品与回归用例已提交，实测待 Lead）

## 成果与运行指针

本机 Windows Core，已核对 HC_TERMINAL_ID=t1d8、topic.md 和 manifest.tsv 的 task16.md 活动行。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。按派发设置 TEMP、TMP、NPM_CONFIG_CACHE 以及 git -c core.symlinks=false。实施前按主树 zh-modern-web-guidance 完成 Modern Web Guidance 的 search 和 retrieve，沿用公共抽屉、对话框、焦点归还与可访问展开状态。

- 基准 c95ed25676194afcc56bd44ced80d20df070d5ae
- 提交 fe0f768fd530ef470efe83c4e0908141346fe9a6
- 按路径提交 15 个文件，提交后工作区干净。未改 p7-web、业务报告、授权描述符、输入控制协议或 .claude。未派发、合并、推送、访问个人历史或连接真实会话。无附件。

### 实施范围

1. 按主树 spec.md J10.2、tasks/09-terminal.md、已确认的 homecli/agents.js 和 U17 入口表修正状态。Core 的 blocked 显示「等待输入」，done 显示「未读完成」，idle 仍为「待命」。前两种进入「需要处理」及「待处理」筛选，离线列为待核对。父子分组、Space 提示、页脚计数和分栏使用同一分类。
2. 以现有包含机器和进程代次的 Agent ID 配合完成时间识别一轮结果。仅在对应终端连接已打开、视图处于前台且文档可见时将已查看的完成显示为「空闲」。查看等待输入不清除阻塞。同一进程下一次完成重新提示。筛选、折叠、仅取列表或未连接的预览不确认已读。
3. 在侧栏和会话导航抽屉增加可展开的 Agents 区，跨工作区呈现桌面有权看到的 Agent，支持父子折叠及仅看需要处理，保留命中子项的父级。触屏抽屉内使用 44px 最小触控目标。Web 使用当前工作区已有授权查询，不调用桌面全局发现或外部附着。没有可用 sessionId 的子项标识「仅桌面可附着」并禁用。
4. 无独立会话 ID 的桌面子任务用「预览终端」对话框附着原进程，保留原工作区和底层分栏。关闭时按入口返回触发项、会话导航或筛选按钮。已挂载的会话定位原窗格，本机未入布局的托管会话走原工作区预览及受控放入标签流程。保留原有输入权判断，预览不发起新进程或改写布局。
5. 扩充状态分组、目标机夹具、窄屏导航、后台已读边界、预览关闭和归焦单测。更新 P7 U09 双机用例，覆盖 homecli-agents、homecli-peek、homecli-waiting、homecli-all、homecli-pending、homecli-unassigned，核对原 Space、Agent ID、附着次数、再次完成与零次 terminal.run。另写 390 × 844 Electron 窄屏交互步骤，无额外同名截图。

### 提交文件

- plugins/homecli/src/engine/workbench-agents.ts
- plugins/homecli/src/shared/workbench-agents.ts
- plugins/homecli/src/ui/AgentResults.tsx
- plugins/homecli/src/ui/HomecliModule.tsx
- plugins/homecli/src/ui/LiveWorkspaceTerminal.tsx
- plugins/homecli/src/ui/ScopedTerminal.tsx
- plugins/homecli/src/ui/SessionBrowser.tsx
- plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx
- plugins/homecli/src/ui/WorkbenchAgentTree.tsx
- plugins/homecli/src/ui/WorkbenchSpaces.tsx
- plugins/homecli/src/ui/workbench-tools.css
- plugins/homecli/test/target-workspaces.test.ts
- plugins/homecli/test/workbench-motion.test.tsx
- plugins/homecli/test/workbench-sessions.test.ts
- tests/e2e/workflows/p7-sessions.spec.ts

## 阻碍与接续

### p7-web 由 Lead 维护

原窄端会话导航呈现「全部会话」与「机器与 Space」，没有可单独展开的 Agents。主树 tests/e2e/workflows/p7-web.spec.ts 中的 P7 触屏入口 homecli 目前只检查「全部会话」就采集 phone-homecli-agents。请在原采集点前实际展开 Agents，保留后面的关闭导航与历史步骤。

~~~ts
await surface.getByRole("button", { name: "会话导航", exact: true }).tap();
const drawer = page.getByTestId("homecli-sidebar-drawer");
const tree = drawer.getByTestId("homecli-agents");
const toggle = tree.getByRole("button", { name: "Agents", exact: true });
await toggle.tap();
await expect(toggle).toHaveAttribute("aria-expanded", "true");
await expect(tree).toBeInViewport();
~~~

- 有活动夹具时按 tree.getByTestId("homecli-agent") 配合标题、data-agent-id 和 data-session-id 确认原对象。子级按钮为「收起子 Agent」「展开子 Agent」，筛选按钮为「仅看需要处理的 Agent」「显示全部 Agent」。预览用 getByRole("dialog", { name: "预览终端" }) 或 homecli-agent-preview，内部终端为 homecli-live-terminal，关闭按钮为「关闭预览」。
- 当前 p7-web 准备了 Codex 历史文件，历史文件不会生成活动 Agent。没有活动样本时应明确断言 tree.getByRole("status") 中的「暂无运行中的 Agent」，仅记入口与空态。若要验活动行，需要对同一授权工作区提供隔离的活动 Agent 样本并核对原窗格。Electron 的 390px 点击步骤不替代 Web 触屏实测。

### 范围与待核实项

- 已读记录只留在当前 HomeCLI 工作台内存中，未写回 Core 或跨设备共享。没有 status_ms 时使用原进程创建时间，轮询观察到新工作周期后清除旧标记。若同进程在两次轮询间完成多轮且均无状态时间，无法可靠分辨这几轮。
- 外部进程只按原有桌面能力附着，未新建托管会话或授予其写入布局的权限。真实远端、真实 CLI、用户资料和用户会话未接入。窗口焦点、断线重连与实际触控结果仍需实测。
- 本检出仍缺主树 tests/e2e/helpers/p7-capture.ts，按 task15 分工由 Lead 集成。请先将该助手及本提交合入同一 Windows 候选版本。采集每次使用新目录，以免独占写入冲突。

## 未运行的验证

按 task16「只写不运行」约定，本终端未执行单测、E2E、类型检查、lint、安装、构建、打包、视觉取证或其他验证，没有生成截图和运行附件。以下均待 Lead 按资源门槛串行执行，Web 项需在 Lead 接入上述选择器后执行。

~~~powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run plugins/homecli/test/workbench-sessions.test.ts
pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g '#19 09 工作台在同路径双机|hc04 A15 A18|hc07 A5 A7'
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration' ('p7-u09-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
pnpm e2e tests/e2e/workflows/p7-sessions.spec.ts -g 'P7 U09 双机 Agents'
$env:HUHU_P7_DIR = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration' ('p7-u09-web-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
pnpm e2e tests/e2e/workflows/p7-web.spec.ts -g 'P7 触屏入口 homecli'
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。
