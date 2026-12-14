# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dr
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dr\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dr\report01.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md、17-integration.md，关联 2026-12-13-program-system-alignment/tasks/03-sessions.md。均由 Lead 维护，未编辑。
- 执行结果 — done（交回画布定位修复和逐栏诊断，重新附着的草稿及光标尚待 Lead 实测）

## 成果与运行指针

已核对本机默认 Core、HC_TERMINAL_ID、hc get、topic.md 和 manifest.tsv，身份为 t1dr / task01.md / active。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui，基准 25ce02eeb4b99fc934a39ebc12d85e685690083d，提交 82d80e66f5865859e2b0ba5c2be873871dd29660。仅提交以下三份文件，提交后 git -c core.symlinks=false status 显示工作树干净。无派发、合并、推送、清理或附件。

- plugins/homecli/src/ui/WorkspaceCanvas.tsx — 复用 revealTerminalPane。仅当分栏高于画布、xterm 输入框获焦且存在可测量的绘制光标时，按光标所在行调整画布和外层主区域。避免键盘从右上切到左栏时对齐底边，把当前输入行卷出视口。普通分栏、首屏预定位及无绘制光标时沿用原逻辑。
- plugins/homecli/test/workspace-canvas.test.tsx — 新增三栏键盘切换单测，覆盖右下到右上、左栏和返回右下，以及直接从右下切入左栏。检查焦点、原输入节点、已可见行保持和被裁切行重新露出。
- tests/e2e/workflows/p7-sessions.spec.ts — 切回时先核对原活动第三栏，再按画布已有快捷键 Alt+ArrowUp、Alt+ArrowLeft、Alt+ArrowDown，依次定位第二、第一栏并返回第三栏。共用原有 15 秒期限。逐栏检查原窗格、输入焦点、控制权、网格、真实屏幕交集及完整光标行可见性。保留全屏能容纳时的同时可见检查。聚焦采样及最终三栏均要求各自完整命令、唯一标记、无串栏、光标位于草稿末尾。定位前后核对会话、终端和代次。保留原比例和启动数检查。此次切回路径未注入滚动、预填、输入或延时，未复用首次第三栏首屏失败后的滚动对照。

观察从终端交回。已按主树 Modern Web Guidance 执行 search 与 retrieve，沿用现有原生交集观测和画布键盘入口。参考 t1dg/report06.md、主树原票及 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration\win-p7-sessions-r8 下的 head、argv、run.log 和 results 内的 error-context.md。以下数字均来自旧候选 ff0e2da7b702e1b56f13c249f96baa6723d57d4e。

1. 离开前和切回后画布均高 362，内容高 676，scrollTop 为 314。第二栏屏幕底边 y=430 在画布顶边 y=441 之上，原生交集为零。离开前已有绘制内容，切回后新挂载读取为 0 字，尚不能据此判定丢失。上下两栏对应输入行间距 360，完整行高 17，至少需 377 才能同时看全。原断言还要求所有屏幕同时有交集，在原活动栏获焦、底边已对齐的位置不成立。
2. 三栏重连均为原终端和原代次，第二次连接各收到 477 字节并取得 control。第一、三栏同为 64 列，各 68 字符，自己的标记仅出现一次。离开前绘制光标行索引为 1，切回后为 0。第三栏已获焦且首行完整可见，裁切不能解释它的光标行变化。原检查只向光标行上方拼接满宽行，无法单凭标记和字数证明整条命令仍在，也不能证明光标正确。

## 阻碍与接续

### 剩余缺口

实施交回无阻碍。尚未确认切回后三份完整命令和输入光标是否均恢复。未改 Shell、HC 字节流、控制协议或 xterm 的光标，不根据标记推算或移动真实插入点。请 Lead 对照 [p7-drafts] 中 first、focused 和 screen 的 hits、draftEnd、painted、column、cursorAtEnd 及交集。行列从零起算，不记录终端正文。若第二栏在获焦后绘制且命令完整，可区分之前的未绘制与草稿缺失。若 draftEnd 存在但 cursorAtEnd 为假，用例仍失败，须继续定位重新附着的光标还原环节。若 draftEnd 为空，需排查命令缺字或断行。不得将 R8 或本次诊断交回计为通过。

### 未运行项

task01 将所有验证额度留给 Lead。未运行单测、E2E、类型检查、lint、视觉取证、安装或构建。独立审查和最终验收由 Lead 安排。

### 待 Lead 验证命令

主树整合并更新桌面候选后，按 AGENTS.md 逐项检查资源并串行执行。沿用 R8 默认 Shell、临时目录、隔离 Core 和窗口。保留新目录中的候选版本、操作记录和失败上下文。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm.cmd exec vitest run plugins/homecli/test/workspace-canvas.test.tsx --maxWorkers=1
pnpm.cmd --filter @huhu/plugin-homecli typecheck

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
