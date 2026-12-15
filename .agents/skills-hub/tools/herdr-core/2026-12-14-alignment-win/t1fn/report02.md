# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1fn
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fn\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fn\report02.md
- 业务验收报告 — 本轮无独立业务报告，参见主树 [U05](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/05-tasks.md)、[组合 02](../../../../dev/changes/2026-12-13-program-system-alignment/evidences/02-workbench.md) 与 [V03](../../../../dev/changes/2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)，均未编辑
- 执行结果 — done，仅交回只读诊断，待 Lead 实测

## 成果与运行指针

**最可能的原因是缩窗时滑动行意外停在“删除”展开位置。** 在 44px 控件布局下，行面左移 96px 会裁掉标题左侧 45px。余下的 199 / 244 与本轮报错精确吻合。如果组件同时把这一位移认作展开，上轮第一次点击就只会收起行，详情不会打开。建议下一步先读滑动行的真实位置和展开状态，保留完整可见检查。

Windows 本机默认 Core，已核对 `HC_TERMINAL_ID=t1fn`、topic.md、manifest.tsv 的 `t1fn / task02.md / active`。只读工作目录 `D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui`，分支 `alignment/e2e-recheck`，基准 `2e43e55686c59757e1fbee9674a26071207466ac`。以 `D:\Document\code\huhu` 主树 `git -c core.symlinks=false show 92ea5b2a9:<路径>` 为准，完整 SHA `92ea5b2a91a1307adbdc7c12285aa6a8f6b4a4de`。按主树 Modern Web Guidance 离线执行 search 与 retrieve，查阅滚动定位、滑动操作、布局和可访问性。仅交付本回执，终端回告，无附件、实现改动或提交。

### 两轮失败停在不同步骤

[原件根](../../../../../../temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/) 下两轮均核对 head、argv、run.log 和 `results/workflows-t3-ui-06-modules-T3-Tasks、Inbox、Mail-的列表操作、空态与窄屏回焦/` 内的 error-context.md、trace.zip。用例是 `tests/e2e/workflows/t3-ui-06-modules.spec.ts:16`。第 8–44 行先在 1280×900 打开任务，随即改为 390×850，没有主动滑动。跟踪文件只含测试步骤、源码和错误附件，缺少当时的 DOM 几何与原生事件序列。

1. [t1ff 回执](../t1ff/report01.md) 的 `0d3e87a382f9acb3b24412f7161748ec16665471` 增加 narrow、stack 断言，主指针按下且行关闭时清掉上次滚动时间。`freeze-7eaf33526/11-native`（`7eaf33526a990f9eca540f57ae3c1d977303ab72`）run.log:529–550 和 test.trace 显示两个布局断言均完成，第 44 行 click 返回，第 46 行等了 5 秒仍无 task-detail。错误快照只见列表。事后截取的收起态不能排除点击前已展开。
2. [t1fm 回执](../t1fm/report01.md) 的 `2e43e5568` 记录按下位置和设备类型，区分迟到的滚动与真实触摸位移，保留展开行首击收起。`freeze-92ea5b2a9/11-fixture` 使用 fixture-f7-a，run.log:22–51 显示第 44 行 `toBeInViewport({ ratio: 1 })` 在 5 秒内反复报告约 0.815574，最后 10 次为 0.8155737519264221。test.trace 在两个布局断言后直接进入可见比例断言。第 46 行的点击监听、第 58 行的点击和第 64–65 行的详情检查都没执行。这轮不能据此判定第二次修正仍吞点击。
3. 同一候选 `freeze-92ea5b2a9/11-touch/run.log:18` 的 U05 长标题用例通过。`tasks-layout.spec.ts:108–139,165–168` 在 1440×900 核对换行和相邻命中，再用 Enter 打开，未覆盖缩窗时行面相对滚动容器的位置。`packages/ui/test/swipe-action-row.test.tsx:17–29,98–132` 模拟滚动和固定尺寸，未经过 Chromium 的原生吸附。

