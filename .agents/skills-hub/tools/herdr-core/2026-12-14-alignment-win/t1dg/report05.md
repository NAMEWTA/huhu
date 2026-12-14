# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dg
- task — task05.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\task05.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\report05.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md、17-integration.md 及 2026-12-13-program-system-alignment/tasks/03-sessions.md，由 Lead 维护，本次未编辑
- 执行结果 — done（已交回诊断与定向单测，第三栏首屏空白原因待 Lead 实测，未修改产品）

## 成果与运行指针

已核对 HC_TERMINAL_ID、topic.md 和 manifest.tsv，Windows 本机 Core t1dg / task05.md / active。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui，基准 a91ae144f3dd77c8b1aafb965d33ae99eb422caf，提交 29680a4a76332a8725a05c3521e1fa94eb7cb19b。提交后工作树干净。未合并、推送或清理，无附件。已按主树 zh-modern-web-guidance 检索 scroll element into view 和 observe element visibility，读取 scroll-target-on-load、js、accessibility、performance、efficient-background-processing。

### 既有证据与判断

核对 t1dh/report04.md、U09 记录和主树 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration\win-p7-sessions-r6 下的 head、argv、run.log、product/homecli-split.json。R6 候选 5b41be61a543cf8cc210797f8a232e148f6173b3 的双仓用例通过，Space 操作失败。第三栏仍为同一终端、代次与节点，active，输入框未聚焦，control 已收 427 字节，请求 64×13，宿主 516×225，painted 为 -1，字符数为 0。上栏同为 64×13，有 68 个字符，草稿命中为 0/1/0。旧 visible 只检查宿主相对窗口的位置及样式，不能确定终端屏幕是否被祖先裁剪。

粗指针下两个最小叶高加组头与间距共 676 px，下栏相对上栏偏移约 360 px。按双栏资料推算，若画布范围为 y=441..803 且 scrollTop 为 0，屏幕从 y≈523 下移至 y≈883，在 900 px 高窗口中仍有 17 px，却可能与画布完全无交集。滚到底也可能将上栏屏幕推离画布。这是单测采用的假设几何。R6 未走到三栏截图，缺少当时的组内滚动及实际交集。xterm 6.0.0 的 RenderService 对 .xterm-screen 使用 IntersectionObserver，离屏暂停绘制、进入后刷新，符合这一假设。现有资料仍无法排除 HC 首包或 ConPTY 小网格下的输出差异，故保留画布、Shell、焦点与输入实现。

### 提交文件

- plugins/homecli/test/fixtures/terminal-visibility.ts 计算窗口、画布和外层容器裁剪后的屏幕、首行、光标行交集，结合原生观察结果确认正面积。仅在下栏确实离屏、上栏可见且有足够滚动余量时，计算能露出下栏首行并保留上栏交集的对照位置。
- plugins/homecli/test/workspace-canvas.test.tsx 增加“三栏粗指针画布能区分窗口内的下栏和实际露出的屏幕，失败对照仍保留上栏”。使用嵌套画布及模拟几何，覆盖边缘零面积、缺少观察值、行程不足、对照位置和滚到底遮住上栏等情况，检查节点与焦点。此用例不能代替 Windows 实测。
- tests/e2e/workflows/p7-sessions.spec.ts 在原双帧采样中观察实际 .xterm-screen。[p7-drafts] 的 first 和 screen 分别记录首样与末样，含窗口、外层、画布、终端视口滚动和尺寸、栏位与各行矩形、焦点类别、原生观察与计算交集。提示符与切回检查各可见栏，输入和放大检查目标栏的正面积交集。保留原首次可见、上栏草稿、提示符、输入、逐草稿唯一性、焦点、终端与代次、放大还原断言。新增诊断不输出终端正文、草稿原文或原始报文。

第三栏首屏断言失败后，若仍为空白、连接已有字节、节点稳定且满足裁剪对照条件，才记录 [p7-clip-before] 并仅改变当前画布 scrollTop，连续采样 entering 和 after，输出 [p7-clip-after]。不抢先滚动，不触发输入、聚焦、改尺寸或主动刷新。结束时在节点与滚动位置仍匹配的前提下恢复原位置，始终抛回原失败。对照出现提示符也不能算通过。

## 阻碍与接续

### 剩余缺口

请 Lead 对比 [p7-drafts] 的 geometry.observed、canvas、main、intersection 和 [p7-clip-before/after]。如第三栏从无交集变为有交集，且 sameNode、sameTerminal、sameGeneration、sameConnection、sameBytes、sameRequestedGrid、sameFocus 均保持，随后出现绘制与提示符，上栏仍可见，则支持裁剪假设。后续可据此在画布布局完成时仅对当前活动栏做最小范围滚动，保留上栏与已有焦点，并复查切回和还原。若已相交仍空白，或进入后仍未绘制，需进一步区分同代次的 HC 数据到达、xterm 写入及绘制事件，仅采集计数与时序。未出现对照日志时先看末样是否满足条件，不据此判定原因。

### 未运行项

按 task05 由 Lead 独占验证额度。本人未运行任何验证，包括新增定向单测、Playwright、类型检查、lint、截图和全量套件，未安装依赖或构建。上述 R6 结果均来自旧记录。此提交待验证，U09 尚未验收。

### 待 Lead 验证命令

Lead 将提交整合到主树候选后，按 AGENTS.md 检查资源和唯一验证名额，沿用 R6 的隔离 HC 环境与 Windows 场景，记录实际 HC 版本。先运行定向单测，完成后再按 E2E 启动门槛复查资源，串行运行双仓和 Space 操作。新目录单独留存日志。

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
~~~

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。
