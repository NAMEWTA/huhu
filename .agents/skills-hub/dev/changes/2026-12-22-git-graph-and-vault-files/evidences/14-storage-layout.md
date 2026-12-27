# B14 · B14 修正数据与存储四个分区 · 验证进展（未签收）

原票：[同名任务](../tasks/14-storage-layout.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation incomplete（非当前已通过）。原要求：四分区宽两卡+第三跨列、窄单列、各旧状态与重开。
- 当前具体收口：冻结含4存储分区包含块/索引/原文件布局候选，专属真实布局 E2E未运行。仍需宽窄、滚动及原文件回读，不以A16其它滚动页面冒认。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b14-storage-pane-layout-20261225 → [5da47343608ccba15eaaa6106fd970d52f3c8e9c](https://github.com/NAMEWTA/huhu/commit/5da47343608ccba15eaaa6106fd970d52f3c8e9c)；tree 98be50bd732d75290d4b69699e2fb004fe4727a1；Git原始父链顺序 4909508e57891f3aca0d04be4a1efe82c24cc1b7；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [4909508e5789](https://github.com/NAMEWTA/huhu/commit/4909508e57891f3aca0d04be4a1efe82c24cc1b7) 的普通测试登记：tests/e2e/workflows/storage-layout.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - browser-storage-layout：not run；原选择 1 项，实际0；workflows/storage-layout.spec.ts（源码 SHA256 9eac1b8d93077f739f0add965b80028a0684a336464edffedaf483c658bddfde）。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：StoragePage、storage.css；ux-system-settings.spec.ts:171及旧storage正常入口；新增storage-layout真实 spec。
- 原后续缺口（历史记录，不替代已知新事实）：A16/A22依赖；独立 storage owner，普通真实按钮回读并可与A17设置组合。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

[Windows 真实回读](../../2026-12-22-workbench-delivery-program/source/windows-journeys-cae23bc33.json) 中 storage-behavior、storage-layout 均通过。覆盖索引取消及重试、清除确认、同名导入拒绝、开关重开、四区包含块、索引卡与原文件。测试提交 cae23bc33，构建 dbb40d82c。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

部分。8f4a691b2 数据与存储四分区实际布局、索引重建取消重试、清除确认、包同名拒绝及重开通过。待同候选。 [本机分轮实录](../../2026-12-22-workbench-delivery-program/source/delivery-20261226.md)。

## 2026-12-27 · 同步确认与跨进程存储回读

[存储复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-cbb7509a3.json)补上数据库真实失败。只在本次合成库内持有 SQLite 写锁，清除报错后行和文件保留、原文可搜，释放后重新确认清除并重建成功。初次读配置文件和文件列表等待两项失败。

## 2026-12-27 · 08:22 存储与 Git 回执复验

部分。1c1fae42d 存储 6/6，含两次进程重开、提示开关、未完成操作、SQLite 写锁重试和原列表超时。待同版。 [Windows 实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c1fae42d.json) [关闭提示直接返回的首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-2594e6bdc.json)

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[旧版拒绝意图键，修正后服务器端](../../2026-12-22-workbench-delivery-program/source/windows-unit-ebcdeb2e6.json)四组各通过一项。[已领取的中断上传](../../2026-12-22-workbench-delivery-program/source/windows-unit-37a01d7fa.json)未提交时留下失败回执，上传领取和写入结果分开。7afee86fb 继承原操作号，桌面和 Web 同一引擎重开时支持回查，换引擎隔离。切换用途或附件选项后清旧结果。进程重启后不恢复界面的待查状态。服务器未领取请求时不得把找不到回执当作可重发。

[导出与进度、浏览器数据包、存储布局](../../2026-12-22-workbench-delivery-program/source/windows-unit-b68c067b7.json)旧界面 5 过 4 败，整合后 2/2、7/7、4/4。[真实存储与迁移](../../2026-12-22-workbench-delivery-program/source/windows-journeys-b68c067b7.json) 4/4，包含宽窄分区、原文件、清除与重建、导入同名拒绝和提示设置跨进程重开。故障与 SQLite 锁的既有独立结论仍限原版本。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[统计口径](../../2026-12-22-workbench-delivery-program/source/windows-unit-f5984a5e6.json)及[重试后回读](../../2026-12-22-workbench-delivery-program/source/windows-unit-ea1aabcba.json)各 5/5。重试由 2 项 1.5 KB 变为 1 项 768 B，筛选不改变 31 个索引文件和 17 篇笔记，全程无写。结合[四页宽窄屏往返、长中文和焦点](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json)及此前预览、待处理操作。

## 2026-12-27 · 14:39 短窗与回焦复验、存储权限首败

[授权实测首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-63626bb69.json)。按单路径授予后文件 2、笔记 1，预期各 2。受限浏览器的重建和清除按钮仍可用，两个操作均改变了测试库索引代号，桌面检索对照消失。测试使用合成库，末尾仍核对了原文件。应让计数逐路径判定，并同步约束重建、取消、清除和实际界面。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

[两项首败](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-63626bb69.json)分别来自计数回调收到多余的数组序号和数组，以及整库管理漏查知识范围。afb113041 逐条只传路径，[计数 3/3](../../2026-12-22-workbench-delivery-program/source/windows-unit-19ae5c647.json)。d30705d4e 在重建、取消和清除前核对整库范围，[授权、界面和包](../../2026-12-22-workbench-delivery-program/source/windows-unit-b51f2351a.json)四组通过。StoragePage 616 行超过上限 606，d7a91d112 拆出待处理操作的查询和时区，[结构与两端构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-2be06c4db.json)通过。

[首次实机复跑](../../2026-12-22-workbench-delivery-program/source/windows-journeys-2be06c4db.json) 3/4。受邀者文件和笔记从 1/1 到 2/2 再回到 1/1，撤权后预览消失且不能重建或清除。另一条关闭提示首次切换超时，[仅换临时卷](../../2026-12-22-workbench-delivery-program/source/windows-journeys-system-temp-2be06c4db.json)后按原时限两次重开及磁盘回读通过，原因未定。860aebe8a 明确 `indexScopeAllowed` 只描述范围，撤权关闭确认且恢复权限不自动重开，[定向核对](../../2026-12-22-workbench-delivery-program/source/windows-unit-828f699af.json)通过。[34a815b94 实机存储四项](../../2026-12-22-workbench-delivery-program/source/windows-journeys-34a815b94.json)均通过，包含空闲时受限取消请求拒绝。正在重建时的交叉取消另列。 [活动重建首测](../../2026-12-22-workbench-delivery-program/source/windows-journeys-024f243d9.json)中受邀用户打开 1200 篇笔记库的存储页超时。调整为先打开两端再重建，[二测](../../2026-12-22-workbench-delivery-program/source/windows-journeys-5e1288cc2.json)核实正在重建，独立请求上下文却遇到连接重置。不能把网络错误计为拒绝。 [第一轮夹具检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-024f243d9.json)和[两端先打开](../../2026-12-22-workbench-delivery-program/source/windows-unit-5e1288cc2.json)单列。 4f78961a3 改为用同一受邀页面发送一次真实请求。两端事先开好存储页，[7f80b880d 两项](../../2026-12-22-workbench-delivery-program/source/windows-journeys-7f80b880d.json)通过，桌面与 Web 均观察到重建中，Web 取消请求被明确拒绝，同代继续运行，桌面取消成功且保留搜索和原文。[静态检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-7f80b880d.json)。

## 2026-12-27 · 17:11 · 提交图和存储规则的窄屏复验

f58a82cd5 经 64872e09d 合入。[首轮](../../2026-12-22-workbench-delivery-program/source/windows-journeys-64872e09d.json)在第五组 Notion 浅色 320×568、18px 触控档失败，规则末格[宽 74.4、高 413、可见约 84%](../../2026-12-22-workbench-delivery-program/source/windows-storage-boundary-64872e09d.json)。[当次单测和构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-64872e09d.json)未覆盖这个几何问题。5faea2d4b 经 92e02850a 合入，容器不超过 40rem 时逐项标注，宽屏保留表格。随后[测量断言失败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-92e02850a.json)，[表格外宽 230 与行内 206](../../2026-12-22-workbench-delivery-program/source/windows-storage-boundary-92e02850a.json)不能等同。试验改核对可用行宽时，[换行路径中心落在行间空白](../../2026-12-22-workbench-delivery-program/source/windows-storage-inline-boundary-92e02850a.json)。[行数门禁也失败](../../2026-12-22-workbench-delivery-program/source/windows-unit-92e02850a.json)，598 行超过 587 的上限。

78351e602 经 0cab6fd60 合入。分离规则表，复核单元格与行内容区相差至多 1px，逐行检查文本命中，仍要求可见比例至少 0.99。[单测 6/6、行数、类型、格式及双端构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-0cab6fd60.json)和[两条实际旅程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0cab6fd60.json)通过。[触控 Web 八组实测](../../2026-12-22-workbench-delivery-program/source/windows-storage-appearance-0cab6fd60.json)覆盖存储四区、长路径和看板设置，同时核对原文件、整板状态及未发生保存、清索引或重建。

Windows 独立桌面启动宿主，合成资料库。八组取样覆盖四主题明暗、320 至 1920 六档宽度、568 和 800 高度、字号 12/14/18、三密度和降动效。仅证明这些组合及所跑操作，同版的 U、P 与跨场景验收仍开放。
