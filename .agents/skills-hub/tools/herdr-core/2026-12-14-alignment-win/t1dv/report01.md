# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dv
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dv\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dv\report01.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md、17-integration.md，关联 2026-12-13-program-system-alignment/tasks/03-sessions.md。由 Lead 维护，未编辑。
- 执行结果 — done（U09 独立只读诊断交回，产品修复与实测待 Lead）

## 成果与运行指针

本机默认 Core，hc 0.1.23。HC_TERMINAL_ID、hc get、topic.md 与 manifest.tsv 一致，t1dv / task01.md / active。D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，alignment/ui 基准和 HEAD 均为 82d80e66f5865859e2b0ba5c2be873871dd29660。仅发布本回执，无产品改动、提交、派发、合并、推送、清理或附件。按主树 Modern Web Guidance 完成键盘焦点与视图切换的 search、retrieve。核对主树 J10、U09、03-sessions、t1dr/report01.md、t1dg 系列回执，尤其 01、02、05、06。观察从终端交回。

### 判断

切回后三栏一致错在首行最右格，最可能是 **HC 在宽网格生成的首屏被直接写进窄网格**。另有独立可见的 xterm 6.0.0 本地重排偏移。二者都应处理。仅保留旧节点会沿用前两栏已错的光标。

1. 主树 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/17-integration/win-p7-sessions-r9 的 head 为 0adf9d23226e080e97ef89b23e719cf6d1f9fc43。run.log 中逐栏刚输入后均正确。取消关闭、离开前依次为 (1,63)、(1,3)、(1,4)，三份草稿末尾均为 (1,4)。第三栏放大到 139 列时是 (0,4)，末尾为 (0,68)。切回后每栏第二次连接各仅收 477 字节，均为 control，逐栏 focused 和最终 screen 都是 (0,63)，完整命令各唯一，末尾 (1,4)。均按零基行、列。现有 p7-sessions.spec.ts 的 cursorAtEnd 强断言在 restored 阶段执行，早期阶段能通过不表示光标正确。
2. plugins/homecli/src/engine/terminal-bridge.ts 153–190、229–288 关闭 WS 后释放控制租约并关闭流。[HC detach 与 apply_size](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/crates/herdr-core/src/viewers.rs#L368-L416) 在最后一个可输入 viewer 离开时切回 headless，[默认 200×120](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/crates/herdr-core/src/config.rs#L61-L66)。现场尺寸仍需取证。控制端重连先以 0×0 保持当前网格，[HC 已将 first_paint 排队](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/crates/herdr-core/src/viewers.rs#L85-L110)，[Ghostty 序列化含光标](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/crates/ghostty-vt/src/lib.rs#L704-L752)。packages/herdr-client/src/client.ts 325–386 校验 attach 回执并缓存早到 DATA。桥在 t.onData 之前调用 t.resize 也改变不了已排队的首屏，普通控制流无尺寸替换绘制保证。
3. packages/ui/src/components/TerminalView.tsx 338–352、433–446 先 fit 再连接，直接写入字节。若宽首屏含 68 个单宽格及第 1 行第 69 列定位，正文在 64 列自动折行，绝对定位则由 xterm src/common/InputHandler.ts 861–884、1001 的 _restrictCursor 限到 (0,63)。这是精确预测，尚未读取 R9 的 VT 指令。另一方面 HomecliModule.tsx 80、260 开启 reflowCursorLine，xterm src/common/buffer/Buffer.ts 236、249、317–350、382–454 在重排前截断 x，增减行时未按软换行重算 x。能分别解释 139→65 后列 64、65→64 后列 3 不变、64→139 后列 4 不变。packages/ui/test/terminal-content.test.ts 9–30 只检查行、文字范围和后续换行，遗漏 cursorX。

### 最小判别实验与修复顺序

1. 先由 Lead 在隔离 Windows Core 用一栏复现，沿用默认 Shell、长路径和 R9 尺寸。记录 hello 版本、同代结果、detach 前后及 0×0 attach 回执的实际 cols/rows、size 事件与请求网格。[attach 回执](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/crates/herdr-core/src/api.rs#L468-L482) 包含 terminal。用两个离线 xterm 在内存中分别以实际首屏网格、64 列消费同一段首屏，等待 write 回调后只记 cursorY/X、换行标志和长度。不要保存原始帧、正文或控制凭据。不要把第一个 DATA 帧当整幅画。
2. 保持校验后的原控制流，确认 resize 已在 HC 生效，再对原进程加一次只读 observe，取同网格新首屏独立解码，不发送按键。若宽屏 (0,68)、直接窄放 (0,63)、新窄屏 (1,4)，即可锁定首屏错配。若新窄屏也错，逐次在 139→65→64、64→139→64、detach 前后取同尺寸观察快照，定位 HC 首次偏移，核对 Ghostty 重排与 ConPTY 输出。若新窄屏缓冲正确而 DOM 错，再查绘制采样。不要用先宽放再 fit 作为修复，xterm 本地重排本身就会错。
3. 若新窄屏正确，建议仅对本机 Windows Shell 复用 [HC resize_notifications](https://github.com/herdrdev/herdr-core/blob/d21484342a1431b018f41e753b328ad049983649/schema/README.md#L86-L108)。保留 sessions.ts 1012–1027 的同 Core、进程代次双检及 0×0 控制附着，校验后才 resize。控制流单独负责输入和调尺寸，持续消费并回 CREDIT，不把它的旧首屏和增量混进显示。另用经过同样校验、hello 与 attach 均确认能力的 observe 流作唯一显示源，按 RESIZE → 权威重绘 → 后续 DATA 串行送到 xterm。client.ts 现只处理 DATA/CLOSE，须接入 RESIZE 并向桥和视图传递尺寸。复用现有拟合测量发送目标尺寸，按实际网格应用输出，排空先前 write 后再 resize，避免异步旧写跨网格。合并连续尺寸，以最新目标和实际重绘同步后恢复输入。不要用每次清空历史的方式替换可见区。能力缺失、错代、断流或撤权应停止输入并明确报告，不能拼接两股输出。若 HC 同网格已错，先修 HC 的真实光标重排或快照，再接入权威绘制。
4. 切离仍卸载原窗格，撤销发送入口、释放 ownership 和 controllers、关闭两流并丢弃迟到回调，允许其他有权视图接管。返回重新核验并申请租约，被占用只能观察。勿跳过校验提前带尺寸附着、后台占权、回填命令、发送 End 或按字数移动光标。保留三栏全部原断言，并在分栏、放大、还原、离开前补查真实坐标。另做中间插入点对照，在独立场景主动将光标移到草稿内部、跨 Space 后逐栏插入不同字符核对实际编辑位置，无回车。覆盖旧连接不能写和其他授权视图接管，核对原 ID、代次、启动数、唯一性、焦点、比例和输出顺序。

## 阻碍与接续

### 剩余缺口

只读审查无阻碍。R9 记录的是客户端请求和 DOM，缺隔离 Core 实际版本、首屏源网格、VT 光标与同网格重绘结果。以上源码按 HC v0.1.23 固定提交对照。新窄屏是否正确决定修复层次，当前不能签收产品。

### 未运行项

按 task01 保留 Lead 独占额度。未执行任何探针、单测、E2E、类型检查、lint、视觉验证、安装、构建或打包。R9 为既有证据。

### 待 Lead 验证命令

主树按 AGENTS.md 复测资源后逐项串行。先在 attach.windows.live.test.ts 补上述同代网格对照，确认 HUHU_HOMECLI_HC_BIN 与候选一致且用例未跳过。补齐相关回归后更新候选，P7 使用新目录。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm.cmd exec vitest run packages/herdr-client/test/attach.windows.live.test.ts --maxWorkers=1
pnpm.cmd exec vitest run packages/ui/test/terminal-content.test.ts --maxWorkers=1
pnpm.cmd exec vitest run plugins/homecli/test/terminal-bridge.test.ts --maxWorkers=1
$run = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration' ('win-p7-sessions-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path $run 'product'
pnpm.cmd e2e tests/e2e/workflows/p7-sessions.spec.ts -g '两个独立仓库|Space 操作' --workers=1 --retries=0 --trace=off --reporter=list --output "$run\results" 2>&1 | Tee-Object -FilePath "$run\run.log"
pnpm.cmd e2e tests/e2e/workflows/ui09-professional-tracks.spec.ts -g 'Web HomeCLI 嵌套分屏' --workers=1 --retries=0 --trace=off --output "$run\web-results"
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。
