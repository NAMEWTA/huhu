# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dg
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\report02.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md、14-versioning.md、17-integration.md，组合票见 2026-12-13-program-system-alignment/tasks/03-sessions.md。由 Lead 维护。
- 执行结果 — done（R5 两处产品修正和定向单测已提交，待 Lead 验证。早前三分栏空屏仍待实测。）

## 成果与运行指针

已核对 Windows 本机默认 Core、HC_TERMINAL_ID、topic.md、清单 t1dg / task02.md / active 及前次回执。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui，基准 b615433a4c63f6b484c30a3f0b4686351382f1bd，提交 cc611e606bbb88caa41014d611eaed5648f326a6。仅提交以下七个文件，提交后 git -c core.symlinks=false status --short 为空。未修改 E2E、SSH、历史或业务报告，未合并、推送，无附件。

- packages/ui/src/components/TerminalView.tsx
- packages/ui/test/terminal-content.test.ts
- plugins/homecli/src/ui/HcMachinesDialog.tsx
- plugins/homecli/src/ui/HomecliModule.tsx
- plugins/homecli/src/ui/ScopedTerminal.tsx
- plugins/homecli/src/ui/WorkspaceCanvas.tsx
- plugins/homecli/test/workbench-motion.test.tsx

证据来自主树 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/17-integration/win-p7-sessions-r5 的 run.log、head 和两份 results/*/error-context.md。R5 候选 5fb5fc24d1c64e742ef1178bb36fd3a6f1390199。另据前两轮日志与 t1dc/report03.md 追查分栏。

1. R5 打开工作区提交详情时，139 → 92 → 57 列，原 72 字符在最后一次缩列后只余 57。节点、终端、代次、控制连接未变，收取总字节一直为 1195。已检查现有 TerminalView、FitAddon 和锁定的 @xterm/xterm 6.0.0。Buffer._reflowSmaller 默认跳过光标行，随后 resize 裁短行，没有主机重绘时会丢掉行尾。本次使用内置 reflowCursorLine，按 homecli.machines.list 返回的 Engine 本机 local.os 限定 win32 和本机 shell，覆盖分栏与本机预览。经现有显示偏好通路生效，不改终端生命周期、回滚配置、输入、PTY 尺寸或附着协议。远端、Agent、SSH 及未知平台保留默认行为。未设置 windowsPty 的构建号，它会改变历史与行高调整策略，现有接口也未提供对应系统构建号。
2. R5 在机器管理 Escape 后等待入口归焦超时。源码中打开准备也进入 action，Dialog.busy 和 closeMachines 的 pending 都会拦截关闭，R5 未记录当时请求是否仍在途。现将准备请求独立出来，准备中禁用业务操作，允许关闭并取消本轮等待，迟到结果不覆盖重开的窗口。继续复用原生 Dialog 和已有 returnFocusRef。添加、改名等实际写入期间仍阻止关闭。
3. 单测覆盖真实 xterm 缓冲的长提示符、有无未提交草稿、反复缩放及后续输出顺序，宿主信息到达时保持节点、混合 Shell 与 Agent 分栏的策略，以及准备中退出归焦、迟到响应与写入保护。按主树 Modern Web Guidance 做了 search 与 retrieve，沿用既有对话框和布局测量路径。

## 阻碍与接续

### 剩余缺口

- R5 在分栏建立前就停止。第一轮切回后第二栏空白、第二轮第三栏首次提示符空白均缺当时首批字节与网格。此次覆盖缩列导致提示符或草稿被裁的路径。仅改变行数或新附着未收到可画数据时，不能据此认定同因或已解决。核过 terminal-bridge.ts 与 herdr-client 的早到帧缓存，保留校验同代后才调整 PTY 的顺序。沿用 task01 的 [p7-terminal]、[p7-drafts]，按连接序号、first-data、control、resize、屏幕字符数和原栏命中区分新附着与持续缩列。
- 需在实际 Windows ConPTY 核对图谱收放、三栏放大还原、切回后的可见草稿、光标列和继续编辑。xterm 6 的缩列逻辑会限制光标横坐标，单测仅核对光标所在行、完整行内容和后续换行输出，不能证明真实 Shell 的下一次行内编辑位置。未用补写文本、模拟输入或控制序列纠正位置。

### 未运行项

Lead 独占验证额度，未运行单测、E2E、类型检查、lint、构建、打包、截图或独立 Core 探针，未安装依赖。本次没有通过结果。

### 待 Lead 验证命令

在整合上述提交的候选上先核对 AGENTS.md 的单任务额度、内存和磁盘，记录隔离 HC 版本。以下逐项串行执行。E2E 仅选「两个独立仓库」与「Space 操作」，保留原长路径和默认 Shell。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm.cmd exec vitest run packages/ui/test/terminal-content.test.ts --maxWorkers=1
pnpm.cmd exec vitest run packages/ui/test/terminal-view.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run plugins/homecli/test/workbench-motion.test.tsx -t '机器管理|添加机器|Windows Engine 本机 Shell' --maxWorkers=1
pnpm.cmd exec vitest run plugins/homecli/test/workspace-canvas.test.tsx --maxWorkers=1
$run = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration' ('win-p7-sessions-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run
git -c core.symlinks=false rev-parse HEAD | Set-Content -Encoding UTF8 "$run\head"
git -c core.symlinks=false status --short | Set-Content -Encoding UTF8 "$run\changes"
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path $run 'product'
pnpm.cmd e2e tests/e2e/workflows/p7-sessions.spec.ts -g '两个独立仓库|Space 操作' --workers=1 --retries=0 --trace=off --reporter=list --output "$run\results" 2>&1 | Tee-Object -FilePath "$run\run.log"
$LASTEXITCODE | Set-Content -Encoding UTF8 "$run\exit"
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。
