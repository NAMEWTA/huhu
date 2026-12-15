# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1fp
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fp\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fp\report01.md
- 业务验收报告 — [组合票 03](../../../../dev/changes/2026-12-13-program-system-alignment/evidences/03-sessions.md) 与 [V03](../../../../dev/changes/2026-12-13-seven-integrated-verification/evidences/03-acceptance.md) 供 Lead 接续，未编辑
- 执行结果 — done，只读顾问分析已交回，两个场景都待 Lead 验收

## 成果与运行指针

Windows 本机默认 Core，已核对 `HC_TERMINAL_ID=t1fp`、topic.md、manifest.tsv 的 `t1fp / task01.md / active`。工作目录 `D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui`，分支 `alignment/e2e-recheck`，HEAD `2e43e55686c59757e1fbee9674a26071207466ac`。主树 `D:\Document\code\huhu` 的 HEAD 与下述五轮 head 均为 `92ea5b2a91a1307adbdc7c12285aa6a8f6b4a4de`。以主树未提交的 `tests/e2e/agents/homecli-machines.spec.ts:1025`、`tests/e2e/shell.spec.ts:1794` 为准，不能仅凭 SHA 还原各轮测试。仅交付本回执，终端回告，无附件、提交或业务文件修改。

已读[前次顾问回执](../t1fn/report01.md)、主树[组合规格 §4](../../../../dev/changes/2026-12-13-program-system-alignment/spec.md)、[工作台 J10.3](../../../../dev/changes/2026-12-12-workbench-ui-ux/spec.md)和上述验收记录。用主树缓存离线执行 Modern Web Guidance 的 search 和 retrieve，核对焦点可见性、布局和页签选中语义。下文 F 指[本轮原件](../../../../../../temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/freeze-92ea5b2a9/)，trace 指各轮 results 中 trace.zip 的 test.trace。ui、engine 相对主树 `plugins/homecli/src/`，Pierre 相对 `packages/ui/node_modules/@pierre/trees/dist/`。

### 1　hc02 先区分内层少滚、行错位和外层裁切

**优先查 End 当次采用的虚拟视口高度和实际可见高度是否相同。** 此次失败已经发生在末行进入渲染范围之后。旧回执中“回到首屏或换树”的解释优先级下降。现有记录无法唯一裁定哪一层裁切，不能将一次聚焦等同于滚动成功。

- F/hc02 与 hc02b 的 run.log:20–39、error-context.md:25 分别 13、14 次解析到同样的第 39/39 项，key=38、tabindex=0、data-item-focused=true，ID 没有 __parked 后缀，也没有 data-item-parked=true。两轮均为 viewport ratio 0。hc02b trace @56–60 依次通过首行在视口、End、末行聚焦、非占位，约 5 秒后失败。两个独立断言不证明最后仍持焦。同 ID 也不能证明节点没换。主树 :1058–1059 的 readme 和 scrollTop 检查尚未执行。旧 dev-196bc2f31/diag/run.log:15–43 的 336/1092 和 756 是另一轮 ArrowUp 后的读数。
- `packages/ui/src/styles/components/file-tree.css:6–10` 给初始高度 28px，`components/FileTree.tsx:124–155`（相对 packages/ui/src）按帧和变更将 host 设为 min(42vh, 列表高度)。DirectoryFileTree.tsx:30–67 初始可为空，异步加载后 FileTree.tsx:85–97 重设 paths。Pierre 1.0.0-beta.4 的 render/FileTree.js:381–401 设 host 行高及内联 flex，style.js 使 host、wrapper、root 裁切，内部 scroll 独立滚动。ui/workbench-tools.css:654–700,1301–1336 还有 overflow:auto 的 .homecli-tools-scroll 和高度受限的检查器，浮层时最多 75dvh。树按窗口限制高度，未扣除检查器上方标题、页签、分组和目录。首行可见、内部可滚都不能保证末行在各祖先交集内。
- Pierre 的 render/FileTreeView.js:1144–1146,1487–1520,1545–1554 在焦点路径变化时把末行滚入内部，render/focusHelpers.js:3–10,21–46 用 preventScroll 聚焦，不会顺带揭示外层。:1274–1287,1371–1375 更新测量和窗口，仅对过大的 scrollTop 截顶，视口缩小时不会自动把同一路径补滚到底。model/virtualization.js:5–6 默认预渲染 10 行、初始高度 420；model/layout.js:124–174 和 FileTreeView.js:676–687,1648–1654 依据扩大后的范围判定 mounted。少滚若干行，末行仍可是真按钮。
- 本夹具 39 × 28 = 1092，末行内容坐标 [1064,1092)。若实高 336，应到 756。假如 End 用了 420，落点 672，实际底边 1008，末行在下方 56px，仍落在预渲染范围内。这是可判别的预测，未在两轮日志测得。:1051 只读 DOM 可滚状态，不能证明库内高度已更新。

