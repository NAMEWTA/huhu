# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dg
- task — task06.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\task06.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\report06.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md、17-integration.md 及 2026-12-13-program-system-alignment/tasks/03-sessions.md，由 Lead 维护，本次未编辑
- 执行结果 — done（画布修复与单测已提交，待 Lead 验证）

## 成果与运行指针

已核对 HC_TERMINAL_ID、topic.md、manifest.tsv，Windows 本机 Core t1dg / task06.md / active。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。基准 29680a4a76332a8725a05c3521e1fa94eb7cb19b，提交 25ce02eeb4b99fc934a39ebc12d85e685690083d。仅提交以下两份文件，提交后工作树干净。未合并、推送或清理。观察从终端交回，无附件。

依据 t1dh/report04.md 及主树 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration\win-p7-sessions-r7 的 head、argv、run.log。R7 候选 bd2919602cbdbff75d31399430bcce9cd0223493 双仓通过，Space 操作在第三栏首屏失败。第三栏焦点在外壳，屏幕起点 y=883，落在画布 y=441..803 之外。原断言失败后画布从 0 滚至 199，第三栏交集从 0 增至 119 px，上栏仍有 104 px。随后出现光标和 52 字符真实提示，节点、连接、终端、代次、427 字节、64×13 请求网格与焦点不变。此对照支持修复局部裁剪，未计作通过。

- plugins/homecli/src/ui/WorkspaceCanvas.tsx 复用画布测量与 revealTerminalPane。活动分栏可见、已测量且对应会话运行时，在 xterm 输入框挂载前即可按正文区域定位。向下滚动时露出正文前半段，给上栏留出可见空间。只调画布，不主动移焦。跳过隐藏缓存、后台、放大状态和未就绪会话。已有正文焦点优先，外壳接到移交焦点时可补定位。正文获焦时保留原末行和外层滚动处理。使用位置、尺寸和标识等稳定值，避免会话列表刷新撤销手动滚动。
- plugins/homecli/test/workspace-canvas.test.tsx 按 R7 粗指针与三栏几何新增两项回归，覆盖延迟运行、外壳获焦、首行与上栏交集、手动滚动、正文获焦后末行、零尺寸后重新测量、切回、活动栏变更、放大还原、旧栏移交焦点和终端节点保持。模拟几何仅用于单测。

已按主树 Modern Web Guidance 完成滚动与键盘焦点的 search 和 retrieve。未改 Playwright、首屏判定、提示符、输入、草稿约束、Shell、权限或 HC 协议，未预填内容或新增测试代滚。

## 阻碍与接续

### 剩余缺口

实施无阻碍。待 Lead 在整合候选沿用 R7 窗口、默认 Shell、长路径及隔离 Core 实测。检查 [p7-drafts] 第三栏首屏在输入前即有真实交集与提示，上栏仍有交集，原有草稿唯一。放大、还原、取消和切回原 Space 后复核焦点、终端与代次、分隔比例和草稿。失败后的 [p7-clip-after] 对照不得充当验收证据。另需 Lead 按原票完成同视口视觉复核与独立审查。

### 未运行项

task06 将全部验证留给 Lead。本人未运行任何单测、E2E、类型检查、lint、截图、构建或安装。以上 R7 数据来自先前候选，本次提交尚无实测结果。

### 待 Lead 验证命令

主树整合后按 AGENTS.md 在每项启动前检查内存、磁盘和验证名额，逐项串行执行。优先跑定向单测和原 Windows 双仓、Space 用例，另列 Web 嵌套分屏回归。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm.cmd exec vitest run plugins/homecli/test/workspace-canvas.test.tsx --maxWorkers=1

$run = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration' ('win-p7-sessions-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run
git -c core.symlinks=false rev-parse HEAD | Set-Content -Encoding UTF8 "$run\head"
git -c core.symlinks=false status --short | Set-Content -Encoding UTF8 "$run\changes"
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path $run 'product'
pnpm.cmd e2e tests/e2e/workflows/p7-sessions.spec.ts -g '两个独立仓库|Space 操作' --workers=1 --retries=0 --trace=off --reporter=list --output "$run\results" 2>&1 | Tee-Object -FilePath "$run\run.log"

pnpm.cmd e2e tests/e2e/workflows/ui09-professional-tracks.spec.ts -g 'Web HomeCLI 嵌套分屏' --workers=1 --retries=0 --trace=off --output "$run\web-results"
~~~

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。
