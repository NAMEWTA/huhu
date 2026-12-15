# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1fn
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fn\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fn\report01.md
- 业务验收报告 — [组合票 03](../../../../dev/changes/2026-12-13-program-system-alignment/evidences/03-sessions.md) 与 [V03](../../../../dev/changes/2026-12-13-seven-integrated-verification/evidences/03-acceptance.md) 供 Lead 接续，本次未编辑
- 执行结果 — done，仅交回只读分析，三项仍待 Lead 验收

## 成果与运行指针

Windows 本机默认 Core，已核对 `HC_TERMINAL_ID=t1fn`、topic.md 和 manifest.tsv 的 `t1fn / task01.md / active`。工作目录 `D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui`，分支 `alignment/e2e-recheck`，HEAD `2e43e55686c59757e1fbee9674a26071207466ac`。仅交付本回执，无附件、代码改动或提交。外部 Lead 由终端与回执收取。

主树 `D:\Document\code\huhu`。按 `git -C D:\Document\code\huhu -c core.symlinks=false show 196bc2f31:<路径>` 读取 `196bc2f31b7bee3560d7eb0b95b671b20c5fc858` 的测试与实现，对照 `7eaf33526a990f9eca540f57ae3c1d977303ab72`。参考主树组合规格第 4 节、工作台 J10/J11 和 U09/U10、V03 记录。已用本地缓存离线执行 Modern Web Guidance 的 search 和 retrieve，查阅键盘聚焦、滚动完成、菜单与响应式抽屉。下文 HomeCLI 的 ui、engine 路径均相对 `plugins/homecli/src/`。F、D 分别指[原件目录](../../../../../../temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/)内的 `freeze-7eaf33526`、`dev-196bc2f31`。行号按 196bc2f31，历史失败行按各轮原件。

### 1　hc02 文件树在按键过程中回到首屏

**最可能是启动与文件面板绑定的时序竞争。优先排查树被重新挂载，其次再查同一棵树的虚拟滚动。** 已知失败快照只剩首屏附近的行，导致视口复位的具体步骤仍待定位。

- `tests/e2e/agents/homecli-machines.spec.ts:1040–1058` 只等夹具出现 `box/t3` 的 cwd。`plugins/homecli/test/fixtures/hc-machine-core.ts:172–192` 在回包前就把终端写入 Map。随后 `plugins/homecli/src/engine/target-workspaces.ts:270–285` 还要核对启动并发布布局，`ui/TargetWorkspaceCanvas.tsx:342–346,145–156,234–242` 才能给新分栏设置焦点并上报会话、目录和进程代次。文件入口在此期间可以点击。
- `plugins/homecli/src/ui/HomecliModule.tsx:405–425,2114–2147` 和 `pane-tools.ts:17–19` 将分栏、会话、代次及实际根纳入工具标识。若先用空分栏打开，随后补齐上下文会改变 React key，核对中的分支也会撤下文件面板。`WorkspaceFilesPanel.tsx:39–53,106–117` 按来源保存选择、预览和展开项，未保存虚拟树滚动。`WorkbenchPalette.tsx:114–118` 恢复的是外层面板。新树从顶端开始，足以解释同一定位器随后读到 0 或找不到尾行。这里仍缺失败当时的新旧节点身份。
- F/11-native/run.log:240–250 到了预览之后，`scrollBefore=0`。D/native2/run.log:41–57 在第 1050 行就报 `element(s) not found`，尚未执行第 1056 行滚底。该轮 results 下 `agents-homecli-machines-hc-06fdf-…/error-context.md:115–175` 有原分栏、39 项计数，树只列出 .git 和 entry-0 至 entry-20。trace.zip 的 test.trace 显示 staged 聚焦断言已完成，约 0.4 ms 后发 ArrowUp。后续 5 秒都没找到 readme。
- D/diagnosis/windows-probe-machines.spec.ts.txt:1045–1071 和 D/diag/run.log:15–43 显示，首次视口为 336/1092，ArrowUp 后、两帧后、预览并显式滚底后均为 756，焦点均在 readme。第一次读到 756 在等帧之前，没有走 jump 和鼠标兜底。预览后的读数在显式滚动之后，不能证明预览保留了位置。`packages/ui/src/components/FileTree.tsx:124–155` 按帧同步树高，`@pierre/trees@1.0.0-beta.4/dist/render/FileTreeView.js:1274–1287,1371–1375,1520,1652–1654` 分开处理测量、滚动与离屏焦点，单次聚焦也不能证明滚动稳定。