**最小观测。** 只跑原路径一次，在按键前装只读采样，等焦点和非占位后立即采一次，失败 finally 再采一次。F/probes/machines.ts:1054–1071 已记原 scroll 的事件、连接状态、焦点行和纵坐标。补以下量即可，不需要整页快照或输出终端内容。

1. 以当前 staged 重新取 ShadowRoot、host 和 scroll，比较与按键前引用是否相同、activeElement 是否正是该行。保留 scrollTop、scrollHeight、clientHeight 和 `gap = scrollHeight - clientHeight - scrollTop`。在 keydown 捕获阶段和事后都记 sticky 的内联 height、top 以及 offset 占位高度。按 FileTreeView.js:1648–1651,1853–1863，top 为负时 `parseFloat(sticky.style.height) + parseFloat(sticky.style.top)` 直接还原该次渲染的 resolvedViewportHeight，可对比实际 scroll 高度，避免仅靠等待推测。记录滚动事件序列以区分从未到位和到位后复位。
2. 取行、scroll、host、.homecli-tools-scroll 和窗口的矩形。由行沿 parentElement，遇 ShadowRoot 跨至 host，按轴与 overflow 为 auto/scroll/hidden/clip 的祖先客户区逐层求交，记首个把交集变零的节点。用 `row.top - (scrollRect.top + scroll.clientTop) + scrollTop` 对照 1064，量相邻行实际步距。若数值均正常，再记同一真实行以 scroll 和默认视口为根的 IntersectionObserver 比例、中心点在 document 和 shadowRoot 命中的元素类别。

**按读数修正。**

- gap 明显为正、行坐标正确，且按键时高度差与缺口相符，先让 host 在列表变化时及时定高。若只有加载期间失配，测试按最终列表、host 与虚拟视口实测一致建立前置。真实键盘能遇到时，在共享树里仅对本次键盘移动仍持焦、路径未变且越界的行，于尺寸同步后补一次 `model.scrollToPath(path, { offset: "nearest", focus: false })`。已有 `packages/editor/src/vendor/open-knowledge/app/src/components/file-tree-reveal.ts:5–8` 可参考。限制在本次操作，用户手滚、换来源、失焦或隐藏时取消，避免每次 resize 拉回。
- gap 约零但行在内层之外，检查 sticky 的 offset、窗口高度、实测步距及 --trees-item-height。只修发生偏差的行高或布局。行在内层完整但外层交集为零，则使文件区按实际剩余高度约束 host，或键盘导航时只把遮住的部分在对应外层最小滚入。若节点断开或先到位再复位，核对 ui/HomecliModule.tsx:405–425,2133–2149 的 toolKey、目录核对和 ui/WorkspaceFilesPanel.tsx:106–117 的来源 key，保留跨来源隔离。
- 保留真实 End、末行焦点与非占位、toBeInViewport、正滚动量，再 ArrowUp 验 readme 聚焦且可见，Enter 验选中和预览。不能靠测试中补滚、点击、固定等待或删除视口断言通过。:1066 的显式滚底只用于预览后的独立基线，返回文件后继续比较原滚动量与入口焦点。ui/WorkbenchPalette.tsx:116–118 只恢复外层，不能代替该断言。

### 2　Pi 跨空间定位与同名文件替换

**先用工具页签的选中态决定是否点击。** pi3 已到达原会话 running 和分栏可见，尚未点击整机范围，更没有调用定位。最可能是重选空间期间反向关闭了已选中的历史。现有 trace 缺点击前后的 aria-selected，不能定为实测。