### 数值能解释哪一侧被裁

以下为基于源码的推算。`toBeInViewport` 给出相交面积比，没有直接给出被裁方向。按当前单条、无后续链的普通任务，假定列表使用完整 390px、控件 44px、没有额外占宽滚动条且高度全部相交。

| 推算项 | CSS 像素 |
| --- | --- |
| 滑动视口宽度 | 390 − 两侧各 14 的留白 − 两侧各 1 的边框 = 360 |
| 标题距行面左缘 | 左内距 2 + 完成按钮 44 + 间隙 1 + 正文内距 4 = 51 |
| 标题距行面右缘 | 正文内距 4 + 右内距 9 + 更多按钮 44 + 右外距 8 = 65 |
| 标题宽度 | 360 − 51 − 65 = 244 |
| 删除区完全展开时 | 行面左移 96，标题左侧被裁 96 − 51 = 45，余 199。`Math.fround(199 / 244)` 为 `0.8155737519264221` |

`plugins/tasks/src/ui/TaskRows.tsx:354–381,411–425` 将独立完成按钮和整宽标题放在 list 型 SwipeActionRow 内。`tasks.css:624–631,662–667,683–709` 定义留白、边框、间距和换行。`packages/ui/src/styles/` 下 `base.css:1–4`、`tokens.css:33–37,128–150`、`components/content-controls.css:21–25,181–184,242–256`、`components/icon-etc.css:1–13`、`components/swipe-row.css:19–68,87–97` 给出上表其余尺寸。触控密度或 any-pointer: coarse 均可使两按钮为 44px。更早的 `freeze-f1f70fe92/11-all-e2e/run.log:6761–6768,6796–6803` 确有其他控件读到 44px，当前 T3 的指针媒体条件和实宽仍须直接记录。

### 为什么两次调整都可能错过原因

- `packages/ui/src/components/SwipeActionRow.tsx:50–51,91–130,258–300` 使用左侧完成区，默认宽 90 × 1.4 = 126。横向强制吸附，行面占 100% 并按起点对齐，删除区宽 96 并按终点对齐。正常关闭时 `scrollLeft≈126`，完全展开时约 222。即使没有左侧完成区，判别式仍是滚动量相对关闭位置多出约 96。若仅漏掉初始滚动而停在 0，按同一几何会裁右侧 126 − 65 = 61，比例应为 183 / 244 = 0.75，与观测不符。
- 组件仅在 leadWidth 改变时初始化行面。缩窗改变行宽但不改变 leadWidth。第 138–155 行在非程序滚动期间只要 `scrollLeft − rest0() > trail / 2` 就判展开，无需发生手势。按下时清时间与识别鼠标迟到滚动均未改变此判断。第 189–196、267–270 行的 guardClick 只要 open 为真就拦截并关闭，即使距上次滚动已超过 120ms。拦截后 `TaskRows.tsx:372` 的 onOpen 不会执行，`TasksModule.tsx:440–446,1011–1042` 也就没有选中任务可挂详情。
- 还有一种情况。第 105–112、141、263–265 行会忽略程序滚动期间的更新，scrollend 先调用 update 再释放标记，最长 400ms 的定时器也只释放标记。若实际落点偏离，可能出现行面已经左移、`data-open` 却未设置。当前证据强烈支持横向错位，尚不能确认是何时改变吸附点、是否伴随 open，或两轮是否完全同因。

## 阻碍与接续

### 首选取证与处理顺序

