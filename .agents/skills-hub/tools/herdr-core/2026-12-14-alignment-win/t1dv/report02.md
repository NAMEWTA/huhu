# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dv
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dv\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dv\report02.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md、17-integration.md，关联 2026-12-13-program-system-alignment/tasks/03-sessions.md。由 Lead 维护，未编辑。
- 执行结果 — done（实施交回，所有验证和验收待 Lead）

## 成果与运行指针

已核对本机默认 Core 的 HC_TERMINAL_ID、hc get、topic.md 与 manifest.tsv，t1dv / task02.md / active。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。基准 82d80e66f5865859e2b0ba5c2be873871dd29660，提交 e503883031ad4414aa60e85cda380a5f7c2ea045。仅列名提交下述 7 个文件。提交后 git -c core.symlinks=false status 显示工作树干净。未派发、合并、推送、清理或改动其他人的文件。观察从终端交回，无附件。

依据 [首轮诊断](report01.md) 和主树 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/17-integration/win-p7-cursor 的 head、run.log。旧候选 0adf9d23226e080e97ef89b23e719cf6d1f9fc43 三个 64 列首屏均有 193G 和 1;69H。按主树 Modern Web Guidance 执行 search 与 retrieve，保持二进制流由 xterm 增量解析。

- plugins/homecli/src/engine/terminal-bridge.ts 仅在 Windows 本机 Shell 控制连接中，于原 0×0 附着回执通过身份和进程代次检查后，先发实际 cols、rows，再交付缓存首屏和实时数据。复用原来的单条连接、resize、背压、租约及撤权流程。观察者、远程与 Agent 不发此消息。
- packages/ui/src/components/TerminalView.tsx 区分首屏解码网格和真实测量目标，临时尺寸不回发 PTY。切离、断连、卸载时解除临时处理。保留原来的关闭及重新附着，未新增订阅、进程、按键或历史副本。
- packages/ui/src/components/terminal-shell-grid.ts 在 HC 首屏源网格消费 VT。用 xterm CSI 解析器识别 [HC 首屏的 9001h/l 边界](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/crates/herdr-core/src/viewers.rs#L497-L518)，在同一帧后续字节前恢复目标尺寸。后续分屏、放大与还原使用同一重排逻辑。以 xterm marker 固定逻辑行起点，按真实 cursorX/Y 和软换行格数换算偏移。只在普通缓冲且锚点仍有效、位置可表示时同步更新。未读取草稿正文或推算末尾。
- packages/ui/src/components/terminal-content.ts 提取现有宽字符换行填充判断，光标、搜索及高亮共用。
- packages/ui/test/terminal-content.test.ts 补原缩放用例的列断言，新增 200×120 → 64×13、139/65/64 往返、末尾与中间两处插入点、跨帧 CUP 和 9001、同帧后续输出、宽字符及无输入检查。
- plugins/homecli/test/terminal-bridge.test.ts 覆盖错代拒绝、早到首屏顺序、0×0 和真实 resize、观察者及 Agent 隔离。
- tests/e2e/workflows/p7-sessions.spec.ts 保留原逐栏重新附着及完整性断言，在 Windows 三栏阶段提前检查已输入草稿的真实光标，包括放大、还原和离开前。未延长时限或增加补偿输入。

## 阻碍与接续

### 剩余缺口

实施无阻碍。尚无本提交的运行结果。请独立审查两个依赖点。其一，HC 附着回执提供真实网格且首屏带 9001h/l，消息限制在 2–500 列、1–500 行。其二，xterm 6.0.0 公共缓冲只读，局部使用 _core.buffer.x/y 同步修正重排偏移，避免将控制字节插入正在解析的流。升级 xterm 须复核。中间光标使用真实 xterm 单测覆盖，真实 Windows Shell 仍待实测。请确认三栏在原终端原代次各出现一次，切出释放输入权，返回三栏的 focused 及 screen 均为 cursorAtEnd，原 68 格、64 列场景应为零基 (1,4)。另核对放大和还原、跨帧后续输出、滚动历史以及其他授权视图接管。

### 未运行项

按 task02 将验证额度全部留给 Lead。未执行单测、E2E、类型检查、lint、视觉取证、探针、安装、构建或打包。旧候选取证不计作通过。

### 待 Lead 验证命令

主树整合后逐项检查资源、串行执行。沿用默认 Shell、隔离 Core、原窗口和长路径，更新桌面候选后用新目录记录。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm.cmd exec vitest run packages/ui/test/terminal-content.test.ts --maxWorkers=1
pnpm.cmd exec vitest run packages/ui/test/terminal-view.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run plugins/homecli/test/terminal-bridge.test.ts --maxWorkers=1
pnpm.cmd --filter @huhu/ui typecheck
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