- F/19-native-pi/run.log:20–27 等不到 strong。ui/WorkbenchSpaces.tsx:221–234 用 span 显示名称，保留现版第 1838–1841 行从唯一按下项取 data-space-id 的做法。F/pi2/run.log:20–41 已找到 select，缺的是 pane 选项。ui/history/HistoryPanel.tsx:15–26,429–441 对空叶提供 pane，对已占用叶提供 split。保留 right，分支继续运行。
- F/pi3/run.log:20–27 和 trace 的 @85–88 显示新空间已选，随后在 14039 ms 查 homecli-history 可见性，14045 ms 确实点击“历史”，14311 ms 开始等“整台机器”，30 秒未找到。tests/e2e/helpers/homecli-tools.ts:8–11 只在瞬时 isVisible 为假时点击。ui/HomecliModule.tsx:719–733,1167–1187,1819–1831 仅在浮层启动历史时收起工具，本机 selectSpace 保留 aux。:419–425,1974–1976,2116–2131,2180–2184 允许目录或工作树核对暂时代替历史内容。:1920–1931 再点已选页签会设为 null。ui/history/HistoryPanel.tsx:385–388 始终渲染 HistoryFilters，详情也不移除范围。HistoryFilters.tsx:12–25 和 packages/ui/src/components/controls.tsx:116–134 确认“整台机器”确为 tab。F/probes/pi.ts:1880–1886 如在助手之后才观察，会漏掉关面板的瞬间。
- 判别只需在调用助手前后记录工作空间工具内“历史”的 aria-selected、历史 tabpanel 和 homecli-history 是否存在、加载或错误分支。若 true → false 且面板消失，即命中误关。若持续 true 仍无内容，查上述 checkoutUnavailable、historyPending、historyUnavailable 和新空间授权。不要盲点“返回历史”或改角色。

**推荐路径。** 按现有 tests/e2e/agents/u09-homecli.spec.ts:261–273 限定范围。在 tests/e2e/helpers/homecli-tools.ts 的桌面入口等主工具就绪，按以下逻辑替换瞬时可见性判定。也可在这条用例离开原空间前通过“关闭 会话历史”明确收起并验主工具未选中，再从新空间按一次打开。

```ts
const tab = page.getByRole("tablist", { name: "工作空间工具", exact: true })
  .getByRole("tab", { name: "历史", exact: true });
await expect(tab).toBeEnabled();
if (await tab.getAttribute("aria-selected") === "false") await tab.click();
await expect(tab).toHaveAttribute("aria-selected", "true");
const panel = page.getByTestId("homecli-history");
await expect(panel).toBeVisible();
const range = panel.getByRole("tablist", { name: "历史范围" });
await expect(range).toBeVisible();
```

1. 在分支文件已写出后，再等 fork.id 对应会话 running 和所在分栏 active、终端 open。两条原生历史可能同标题，恢复前用原 ID 过滤，详情 code 精确核实 history-original-a，勿仅凭“Pi 原始消息”重选。恢复向右后记录两个 session 的 id、nativeSessionId、terminalId、generation，原栏 data-pane-id 和选中 workspace-tab 的 data-strip-tab。确认同一标签两栏、ID 不同且均存活。仿 shell.spec.ts:1770–1771 先将焦点交给分支的 .xterm-helper-textarea，断言分支 active、原栏 inactive，避免只切回原 Space 就误过。
2. 等新空间对话框消失、按下项 ID 不同、工作区标题及路径属于新空间。在新空间默认“工作目录”范围等空态，确认找不到原记录。只在此处点击 range 内“整台机器”并验 aria-selected=true。搜索原 ID，等唯一运行中行，打开并核对详情的来源空间、目录、原 ID 和可用的 history-locate。始终保留新空间选中直至真实点击“前往会话”。ui/history/catalog.ts:63–88,173–210,234–245 对同机可核实的根逐个查询，沿用 owner 与 allSpaces=false。不要把新空间 ID 当成原记录 owner，也不要手工选回原空间或用 API 代替点击。
3. ui/history/HistoryDetail.tsx:34–58,125–141 和 ui/HomecliModule.tsx:767–780,603–640 以原记录身份定位，再核验会话、终端和代次。验历史收起、原 Space 和原标签恢复、原叶 data-session-id 和 data-pane-id 未变且 active、终端 open 并获焦，分支仍在旁。按 id 排序比较两条 running 绑定，新空间零新增。保留原文件前缀检查。需要判别时只采集该次 locate 的 owner、tab、leaf、会话与代次匹配布尔值，禁止整包输出。

