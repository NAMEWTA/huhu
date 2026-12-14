# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dg
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\report01.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md、14-versioning.md、17-integration.md，组合票见 2026-12-13-program-system-alignment/tasks/03-sessions.md。由 Lead 维护。
- 执行结果 — done（按派发约定先交诊断提交。两处 Windows 失败仍待 Lead 实跑定位，产品未签收。）

## 成果与运行指针

已核对 Windows 本机默认 Core、HC_TERMINAL_ID、topic.md 及清单 t1dg / task01.md / active。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。基准 f4900831ff70c518722b40ac720f3722b7b3f86b，提交 b615433a4c63f6b484c30a3f0b4686351382f1bd。唯一文件为 tests/e2e/workflows/p7-sessions.spec.ts。提交后 git -c core.symlinks=false status --short 无改动。未合并、推送或改业务报告，无附件。

已读共享根 t1dc/report03.md 与主树 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/17-integration 下 win-p7-sessions、win-p7-sessions-r2 的 run.log 及两例对应的 results/*/error-context.md。双仓两轮均在返回后只显示路径，末尾提示符和草稿均不可见。三栏首轮为切回后第二栏空白，次轮为第三栏首次提示符未出现，尚未输入第三份草稿。

- 双仓按文件栏、变更、两处图谱列表和展开详情、返回、审阅、离开模块、隐藏和返回逐段核对。保留预览、提交图谱、焦点、工作区与资料库快照、裸库引用和操作计数断言。
- 三栏按新增会话集合差绑定原窗格、终端与进程代次。逐次在分割后、输入前后、放大前后、还原、取消全部关闭及切回时核对。确认离开原 Space 后再返回，复核分隔比例、可见各栏的完整草稿及唯一性。两例仅在取得控制、首屏可读并聚焦目标输入框后逐字输入一次。保留 Windows 提示符、原路径、Shell、视口及原有草稿断言，不发送回车，不回填。历史与 SSH 用例未改。
- 复用 workbench-baseline.spec.ts 的 WebSocket 观察和 homecli-terminal-canvas.spec.ts 的节点比对方式。已按主树 Modern Web Guidance 做 search 和 retrieve，区分布局稳定、可渲染和视口相交。桌面版本以主树 program.md 的 Electron 44.9.1 / Chromium 152.0.7977.167 为据。

## 阻碍与接续

### 日志判读及剩余缺口

查看新 run.log 中的 [p7-terminal] 与 [p7-drafts]。前者按隔离会话记录连接序号、请求网格、控制模式、首批非空数据、累计字节及 resize / close 顺序。后者按阶段记录窗格、原节点和代次比对、可见尺寸、渲染行数、焦点、光标行、提示符和草稿命中。firstMissing 是本阶段首次采样到已输入草稿暂缺的栏号（从 1 起），结合阶段末 screen.draft、hits 和断言结果区分短暂重绘与持续失败。新输入、重附着期间的初始空白不计入 firstMissing，单看对应阶段的首屏及草稿结果。新增日志不保存命令、终端正文、控制凭据或原始帧。

HomecliModule.tsx 展开图谱详情会改变检查器宽度。TerminalView.tsx 经 fit.fit() 调整网格，所用 @xterm/xterm 6.0.0 的 Buffer.ts 在缩列时默认跳过光标行重排，随后裁短行。这能解释路径后半消失的可能机制。旧日志缺实际网格和后续重绘，尚无法确定触发点。跨 Space 允许新节点重新附着，open 也不能证明首屏已绘制。若同代同节点缩列后首次丢字，先对照 resize 前后字节及光标行。若首屏空白，区分是否取得控制、是否收到数据、是否已显示字符。网格是客户端请求值，光标行取可见 DOM 和未聚焦时的输入框位置，不能代替 HC 实测 PTY、xterm 活动缓冲或 Shell 编辑缓冲。未据猜测改变产品重排、附着或写入行为。待 Lead 返回首次失败阶段及脱敏日志后决定产品修正与配套单测。

### 未运行项

按 task01 由 Lead 独占验证额度。本次未跑任何验证，包括单测、E2E、类型检查、lint、构建、打包、截图或独立 Core 探针。未安装依赖。未新增产品代码或单测，不能将本次交回计为两例通过。

### 待 Lead 串行验证

在包含上述提交和主树其他修正的候选上，先按 AGENTS.md 核对验证额度、内存与磁盘，记录候选 SHA、差异和隔离 HC 版本。只选「两个独立仓库」和「Space 操作」，用新的证据目录保留输出。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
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