**下一步。** 先复用同 spec 第 1264 行的分栏定位，打开文件前等活动 `workspace-pane` 显示 box/t3、/srv/app，内部 `terminal-view[data-state=open]` 就绪。保留 End → ArrowUp → Enter。End 后同时等 staged 真正处于滚动视口、非 `data-item-parked=true`、readme 已挂载和滚动量为正，再验证 readme 聚焦、选中与预览。验证键盘滚动后，切换工作树前单独建立非零滚动基线，返回后仍比较原值和焦点。不要用鼠标补点或固定两帧掩盖失败。

若仍失败，在打开文件前一次性监听节点替换、focusin、scroll 和尺寸变动，按时间记同一 host、滚动节点的身份、isConnected、ShadowRoot.activeElement、首末项及高度。若换树，对照分栏上报和 key 变化，检查同来源是否误重建。若节点未换，检查高度突变、焦点被回收或虚拟窗口复位。保留不同机器、会话、代次和检出之间的隔离。

### 2　A6 中断请求的观察时间超过断言窗口

**预览缺菜单的原因明确。当前优先查 HC 的中断回包耗时，实际按键效果尚未测得。**

- F/11-native/run.log:303–315 的失败在点击菜单之前。`HomecliModule.tsx:834,2602–2647` 对已收起会话展示预览，这里能输入，分栏菜单在 `WorkspaceCanvas.tsx`。`tests/e2e/agents/homecli-terminal-canvas.spec.ts:206–231` 已改用 PowerShell 的 PID，显式放入新标签并校验原会话、打开状态和前台 PID。D/native2/run.log:76–95 已到第 233 行，D/diag/run.log:44–60 也只在成功提示处失败。诊断记录按钮 1、菜单项 0、连接 open，五秒时仅见先前的收起提示。
- **界面反馈。** 本例走本机分栏。`WorkspaceCanvas.tsx:582–594` 点击先关菜单，再调用回调。`HomecliModule.tsx:2737–2740,798–807` 复查 canInput，调用 `homecli.sessions.interrupt`。act 只清 error，调用完成后才写成功提示，再 refresh。失败写到 `.homecli-space-content .hu-callout.danger[role=alert]`（2482–2490），底栏 `.homecli-footer-notice[role=status]`（1961–1963）仍可显示旧文案。诊断捕获了这两个位置在超时后的一个瞬间。未见 alert 与请求仍在等待相符，也不能排除控制权分支未发出请求。菜单关闭本身不能证明已发送。
- **HC 中断接口。** `plugins/homecli/src/engine/index.ts:563–568`、`sessions.ts:959–968,1300–1329` 先核对原终端与输入权，再仅传 `{ terminal }` 调 `terminal.interrupt`，忽略返回细节。本机 `hc schema --json` 自述 0.1.23，`hc interrupt --help` 与 schema 均说明可选 timeout 单位为秒，默认观察 10 秒。HC 对报告状态的程序用 Esc，否则用 Ctrl+C，返回 key 与 outcome，后者可能为 stopped、exited、still_working 或 unknown。`hc --skill` 提醒 Windows 和 Unix PowerShell 返回 Shell 时尚不清除状态。PowerShell 执行 Start-Sleep 时，不能假设中断按键、提示符恢复和 HC 识别状态变化同步。该说明不能证明此次 HC 等满 10 秒或发了哪一个键。
- `packages/herdr-client/src/herdr-core.ts:241–249,272–280` 未覆盖客户端超时，`client.ts:229–254` 默认 10,000 ms 后拒绝并移除请求。服务端用足观察时间时客户端可能先超时。Playwright 只等 5,000 ms，D/diag 的 test.trace 显示点击完成后约 5.02 秒断言结束，随即采样并关闭。简单延长断言仍可能遇到客户端超时。现有 `plugins/homecli/test/workbench-motion.test.tsx:1753–1787` 用模拟控制权检查单次播报，不覆盖真实 HC 回包。

**下一步。** 在隔离 Core 的原菜单路径只点一次，记录实际 Core 版本、canInput 和控制权是否相符、能力入口、RPC 发出及结束时刻、key/outcome 或错误码。同期观察底栏与 alert 至超过 10 秒，诊断窗口可取 15 秒。仅记录新提示符或原 PID 标记是否出现，不记录终端正文。若无 RPC，先查回调与输入权。若约 10 秒才返回或出现 `HERDR_UNAVAILABLE`，建议仅给 interrupt 显式传短观察期，例如 `timeout: 2`，给传输和 UI 留余量，同查 `target-workspaces.ts:517–524` 的远程入口。不要改全局超时、重发中断或改用 kill。请求开始时清旧提示，失败显示实际错误。区分“已发键”和“已停止”，即便回包成功也要在 60 秒自然结束前用同 PID 的 AFTER、原会话及 terminalId 仍 running 验明前台已恢复，随后独立验取消、确认终止与 exited。

