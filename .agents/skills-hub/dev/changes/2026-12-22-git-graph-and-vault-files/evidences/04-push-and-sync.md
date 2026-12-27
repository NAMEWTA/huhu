# B04 · B04 分清纯推送和受控同步 · 验证进展（未签收）

原票：[同名任务](../tasks/04-push-and-sync.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation incomplete（非当前已通过）。原要求：本地bare同步指定已提交、范围确认/取消、原refs/index与内容不变。
- 当前具体收口：冻结含明确HEAD独立只推送及实际权限再核；4个普通本地bare选定case通过，不等于完整真实主界面/主机同步。真实界面未跑，原范围同步须原样保留。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b04-confirmed-branch-push-20261225 → [3da18c0af2ad2213de4a7b7c7d12872c885616aa](https://github.com/NAMEWTA/huhu/commit/3da18c0af2ad2213de4a7b7c7d12872c885616aa)；tree 233d280c38df88b0cd05e77d4ee0d0ea0976883e；Git原始父链顺序 2448e660236232e18eddcba0ce148f7ac26cdc79；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-versioning-motion：passed；total=30，passed=30，failed=0，skippedOrOther=0；plugins/versioning/test/workbench-motion.test.tsx（源码 SHA256 d4512dc48597bd857b9c2aa78dc35a8ca3f858429b92ec06ef887214675bd3a8）。
  - unit-branch-delivery：passed；total=4，passed=4，failed=0，skippedOrOther=0；plugins/versioning/test/sync.test.ts（源码 SHA256 6eab76fc3343729363410f322085c096ae57b276b9a151444d6efb88dbe208d4）；另 24 个原登记未选中/未执行。
  - browser-versioning-desktop：not run；原选择 1 项，实际0；workflows/versioning-ux11.spec.ts（源码 SHA256 39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17）。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：plugins/versioning/test/sync.test.ts；versioning-ux11普通同步入口。
- 原后续缺口（历史记录，不替代已知新事实）：与A22/B03共享事务边界，合成普通本地远端，不触及用户远端。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 实机与故障复核

Windows 实机 [e67894e5a 图谱组合](../../2026-12-22-workbench-delivery-program/source/windows-journeys-e67894e5a.json) 重跑通过。纯推送只更新离线裸库预期引用，检查禁止路径历史、工作副本、index、账本与 MCP 默认排除、预览取消和一般冲突取消。首次超时及双机合成环境见 [B03](03-working-tree.md)。双库显式收发已在 [bed9c957b](../../2026-12-22-workbench-delivery-program/source/windows-journeys-bed9c957b.json) 定向通过。待同候选全部复验。

## 2026-12-26 · Windows 实机与边界复验

部分。纯推送与同步原行为有回归，2c6062ebf 另验缺键拒绝和冲突时整组选择。待同版组合。 见[冲突与同步](../../2026-12-22-workbench-delivery-program/source/windows-unit-2c6062ebf.json)。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

在验。8f4a691b2 纯推送通过。普通同步仍可直接提交的缺口已在 b41232fff 接入预览与一次确认。范围、分支、远端漂移单测 2/2，界面 14/14。首次类型及行数检查失败，需复验和同版组合。 [本机分轮实录](../../2026-12-22-workbench-delivery-program/source/delivery-20261226.md)。

## 2026-12-27 · 同步确认与跨进程存储回读

[首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-a1b36eaf5.json) 0/4，[中途复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-e9950dbae.json) 2/4，两个消息重名及取消前跟踪引用被改写。[44d1d67be](../../2026-12-22-workbench-delivery-program/source/windows-journeys-44d1d67be.json) 4/4，取消后核对引用、索引和文件原样，冲突后核对本地提交及远端。另见[目标与授权反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-44d1d67be.json)。

## 2026-12-27 · 08:22 存储与 Git 回执复验

部分。1c1fae42d 纯推送、同步组 4/4 和冲突回读通过。33fe24f34 定向单测 16/16。待候选及包验。 [Windows 实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c1fae42d.json) [单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-33fe24f34.json) [手册](../../2026-12-22-workbench-delivery-program/source/windows-unit-bca6a65cf.json)

## 2026-12-27 · 09:04 桌面六态、技能安装与同步反例

部分。d3ba3add8 加测 16 败 1 过，含误发目标和撤权。dbc229898 已整合在途历史、分叉回执、目标和续推修正，待复验。 [首败和对照](../../2026-12-22-workbench-delivery-program/source/windows-unit-d3ba3add8-regressions.json)

## 2026-12-27 · 09:26 四槽、同步确认和减少动效

部分。dbc229898 修正普通确认、排除历史、分叉和续推，三组定向 60/60。9f2b16efc 长路径经列表核对，图谱推送超时原限重跑通过。待最终同版。 [三组单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-dbc229898.json) [首轮](../../2026-12-22-workbench-delivery-program/source/windows-journeys-916f01b28.json) [复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9f2b16efc.json)

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

[数据包边界](../../2026-12-22-workbench-delivery-program/source/windows-unit-6bf1401a4.json)排除四种设备派遣控制目录，保留库内持久凭据。普通 Git 同步与用户主动完整备份范围不同。未改普通推送的排除历史与确认条件。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

纯推送的授权检查早于凭据读取及 Windows 辅助程序准备。失权后仍尝试发送，未发送的旧批准又会永久挡住同坐标新批准。[先败后验](../../2026-12-22-workbench-delivery-program/source/windows-unit-5156453d2.json)。e2cac1026 在最终交给 Git 前复核，已证明未发送且当前批准为同一主体的新批准时才在原操作号恢复。未知和已完成不重发。新增认证测试 3/3，原同步文件筛选 6/6，另 41 项未选。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[双端回读](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json)本地 bare 只推既有提交，检查 index 与工作文件。账本和 MCP 三项勾选、取消、重开全关。范围同步预览显示本地提交，分叉冲突后核实各端与取消效果。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[后台与手动同步竞争](../../2026-12-22-workbench-delivery-program/source/windows-unit-acdd76c07.json)在 9d3e91bfe 后 2/2，使用真实 bare 远端。前台排队时后台已经推送，陈旧批准不能再发，核对原意图、index 与未跟踪文件。桌面拉取的测试改为预览后提交确认号，保留 GIT_CONFLICT 的核对。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[同步实仓](../../2026-12-22-workbench-delivery-program/source/windows-unit-f5984a5e6.json) 48 过，Windows 文件名含星号用例 1 跳。核对历史已删、临门更换目标、远端前移和纯推送保留本地内容。[授权与发送中断](../../2026-12-22-workbench-delivery-program/source/windows-unit-5156453d2.json)先 2 败后 3 过，明确未发送与结果未知分别恢复。结合[后台并发](../../2026-12-22-workbench-delivery-program/source/windows-unit-acdd76c07.json)及两端真实操作。未触发线上推送。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

[同库提交、纯推送和同步](../../2026-12-22-workbench-delivery-program/source/windows-journeys-7f80b880d.json)通过。纯推送只发送已提交历史，随后仅同步一份独立文稿，核对两端 HEAD、文件和暂存。恢复临时排除规则后各项范围默认仍关闭，全部勾选后取消无回执。第二客户端制造分叉，冲突取消后确认工作区、暂存和两端历史。初次预览的索引观察副作用见 [Git 对照](../../2026-12-22-workbench-delivery-program/source/windows-index-observer-8923493b8.json)。

## 2026-12-27 · 16:23 · 工作区和推送回查、目录撤权与实包看板

[工作台 3 项](../../2026-12-22-workbench-delivery-program/source/windows-journeys-42f069a1e.json)和[引擎 3 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-42f069a1e.json)通过。合成 bare 拒收后解除限制，再回查仍没有新分支。另一组真实写入后丢弃响应，将合成远端引用退到原提交的父提交。回查给出原回执，新位置保持不变。两次业务批准完全一致，未重新发送。HTTP 回环端返回 401，预览返回 GIT_AUTH_FAILED，未请求推送，HEAD、暂存与原稿未变。
