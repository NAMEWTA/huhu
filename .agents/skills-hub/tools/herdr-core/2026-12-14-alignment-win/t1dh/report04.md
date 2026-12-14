# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dh（Windows 本机默认 Core，外部 Lead）
- task — task04.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dh\task04.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dh\report04.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md、17-integration.md，组合票 2026-12-13-program-system-alignment/tasks/03-sessions.md。留给 Lead，未编辑。
- 执行结果 — done（只读顾问意见，待实测定因）

## 成果与运行指针

**首选排查下栏被画布裁掉，xterm 暂停绘制。** 最有区分力的操作是在第三栏空白时只滚动画布，让其真实屏幕进入画布。保持原节点、64×13、控制连接、代次和累计字节不变。若随即出现原提示和光标，先修分栏就位时的滚动。无需更改 HC 协议或要求 Shell 重绘。这是可证伪的优先判断，R6 尚未记录实际裁剪交集。

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，alignment/wiki 基准 1f0c19b5a7fe08ed60e5cc428921da7e3796247e。按任务只读主树 D:\Document\code\huhu 的 1f616dae286ce67b488b6ea0260e4f1be5d3b315。收尾主树已到 2cdef183fce37450889fa45c98c9b0b2bc579aed，所查路径无后续提交。无仓库改动、无交付提交，仅本回执，无附件。

### R6 已证实

原件根为主树 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/17-integration/win-p7-sessions-r6。已读 head、argv、exit、report.json、run.log、Space 的 error-context.md 及 product/homecli-split.png、同名 JSON。R6 head 为 5b41be61a543cf8cc210797f8a232e148f6173b3，与指定主树之间，所查 HomeCLI、herdr-client、TerminalView、相关基础样式和 P7 脚本无提交差异。目录没有 changes 文件，无法追认当时所有未提交状态。对照 t1dc/report03.md、t1dg/report02.md 和主树 U09、组合 03。

- run.log 43–73、78–106 与 error-context 15–32。双仓通过，Space 失败，exit 1。前两栏分别以 139×19、65×19 请求，首包时均报告 16 行，随后到 15 行。各收到 427 字节即显示 52 字符。第三栏自 attach 至关闭只见 64×13，首包 427，随后 control，到超时仍只有 427。第三栏节点、终端和代次相同，active、visible、stable 均真，focused 假，painted 为 −1，chars 为 0。此时第二栏也为 64×13，保有 68 字符及唯一草稿。第一栏为 64×34，草稿也在。第三栏未输入，放大、还原、切回均未执行到。
- tests/e2e/workflows/p7-sessions.spec.ts 372–400、422–455、473–485、514–526。bytes 计 WebSocket 二进制接收量，等长不能证明同内容、同快照或已解析。cols 从 URL 和发出的 resize 取，读屏又直接复用它，不能证明 HC 已切到该列数。rows 是 DOM 行数，chars 取行文本，cursor 0 可由 IME 位置推算。visible 只看外层宿主矩形与窗口及 checkVisibility，stable 只比两帧宽高。二者都没有测祖先裁剪。脚本先等非空再聚焦，不能指望后续 focus 把首屏滚进来。

### 为什么先查画布