### 3　P05 回宽时默认 split 已经打开

**高置信为测试预期与视图规则相反。** F/11-synthetic 和 D/p05 的 trace.zip 内 `p05-drawer-geometry` 均记录 380、420 两档宽度，列表 297 / 文件面板 387 = 76.74%，可滚动且无额外栏。旧 `dev-f1f70fe92/10-p05/run.log` 的 38.36% 已在这两份隔离样本中改善。保留 75% 门槛。

`plugins/ssh/src/ui/ConnectionWorkspace.tsx:188–215,232–261,263–273,362–373,503–514,611–619` 中 view 初始未指定，按 `.ssh-workbench.clientWidth <= 900` 切换默认 terminal / split。先前在 split 内切监控、传输、文件仅切 panelTab。窄屏点面板和第二次 Escape 只改变 drawer。回宽移回原 surface，默认 split 使 inline、panelOpen 都为 true，`hidden={!inDrawer && !panelOpen}` 为 false。此时点击会显式切到 terminal 并收起文件。与 F/11-synthetic/run.log:32–49 在 `fileMore` 等不到“更多”、D/p05/run.log:18–37 连续 14 次找不到带 hidden 的面板一致。

**下一步。** `tests/e2e/ssh/prototype-workbench.spec.ts:220–238` 保留两次 Escape 分层断言。回宽后等待可见工作区 `data-view=split`、面板按钮 `aria-expanded=true`、dock 内 SSH 面板可见，确认文件页签与原路径，再直接调用 fileMore。删除等 hidden 和无条件点击。若要专测手动收起再展开，先在稳定 split 下点到 false，再点回 true。`tests/e2e/ssh/workbench.ts:58–65` 有按展开状态开面板的现成写法，本例先断言默认恢复，避免条件点击掩盖回归。保留独立页签及其菜单断言。

## 阻碍与接续

只读分析无阻碍。尚缺 hc02 失败时节点与来源变化时间线、A6 实际 HC 版本和回包及中断后同 PID 证据、P05 回宽状态与独立页签复验。P05 临时 TestProtection 副本只覆盖隔离交互，原生受保护存储另验。

### 未运行项

按派发单未运行单测、E2E、类型检查、lint、构建、打包、安装或截图，未触发真实终端中断。无联网、真实用户数据或凭据读取。以上观察均来自既有原件、源码和本机静态手册，不计新通过。

### 待 Lead 串行验证

在同一候选主树及其对应桌面产物下，沿用原轮隔离环境和 argv 中的受控工具配置。由 Lead 先检查资源，每次只跑一项，结果存入各自新目录。用标题定位，避免修订后行号漂移。P05 需按现候选新建隔离副本，旧 fixture-f6-b 已复制当时的测试和产物。

```powershell
$env:TEMP = 'D:\huhu-win-1214-1bcfae9'
$env:TMP = $env:TEMP
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
$base = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\integration\windows-1214'
$run = 't1fn-' + [guid]::NewGuid().ToString('N')
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g 'hc02 文件标题工作树入口' --workers=1 --retries=0 --output="$base/$run/hc02"
pnpm e2e tests/e2e/agents/homecli-terminal-canvas.spec.ts -g 'A6 收起接回原 Shell' --workers=1 --retries=0 --output="$base/$run/a6"
node "$base/prepare-synthetic.cjs" "fixture-$run"
if ($LASTEXITCODE -ne 0) { throw '隔离副本准备失败' }
pnpm e2e --config="$env:TMP/fixture-$run/playwright.config.ts" tests/e2e/ssh/prototype-workbench.spec.ts -g 'P05 抽屉高度' --workers=1 --retries=0 --output="$base/$run/p05-isolated"
```

在原生存储前置恢复后，单独执行 `pnpm e2e tests/e2e/ssh/prototype-workbench.spec.ts -g 'P05 抽屉高度' --workers=1 --retries=0 --output="$base/$run/p05-native"`。若调整产品中断逻辑，再按影响逐文件运行 `pnpm exec vitest run plugins/homecli/test/sessions.test.ts`、`pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` 和 `pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts`，补真实延迟与拒绝路径。若改动共享树，再单跑 `pnpm exec vitest run packages/ui/test/file-tree.test.tsx`。

## Lead 验收


Lead 已回读三项诊断及原件，验证和实施由主树负责。顾问工作树 2e43e55686c59757e1fbee9674a26071207466ac 未写入，复用会话核查触控。
