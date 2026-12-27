# B12 · B12 让贴边提醒浮层完整可用 · 验证进展（未签收）

## 2026-12-26 Windows 定向复验 · d84f7b3a44f833b7e6be5757fed1ef92dd63831c

Windows 隔离桌面运行 tests/e2e/workflows/automation-tasks-chain.spec.ts -g "组合 3"，通过 1，失败 0，跳过 0。同计划跨 19 点、跨日与纽约回拨后由自动化中心回读。时间控件及 DST 日期另见[B13 双端与实图](13-time-arc.md)。该项不替代 Web、窄屏、贴边和键盘的全部组合。

原票：[同名任务](../tasks/12-reminder-layout.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation partial（非当前已通过）。原要求：贴边空态/长提醒/两窄宽、单滚动/回焦、业务操作回读。
- 当前具体收口：冻结原完整20项 unit通过；旧 fe4 真实Electron 390/320 两宽一条原case通过，只是同一宿主；本次f542 native未跑。原提醒长计划/删除/取消/回焦完整旅程仍需新源。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b12-reminder-panel-20261225 → [691f2767a076fed6d8e4add86ac93ca90ef68753](https://github.com/NAMEWTA/huhu/commit/691f2767a076fed6d8e4add86ac93ca90ef68753)；tree 0cbe2200f248dc05f6a90c54e74d024e86498d3c；Git原始父链顺序 f89ee4407cdceb328a6b7ec0fc4d7676f2af0163；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [f89ee4407cdc](https://github.com/NAMEWTA/huhu/commit/f89ee4407cdceb328a6b7ec0fc4d7676f2af0163) 的普通测试登记：plugins/tasks/test/task-reminder-plans.test.tsx, tests/e2e/workflows/tasks-layout.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-task-reminders：passed；total=20，passed=20，failed=0，skippedOrOther=0；plugins/tasks/test/task-reminder-plans.test.tsx（源码 SHA256 aab1c12991a59044b8d97fbaeb32f03a1ed5ff03c0d00492e1a8b24d1f0673a2）。
  - browser-reminders-narrow：not run；原选择 1 项，实际0；workflows/tasks-layout.spec.ts（源码 SHA256 19729a1f9d619d523f8281158ecafb7b019e40944c1bac280786481494fe92f1）。

## 历史独立回执（用途受限，不替代当前）
[历史 Linux #477](https://github.com/NAMEWTA/huhu/actions/runs/51715831891) 总结 failure；产品 fe4fa6a76859cd9b51d3dff878534b32eda891b6，不是 f542 或5ebc。[历史原件](https://github.com/NAMEWTA/huhu/blob/f542d45abaeb841534f616477c29c57863d7afee/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/source/linux-476-477/477.zip) SHA256 662feca7edb8bb4acc41f6f75e03f7089c70610ac4cecf6897e4e8be5cb121ff。仅引用已真实运行的范围：
- unit-task-reminders：passed；total=20、passed=20、failed=0、skippedOrOther=0；exactInventory=True。
- browser-reminders-narrow：passed；原见证 1/1；real Electron two widths 390 and 320; no Web assertion；exactInventory=True。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：plugins/tasks/test/task-reminder-plans.test.tsx；tasks-layout.spec.ts:1531 原生一例两宽。
- 原后续缺口（历史记录，不替代已知新事实）：跟任务当前整合；不要把旧两窄宽算两个宿主，补真实Web仅如规格需。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 整合版 62aff085f

[Windows 桌面提醒组合](../../2026-12-22-workbench-delivery-program/source/windows-journeys-62aff085f.json) w32-times 包含已完成任务不提醒、改期同步、窄屏贴边编辑同一提醒跨 19 点、午夜与纽约夏令时边界后从自动化回读。三条实跑通过。另两条派遣依赖 Linux 受控运行环境，按条件跳过。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[提醒 33/33](../../2026-12-22-workbench-delivery-program/source/windows-unit-b68c067b7.json)。写权或列表权变化时忽略已受理请求导致草稿未结算，新增反例原为 1 过 5 败。88c520f4a 保留当前任务与引擎的请求归属，已成功的草稿清空，列表可用后回读。未知仍以原意图核对，切库不回填。[真实桌面与独立 Web](../../2026-12-22-workbench-delivery-program/source/windows-journeys-b68c067b7.json) B11/B12 通过，含同一计划改期冲突、保留输入、写次数及重新读回。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[提醒回程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-87ba06ff3.json) 4/4。窄屏空态、长列表、日期嵌套和 Esc 回焦、保存及重开，跨 19 点、午夜与重复时间。配合 b68c067b7 撤权、冲突、断线等 33 项及[独立 Web](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json)同计划回读。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

[任务与提醒 4/4](../../2026-12-22-workbench-delivery-program/source/windows-journeys-calendar-fa82b337f.json)在 fa82b337f 上复核两端真实保存和重开。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

[断线改期首轮](../../2026-12-22-workbench-delivery-program/source/windows-journeys-69e4d81a6.json)保存和原意图核对后，旧断言误查窄屏列表。283d62663 改为检查实际宽表格选中行。[重跑](../../2026-12-22-workbench-delivery-program/source/windows-journeys-418347f7f.json)窄屏完整通过，宽屏已读取改期和唯一发生，点击通知“知道了”时被详情拦截。未使用强制点击。 [命中栈](../../2026-12-22-workbench-delivery-program/source/windows-modal-f133e1a04.json)中原生详情为模态，外部通知不可点击符合预期。82b257e3e 先关闭原生详情，出现[计划行未获焦点](../../2026-12-22-workbench-delivery-program/source/windows-journeys-dd37ed45b.json)。[定向反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-f441dadc9.json)发现来源直达后关窗焦点落到搜索框。74404aba7 在同引擎按所示计划查找入口，保留检索回退和活动检查。[两文件合计 47 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-776230f17.json)通过。

## 2026-12-27 · 14:39 短窗与回焦复验、存储权限首败

[实机宽窄两项](../../2026-12-22-workbench-delivery-program/source/windows-journeys-63626bb69.json)均通过。断线核对同一原请求和修订，唯一发生只产生一条站内提醒，关闭原生抽屉回计划行，确认浮层后仍未读，经铃铛读回原计划、发生、操作及唯一副作用，最终已读。禁用系统通知。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

[异页直达与回焦](../../2026-12-22-workbench-delivery-program/source/windows-unit-d4d3985b9.json) 47/47。计划所在行不在当前页时 Esc 回搜索框，不跳页抢焦点。 [重载首轮](../../2026-12-22-workbench-delivery-program/source/windows-journeys-024f243d9.json)180 秒超时。窄屏已恢复任务详情，列表不可操作。8e9392d2b 直接核对恢复的任务、计划 ID、修订、台北时间与 UTC，[重测](../../2026-12-22-workbench-delivery-program/source/windows-journeys-5e1288cc2.json)通过，启停、删除、任务和文档回读均通过。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

[dece0fea3 检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-dece0fea3.json)、[390×568 受邀 Web 触控首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-dece0fea3.json)。末行已在视口内，第一次点编辑后未出现表单。增加滚动结束等待后，[a9125f500 静态检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-a9125f500.json)通过，[复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-a9125f500.json)在等待滚动结束事件时失败。未到四时段拖动与双端重开。继续按触摸事件与实际滚动位置定位，不以鼠标或重新填值补足。

## 2026-12-27 · 18:09 · 末行提醒、编辑器回焦和批注路由

[首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-a9125f500.json)出现在第二次滑动。受邀 Web 在 390×568 操作 12 条提醒时，列表到了底部 334 px，浏览器发出 touchend，未再发 scrollend。3f5b166fe 合入 13602d6f4。测试按真实末行位置和触摸释放判断，尚有位移时等待滚动完成，抬手前停稳八帧。没有加时或重复点按。[检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-13602d6f4.json)和[原旅程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-13602d6f4.json)通过，使用 191269eb4 产物。[手势与回读](../../2026-12-22-workbench-delivery-program/source/windows-reminder-touch-13602d6f4.json)含原失败和成功事件。末行取消嵌套日历、取消编辑后回焦。连续一次可信指针拖过 07:15、13:30、18:00 和 19:00，台北资料库、洛杉矶浏览器，一次写入对应 UTC 11:00。其余十一条标识与修订不变。浏览器刷新、桌面重开后回读。只代表这组尺寸和设置。