1. 在原缩窗动作之前装入被动记录，保留原操作节奏。可复用 `tests/e2e/helpers/inbox-selection-probe.ts:57–107` 的捕获与事后读取方式，参考 `tests/e2e/visual-stage1.spec.ts:572–582` 的相邻矩形比较。按任务 ID 跟踪首次挂载、容器改宽、scroll、scrollend、focusin、布局就位及断言失败时刻。只记时刻、尺寸、行身份和状态，不采集内容。若行在缩窗后才首次出现，也记录这一事实。
2. 同时读 `.hu-swipe-row-scroller` 的 clientWidth、scrollWidth、scrollLeft，lead 与 delete 的实宽，face、scroller、task-open、task-status 和 delete 的矩形，以及 `data-open`、更多的 aria-expanded、删除的 aria-hidden、any-pointer 和密度。用 IntersectionObserver 的 boundingClientRect 和 intersectionRect 分开计算四边被裁掉的像素数。预期异常特征是 `face.left − scroller.left ≈ −96`、`title.left − scroller.left ≈ −45`、delete.right 贴齐 scroller.right。关闭态应为行面两边对齐、标题和完成按钮完整可见。若行面对齐，改查上层 tasks-groupbox、tasks-scroll、master 和工作台的裁切边与变换，尤其是纵向交集。
3. 若证实无手势却进入删除位，优先修共享行在首次可测和宽度改变时的定位。使关闭态对齐 face，显式展开才对齐 delete，程序滚动结束核对实际落点。区分用户要求展开与布局引发的滚动，避免从一次被动偏移反推用户意图。保护进行中的触摸、真实滑动尾击、正常展开后首击收起、右滑完成和键盘访问。若几何正常仍打不开，再对照可信按下、点击目标、defaultPrevented、open、选中 ID 与详情 ID 逐层定位。
4. 保留 `ratio: 1`、一次可信点击未取消、同 ID 详情、返回后标题回焦、五秒内可撤销且到期后完成，以及收件箱和邮件的后续断言。不要通过降低比例、强点、补第二次点击、预先滚正或延长 120ms 窗口消除现场。建议对照直接窄屏进入与宽转窄两条路径，并覆盖无手势关闭行、主动展开删除行和带左侧完成区的行。

### 未运行项及缺口

只读分析已完成。未运行单测、E2E、截图、类型检查、lint、构建、安装、打包或其他验证。未联网、读取真实用户数据或凭据、改动业务文件或提交。仍缺实际裁切方向、吸附位置、展开状态及首次点击事件的同一轮记录。临时隔离副本的结果只代表隔离交互，原生存储验收单列。

### 待 Lead 串行验证命令

由 Lead 按资源门槛在同一候选主树和对应桌面产物上执行，沿用本轮 argv 的工具环境，每次一项。原件 `fixture-f7-a` 已复制旧测试与产物，新候选使用新目录。优先复现 T3。若后续修正共享行，再单独执行下面的定向单测与 U05 回归。

```powershell
$env:TEMP = 'D:\huhu-win-1214-1bcfae9'
$env:TMP = $env:TEMP
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
$base = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\integration\windows-1214'
$run = 't1fn-t3-' + [guid]::NewGuid().ToString('N')
node "$base/prepare-synthetic.cjs" "fixture-$run"
if ($LASTEXITCODE -ne 0) { throw '隔离副本准备失败' }
pnpm e2e --config="$env:TMP/fixture-$run/playwright.config.ts" tests/e2e/workflows/t3-ui-06-modules.spec.ts -g 'T3 Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦' --workers=1 --retries=0 --output="$base/$run/t3-isolated"
pnpm exec vitest run packages/ui/test/swipe-action-row.test.tsx
pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'U05 中文长标题、独立完成命中、撤销计数和日历定位' --workers=1 --retries=0 --output="$base/$run/u05"
```

原生受保护存储可用后，单独执行 `pnpm e2e tests/e2e/workflows/t3-ui-06-modules.spec.ts -g 'T3 Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦' --workers=1 --retries=0 --output="$base/$run/t3-native"`。

## Lead 验收


Lead 已核对两次只读诊断、原始测量与待验建议。未更改检出 2e43e55686c59757e1fbee9674a26071207466ac。