**替换断言。** engine/sessions.ts:635–655,929–943 给 Pi resume 绑定原 historyId，Pi fork 仅预分配 forkId，没有确认子文件物理身份。engine/index.ts:680–696,852–863,967–982,1017–1030 要求精确匹配唯一运行会话才允许定位。同 native ID、同 cwd 的分支可在替换前就 possiblyActive。不能要求分支先 active，也不能只靠这组布尔值证明替换成功。

- 在原 Space 以 provider=pi、query=fork.id 查询，检查 ok，按 nativeSessionId 精确匹配唯一项，保存旧 historyId、revision。保留 rename 到 .saved 后在原路径新建同 ID、同 cwd、不同首条用户消息的隔离样本。engine/history/scanner.ts:44,179–194,220–247,453–461,538–563,598–626 显示文件身份参与 historyId，追加只改变修订，列表投影可缓存 3 秒。保留 8 秒条件轮询，在同一份返回中同时要求新标题、不同 historyId 和 revision、active=false、possiblyActive=true、canResume=false、canFork=false。先验唯一行，别直接取 entries[0]。
- 用旧引用断言 locate 已失效（NOT_FOUND），再用**替换后的新引用**验 locate 返回 NOT_FOUND，resume 和 fork 各用独立 requestId、当前有效 spaceRevision，均须 INVALID_INPUT，核实冲突来自正在运行而非请求重用。见 engine/index.ts:890–935 和 engine/sessions.ts:806–811。确认两条会话和终端代次未变，原始文件仍保留原前缀。保留 :1912–1927 的普通 Pi 重放幂等与迟到历史拒绝，只有该步才能增加第三条会话。

## 阻碍与接续

顾问工作无阻碍。hc02 尚缺失败当次的内外矩形、按键时库内测量、滚动量与节点连续性。Pi 尚缺切换时页签选中态、真实跨空间定位和替换后的拒绝结果。探针代码只用于说明采样点，不作通过依据。

### 未运行项

按 task 限定，未运行单测、E2E、类型检查、lint、构建、安装、打包、截图或任何新验证，未启动 Pi 或操作目标终端。未联网，未读取用户数据或凭据。未派发、合并、推送或清理。

### 待 Lead 串行验证

由 Lead 核对资源后，在主树同一候选及对应桌面产物上沿用 F/hc02b、F/pi3 的隔离环境和 argv。先采上述观测，再按命中的分支修正、逐条复验。每轮用新输出目录，Pi 条件跳过不计通过。

```powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
Set-Location -LiteralPath 'D:\Document\code\huhu'
$base = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\integration\windows-1214'
$run = 't1fp-' + [guid]::NewGuid().ToString('N')
$env:HUHU_CODEX_DISPATCH_BIN = "$base/dispatch-0.171.0/codex-x86_64-pc-windows-msvc.exe"
if ((Get-FileHash -LiteralPath $env:HUHU_CODEX_DISPATCH_BIN).Hash -ne 'cefea4ffee1fff04983a99c0dda99944d8b380e891e740a28b32f4b815a6e0b7') { throw '分发工具摘要不符' }
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g 'hc02 文件标题工作树入口' --workers=1 --retries=0 --output="$base/$run/hc02"
$env:HUHU_PI_HISTORY_E2E = (Get-Command pi.cmd -ErrorAction Stop).Source
pnpm e2e tests/e2e/shell.spec.ts -g '在 Windows 原生 Pi' --workers=1 --retries=0 --output="$base/$run/pi"
```

若改共享文件树，单独执行 `pnpm exec vitest run packages/ui/test/file-tree.test.tsx`。若改历史 UI 或身份处理，按影响逐文件执行 `pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`、`pnpm exec vitest run plugins/homecli/test/history.test.ts`，另跑 `pnpm e2e tests/e2e/agents/u09-homecli.spec.ts -g 'U09 整机范围' --workers=1 --retries=0 --output="$base/$run/u09"`。

## Lead 验收

Lead 已核实交回范围、提交 2e43e55686c59757e1fbee9674a26071207466ac 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第四十一轮起的记录及组合 04。