1. 现有双栏原图为 1440×900，Electron 44.9.1 / Chromium 152。图中画布大约从 y=441 到 803，高 362，JSON 中查找按钮及首行输入区从 y=523 开始。plugins/homecli/src/ui/WorkspaceCanvas.tsx 39–77、220–237、263–274，homecli.css 80–110、212–236 和 packages/ui/src/styles/tokens.css 33、142–153 给出可复算的数值。粗指针下叶高下限 284、分隔 44，纵向最小高度为 284×2+64+44=676。等分后每叶 316，下叶相对上叶偏移 360。R6 三栏主机高度恰为 585 和 225，差值也是 360。
2. **推算，非三栏实测。** 若滚动位置未变且顶部布局沿用双栏，第三栏文字区起点约 523+360=883，小于窗口底 900，却超出局部画布底 803 约 80 像素。画布 overflow:auto，故可同时出现脚本 visible 真、真实屏幕交集为零。R6 没有生成第三栏成功后的 homecli-panes 图。不可把双栏图当作失败现场。
3. 本机 @xterm/xterm 6.0.0 的 src/browser/CoreBrowserTerminal.ts 430–431、478、504–508，services/RenderService.ts 119–152、278–287，renderer/dom/DomRenderer.ts 304–318、441–460。观察目标是 .xterm-screen。无交集时刷新记为待全刷，重入才恢复绘制。行容器存在、IME 已定位，仍可能没有文字和光标节点。这也解释了为何之前画过的第二栏可保留文本，新建下栏却空白。按主树 Modern Web Guidance 完成 search、retrieve，另对照 [xterm 绘制服务](https://github.com/xtermjs/xterm.js/blob/6.0.0/src/browser/services/RenderService.ts) 与 [checkVisibility 的限制](https://developer.mozilla.org/en-US/docs/Web/API/Element/checkVisibility)。
4. HomecliModule.tsx 534–542、710–716 在放置后请求焦点。若 textarea 未挂载，外层 pane 获焦也能清掉请求。WorkspaceCanvas.tsx 84–104、232–237、388–393 只在终端正文获焦或已有正文焦点重排时调用 revealTerminalPane。激活叶、焦点落在叶外壳和正文真正获焦是三个状态。R6 没记 activeElement 的实际落点，尚不能确定触发了哪条分支。

### HC、行数与 Windows 的独立判断

- plugins/homecli/src/engine/sessions.ts 749、1012–1026，terminal-bridge.ts 248–303，packages/herdr-client/src/client.ts 319–373。run 未传 size。控制端 attach 传 0×0 保持原尺寸，先核对 Core、terminal.get，再核对 attach 返回的进程，之后才发 RESIZE。早到 DATA 有缓存，注册 onData 时可先发给 Web，再发 control。交换注册顺序不会重做已生成的首屏。第三栏没有浏览器 resize 记录，桥仍会发一次真实 PTY resize。
- R6 未记录实际 HC 版本或初始网格。以 [HC v0.1.23 启动](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/crates/herdr-core/src/api/run.rs#L105-L109)、[附着和尺寸处理](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/crates/herdr-core/src/viewers.rs#L391-L416) 和 [首屏序列化](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/crates/ghostty-vt/src/lib.rs#L704-L752) 为机制对照。省略 size 走 headless 配置，不能把默认值当现场值。控制附着先 apply_size，零尺寸不改变网格，随后 first_paint 排队。首屏含控制序列、屏幕、光标等。后发 resize 更新屏幕并通知 holder，替换绘制通知面向显式订阅的观察端。不可假定控制端会收到第二幅快照。[Windows 适配](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/crates/herdr-core/src/platform/windows.rs#L1077-L1084) 调用 ResizePseudoConsole，调用完成不能证明终端已输出重绘字节。
- 旧网格快照直接在短网格解析仍有风险。xterm common/InputHandler.ts 714–724 在下边界换行会滚动，common/buffer/Buffer.ts 206–218、304–314 中缩行与缩列分开。reflowCursorLine 处理列变化。第三栏没有证据表明收包后从 16 缩到 13，第二栏真实缩行后草稿仍在。不能据此认定 13 行必然丢字，也不能从 427 推出有多余换行。未见后续字节，仅能说明本次没有可依赖的下行补画。

## 阻碍与接续

### 最小定因和修正顺序

1. **先做一次纯滚动对照。** 保持原失败断言，另外在同一阶段记录 canvas 的 clientHeight、scrollHeight、scrollTop，第三栏 .xterm-screen 与画布、窗口的纵向交集及原生 IntersectionObserver 的 isIntersecting。只改变该 canvas.scrollTop，让下栏首行和正文进入可视区，禁止聚焦、输入、重连、改尺寸或调 refresh。若相同字节数下重新绘出提示，定位到可见性。若必须保持原失败原件，先保存失败观测，再在诊断分支滚动，诊断不算通过。
2. **若获证，最小产品改动在 WorkspaceCanvas。** 新分栏就位、还原或切回 Space 时，按 active 对应的非隐藏叶与当前 session 确认 running 和已测量，复用 revealTerminalPane 使有效正文可见。不要仅依赖 activeElement 已在正文里。优先尊重已有正文焦点，排除隐藏缓存、过期放置和后台工作区，仅对目标变更或首次就绪执行一次，不随输出抢滚动或焦点。保留现有分隔比例、触控尺寸、终端实例、输入所有权及缩列处理。
3. **不能把空白移到上栏。** 若整叶滚到底会使上栏完全离开画布，首次布局可只滚至下栏首行及输入区可见且保留上栏屏幕交集，实际焦点进入后仍走原有完整露出逻辑。切回 Space 的新节点尤其要核实。对确实不能同时容纳的窗格，沿用 ui09-professional-tracks.spec.ts 23–37 的局部滚动思路，逐栏滚入后核对真实屏幕和同一身份，再恢复原活动栏。新增栏在用户干预前必须可见。保留原有首次提示、逐字输入、草稿唯一性、还原、取消和原 Space 回读的所有断言，不能靠测试先帮新栏滚动来验收产品。
4. **若持续有交集但仍为空**，只补第二个观测点。在同一实例首包 term.write 完成回调与 onRender 处，记录真实网格、buffer.active 的 baseY、viewportY、cursorY、可见行与回滚区非空计数，和 DOM 计数。缓冲有字才查绘制。缓冲也空或文字只在回滚区，才对照同代 attach 返回尺寸、实际 HC 版本、首包解析及 resize 后同代 HC 当前屏幕非空计数。在隔离夹具内将同一首包仅在内存按源网格与 64×13 分别解析，比较先解析后缩行和直接在短网格解析。禁止保存原字节、目录、提示内容和草稿。
5. 若仅短网格解析丢字，优先让新建本机 Shell 在能准确预知目标网格时使用真实 terminal.run.size。已有会话或无法预知时，保留 0×0 与两次身份核验，需保证同代实尺寸快照和后续增量有明确边界后才切换输出，不能截首帧、合并两份首屏或从 terminal.read 补字。若 HC 屏幕本身也为空，再追 holder 与 ConPTY 时序。现有证据不足以先改桥。禁止回车、补键、改 Shell、缩短路径、强制行数、模拟提示或绕过校验。

### 未运行项与待 Lead 验证命令

依 task04 未运行任何验证、HC 探针、应用、单测、E2E、构建、安装或截图。以上只读分析未复现故障。Lead 在资源门槛满足、隔离 Core 与候选就绪后逐项串行执行，记录真实 HC 版本。建议补一条正文未获焦、粗指针上下分割及切回时的画布可见性回归。首轮沿用原窗口、默认 Shell、长路径和零重试。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm.cmd exec vitest run plugins/homecli/test/workspace-canvas.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run packages/ui/test/terminal-view.test.tsx --maxWorkers=1
$run = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration' ('win-p7-sessions-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path $run 'product'
pnpm.cmd e2e tests/e2e/workflows/p7-sessions.spec.ts -g '两个独立仓库|Space 操作' --workers=1 --retries=0 --trace=off --reporter=list --output "$run\results"
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。
