# B13 · B13 一次拖动覆盖全天 · 验证进展（未签收）

原票：[同名任务](../tasks/13-time-arc.md)。

## 2026-12-26 Windows 双端实测与原型对照

实测提交 d84f7b3a44f833b7e6be5757fed1ef92dd63831c。Windows x64 隔离桌面，本地打包前的桌面应用和无头 Web。先执行 pnpm build 与独立 Web 构建，再运行 pnpm e2e tests/e2e/workflows/tasks-motion-combo.spec.ts -g "B13 全天拖动"。两项通过，失败、跳过和不稳定用例均为零。此处仅签收这两项路径。

[四态原型](../source/time-arc-B2.png)的时段、背景、光点、刻度和快捷时间已与下列同分钟截图逐张对照。正式控件按弹窗宽度排版，Web 为 320 × 276，桌面重开为 320 × 259。19:00 的旧实现有月牙节点，但亮光遮住了轮廓，月牙与开口对比仅 1.036。经 a2c136a48 修正，Web 19:00 和桌面重开 19:03 在实际 SVG 的同一对位置测得对比均至少为 3。强制颜色模式保留原生滑尺，焦点框可见。图片只含合成资料的控件。

| 实图 | 原始 PNG 的 SHA-256 |
| --- | --- |
| [07:15 上午，静止](../source/13-time-arc/B2-07-15-web-morning-idle.png) | df44950a40f09373035c2df8e06aa9f7205c246dcc33092a3fa93acae366ebaf |
| [13:30 下午，正在拖动](../source/13-time-arc/B2-13-30-web-day-drag.png) | 3aaba9066b949ba1c586220d12b3ddfbb1af846786d4a1929930d53067b95714 |
| [18:00 傍晚，关闭吸附点轴取值后恢复吸附](../source/13-time-arc/B2-18-00-web-evening-idle.png) | ce7a43b7abb195e0a6226de8313c9ac697d71a26fd28ac197a17bb430e38de22 |
| [19:00 夜间，弧上为月牙](../source/13-time-arc/B2-19-00-web-night-idle.png) | 0a29e221357724ecf70b7226558b352b140ae667deee22a22ec6d9c76ee1ffbe |
| [12:00 强制颜色与降动效，原生滑尺获得焦点](../source/13-time-arc/B13-web-native-slider-forced-colors-reduced.png) | f600a00015b11f7d05a69ad53397fc66258b055152fbfed49825a955f29f6f3d |
| [19:03 桌面保存后重新打开](../source/13-time-arc/B13-desktop-19-03-reopen.png) | 39f5aaea232bebbab659710a168db30d95f50daa8ac198564cc085b6b7f4d143 |

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：official partial red（非当前已通过）。原要求：B2时弧四状态、旋转/吸附、数字时间/手势、原生DST、6图。
- 当前具体收口：旧#473时间字段和TimeArc单测通过，真实Web手势与桌面DST旅程不完整。新全天弧候选不在旧f542；5ebc实际祖先见下；本轮联合没有本票专有真实运行，不能由旧截图签整票。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b13-all-day-time-arc-20261225 → [e1276a9960c55cb0a2b052ca0ff77fcefbaa6484](https://github.com/NAMEWTA/huhu/commit/e1276a9960c55cb0a2b052ca0ff77fcefbaa6484)；tree 846d216cf3303f451a1bad1409ffdf2d0a15037a；Git原始父链顺序 029940048cdac01cc6481e63e2a9ef9da978e7d0；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [e1276a9960c5](https://github.com/NAMEWTA/huhu/commit/e1276a9960c55cb0a2b052ca0ff77fcefbaa6484) 的普通测试登记：tests/e2e/workflows/tasks-motion-combo.spec.ts；登记不代表执行。
  - 叶/直接前置提交 [029940048cda](https://github.com/NAMEWTA/huhu/commit/029940048cdac01cc6481e63e2a9ef9da978e7d0) 的普通测试登记：tests/e2e/workflows/tasks-motion-combo.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 历史独立回执（用途受限，不替代当前）
[历史 Linux #473](https://github.com/NAMEWTA/huhu/actions/runs/51713427666)，源 fbb9e8e2c6f2cb20a6793ff31a13a98f1038eeee，总结 incomplete；[历史原件](https://github.com/NAMEWTA/huhu/blob/f542d45abaeb841534f616477c29c57863d7afee/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/source/linux-471-475/473.zip) SHA256 65b290ff78c73012b45115807d2e7a075719e052d6a21ad5b57a5373f94b55be。实际 date-fields 24/24、time-arc 4/4、0 skip；原 Web clock 与 native DST 两真实入口均 incomplete，不签票。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：packages/ui/test/date-fields.test.tsx 与原tasks-motion-combo 真实驱动，已有专门QA。
- 原后续缺口（历史记录，不替代已知新事实）：由现专门 agent推进真实输入和DST、原型；不启动重复旧证据。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## #502：真实四态原型对照及强制颜色缺口（另一个历史源，未签）

[官方 #502](https://github.com/NAMEWTA/huhu/actions/runs/51734388161) 对产品 `6bac09efb1435cda9561785c1658e2d5a5750675`（QA `0ae8b77ee36c55f961c920620889f674de257497`），11/11 阶段通过。日期字段 24/24、共享时间弧 4/4；原 Chromium 真实输入/全天手势及 Electron 的 ClockField/DST 各一次通过。固定原件：[逐项回执](https://github.com/NAMEWTA/huhu/blob/8dd8849b016811c5ac49b1ff7cf36f39e6419c9f/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-502-503/502-receipt.json)、[六张原始 PNG 所在 ZIP](https://github.com/NAMEWTA/huhu/blob/8dd8849b016811c5ac49b1ff7cf36f39e6419c9f/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-502-503/502.zip)，ZIP SHA-256 `539da6301a5c97ae1198f07a07583560063e48b31351d223e0b73577fd07830b`。不把 #473 的失败抹去。

逐张观察上述原始截图与 [B2 四态原件](../source/time-arc-B2.png)（SHA-256 `155d48c0f304642b8b92d2e3b9567db72128344d829b2c86f714f9474b3560b9`）。对照设计关系而非跨尺寸逐像素相等：原型合图 984×800；四张生产卡各 320×276。四张都有 00/06/12/18/24 共轴、点到轴的投影及对应快捷目标：

| 状态 | 真实观察 | −15 / 整点 / +15 |
| --- | --- | --- |
| 07:15 | 暖琥珀底，光点在 06 右方、左坡上 | 07:00 / 07:00 / 07:30 |
| 13:30 | 蓝绿色底，黄色光点接近顶点，调整状态的脉冲可见 | 13:15 / 13:00 / 13:45 |
| 18:00 | 梅紫色底、暖光落在 18 刻度，位于右坡 | 17:45 / 18:00 / 18:15 |
| 19:00 | 深蓝星空，18 右方月牙和小星；小卡片横向光晕比原型更亮，轮廓不如原型清楚 | 18:45 / 19:00 / 19:15 |

单独的桌面重开图为 19:03，三个快捷时刻确为 18:48 / 19:00 / 19:18。强制颜色+降动效图则有原生滑块、拇指和深色焦点框，但白底上的内部轴标签太淡。直接解码同 PNG（左上为原点，半开区域；相对亮度对比白底），06／12／18 在 x=[85,101)、[152,168)、[219,235)，共同 y=[196,205)；区内**最深已栅格像素**与相邻白底最高对比分别为 1.46:1／1.46:1／1.46:1。这是该截图的特定栅格测量，不是全主题色值或无障碍认证。不能仅凭可操作滑块宣称刻度足够清楚。

这批静帧不证明运动时序或所有宿主。后续源曾把月牙的填色/描边从 SVG 属性移到 CSS；必须在最终候选重新取得原真实旅程和四态/原生/强制颜色图，特别检查只让轴标签在强制颜色时跟随系统文字色，保留原生拖动/键盘、焦点和降动效。此记录不签 B13 或 A24。

## 2026-12-26 · 整合候选静态复核与重验入口

本次只读对照 `f6ac40bfe`，没有运行测试或取图。与 `fe0c94cc` 相比，`TimeArc.tsx`、`time-arc.css`、`time-arc-palette.ts`、下列两个单测和组合 spec 相同。日期控件已拆出月历组件，启动夹具和工作台也有变动。历史结果仅适用于历史产品。

- #502 的 06／12／18 浅色标签已有针对性修正。`time-arc.css` 在强制颜色下将轴的文字色设为 `CanvasText`，让 SVG 的 `text` 以 `currentColor` 覆盖时段填色。原生滑尺与焦点轮廓保留，降动效时直接显示读数。
- [#578 的历史反例及六图](../../2026-12-22-workbench-delivery-program/source/ci-578/original-native-web-and-unit-receipt-boundary.json)记录旧产品 `e212521f9` 在快捷项布局断言失败。新产品 `fe0c94cc` 的 Electron 和 Web 各一次通过，五标签计算填色匹配轴文字色，强色 PNG 的特定栅格诊断通过。该轮单测报告不完整，整轮失败。后续 [#582 同产品回执](../../2026-12-22-workbench-delivery-program/source/ci-582/exact-ordinary-and-development-integration.json)补齐 24＋4 项。未据此推断系统色数值或所有环境的对比度。

### 重验命令

由 Lead 在同一冻结提交和隔离测试环境中按资源规则逐项执行。使用匹配的桌面和 Web 构建、Playwright Chromium 与测试库。两条 E2E 都启动 Electron，第一条还显式打开有界面 Chromium。Windows 须隔离整个进程树，无法隔离时交 CI 的独立显示环境。

```sh
pnpm exec vitest run packages/ui/test/date-fields.test.tsx
pnpm exec vitest run packages/ui/test/time-arc.test.tsx
pnpm build
pnpm --filter @huhu/web run build
pnpm e2e tests/e2e/workflows/tasks-motion-combo.spec.ts -g 'B13 全天拖动与夜间月亮' --workers=1 --retries=0 --reporter=list,json
```

运行 E2E 前把 `PLAYWRIGHT_JSON_OUTPUT_NAME` 设为本轮独立的 JSON 文件名，保留首败和每次退出状态。按附件名称从结果的 `attachments` 解码 `image/png` 的 Base64 `body`，保留原图与摘要。

1. 对照 [B2](../source/time-arc-B2.png) 的 Web 07:15 静止、13:30 按住拖动、18:00 关闭吸附点刻度、19:00 松手后月牙。另取 Web 强制颜色＋降动效和桌面 19:03 重开，共六图。逐项核对三项快捷时刻、文字裁切、焦点与投影。五个标签须匹配实际系统文字色，另看 PNG 中 06／12／18 与相邻背景，尺寸变化时重定位标签。
2. Web 端核对丢失捕获及触摸取消回到 18:00、首末分钟不翻日、保存前零计划。浏览器洛杉矶、库区台北，保存 19:03 对应同日 11:03 UTC，双端重开仍为 19:03，计划数和修订不变。桌面另核对自动化时刻、纽约 DST 缺口拒存、重叠须选偏移，选较晚一次后读回 `2099-11-01T06:30:00.000Z` 并重开。
3. 另按 [T/U 矩阵](../verification.md)补齐逐分钟时段交界、真实触摸纵滚、快速反向、中途切换降动效、读屏、主题密度和缩放、断线与通知次数等实机证据。六图和这两条用例不能单独签收整票。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`0690ece67` 在 Windows [w49-tasks](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0690ece67.json)中再次覆盖 4 个时段、夜间、准确输入、原时钟框、DST 和两端保存，相关用例 2/2。

## 2026-12-27 · 09:04 桌面六态、技能安装与同步反例

部分。0690ece67 四时段、夜间、精确输入、原时钟框及 DST 双端读回 2/2。dbc229898 补全天边界、反向拖动和窄屏触控滚动断言，待实跑。 [双端读回](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0690ece67.json)

## 2026-12-27 · 09:26 四槽、同步确认和减少动效

部分。2cd52c811 真实四时段、分钟边界、反向和降动效共 2/2，动效令牌和时间弧单测 6/6。旧版 12 个残留颜色过渡已修。待最终同版。 [初次失败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-916f01b28.json) [补充观测](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9f2b16efc.json) [修后](../../2026-12-22-workbench-delivery-program/source/windows-journeys-2cd52c811.json)

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

补核 [2cd52c811 实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-2cd52c811.json)与[当前单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-806b95900.json)。同一指针越四时段、19 点月牙、反向与不吸附、键盘、边界、丢捕获、强制颜色、双实例与真实日期重开均有覆盖。[六张原件复核](../../2026-12-22-workbench-delivery-program/source/windows-arc-2cd52c811.json)四张逐字节相同。按 RGBA 查看另外两张，[13:30 拖动](../../2026-12-22-workbench-delivery-program/source/windows-arc-2cd52c811-B2-13-30-web-day-drag.png)中 32884 像素有变化，279 像素最大通道差超过 5，时刻、投影、快捷项及布局一致。[桌面重开](../../2026-12-22-workbench-delivery-program/source/windows-arc-2cd52c811-B13-desktop-19-03-reopen.png)一像素一通道级差。保留 d84f7b3a4 原图。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[只读和失权反例 8 败](../../2026-12-22-workbench-delivery-program/source/windows-unit-reminder-93e78b192.json)后 d335f3990 禁止旧草稿在失权时送出，[40+27 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-f5984a5e6.json)通过。[时区重发反例 2 败](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-f5984a5e6.json)后，18019b33a 跨重开保留原时区及业务键，[提醒 43 与自动化 1 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-ea1aabcba.json)通过。[核对被拒再现 2 败](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-ea1aabcba.json)后，c56865b84 区分首次明确拒绝与已受理但核对受阻，阻塞时不换键重发。[提醒 47 和自动化 1 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-1ea5c16e5.json)通过。真实两端复验单列。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

在 d335f3990、18019b33a、c56865b84 三次修复后，[两端真实入口](../../2026-12-22-workbench-delivery-program/source/windows-journeys-calendar-fa82b337f.json) 4/4，结合先前只读、时区切换、核对受阻的反例和复验，确认首末分钟、跨日约束、DST 和重开回读。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

[真实窄屏组合](../../2026-12-22-workbench-delivery-program/source/windows-journeys-418347f7f.json)从提醒贴边编辑跨 19:00、午夜和 DST，回自动化读原计划。通知回程的宽屏失败见 B12，不能合计为通过。

## 2026-12-27 · 14:39 短窗与回焦复验、存储权限首败

[实机 2/2](../../2026-12-22-workbench-delivery-program/source/windows-journeys-63626bb69.json)含改期断线和窄屏跨 19:00、午夜及 DST 的任务与自动化回读。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

[dece0fea3 检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-dece0fea3.json)、[390×568 受邀 Web 触控首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-dece0fea3.json)。末行已在视口内，第一次点编辑后未出现表单。增加滚动结束等待后，[a9125f500 静态检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-a9125f500.json)通过，[复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-a9125f500.json)在等待滚动结束事件时失败。未到四时段拖动与双端重开。继续按触摸事件与实际滚动位置定位，不以鼠标或重新填值补足。

## 2026-12-27 · 18:09 · 末行提醒、编辑器回焦和批注路由

[首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-a9125f500.json)出现在第二次滑动。受邀 Web 在 390×568 操作 12 条提醒时，列表到了底部 334 px，浏览器发出 touchend，未再发 scrollend。3f5b166fe 合入 13602d6f4。测试按真实末行位置和触摸释放判断，尚有位移时等待滚动完成，抬手前停稳八帧。没有加时或重复点按。[检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-13602d6f4.json)和[原旅程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-13602d6f4.json)通过，使用 191269eb4 产物。[手势与回读](../../2026-12-22-workbench-delivery-program/source/windows-reminder-touch-13602d6f4.json)含原失败和成功事件。末行取消嵌套日历、取消编辑后回焦。连续一次可信指针拖过 07:15、13:30、18:00 和 19:00，台北资料库、洛杉矶浏览器，一次写入对应 UTC 11:00。其余十一条标识与修订不变。浏览器刷新、桌面重开后回读。只代表这组尺寸和设置。
