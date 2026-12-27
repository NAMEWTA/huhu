# A21 · 21 邮件、账本、保险箱与插件中心体验精修、K06 开关收口与超大文件拆解 · 验证进展（未签收）

原票：[同名任务](../tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：Mail/Ledger/Safe/PluginCenter 统一布局和状态、去轮询、4大文件拆解。
- 当前具体收口：后续 eventful Mail 观察候选不在 f542 旧报告范围。A04/A05/A08历史各有独立原行为，不替代本票 Mail/Ledger/Safe/Plugins Center 全体视觉、规模与生命周期。冻结联合无本票专有真实验证。

## 实际来源与分支边界
- 实际本机 remote-tracking fix/a21-eventful-mail-observation-20261225 → [7ef0907f15a07c8174f6197a18d290400fd451f4](https://github.com/NAMEWTA/huhu/commit/7ef0907f15a07c8174f6197a18d290400fd451f4)；tree 978cae1ddba8a2b4a4a42916102f019e68afc3d1；Git原始父链顺序 69b183070c6d216ec62d0ed15e517aa28c56bba2；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [7ef0907f15a0](https://github.com/NAMEWTA/huhu/commit/7ef0907f15a07c8174f6197a18d290400fd451f4) 的普通测试登记：tests/e2e/workflows/mail.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：原 Mail、Ledger、Safe、插件中心普通入口与单测。
- 原后续缺口（历史记录，不替代已知新事实）：独立按插件拆解、不跨A19/20；普通同SHA组合；已有邮件原收据仅作回归对照。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 实机与边界复验

部分。邮件两处分栏、断网重试和响应丢失、保险箱锁定时模块调用及撤销已有定向复验。待最终同版与跨页。 见[Windows 回执](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f02392ae8.json)。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

部分。邮件快捷键、可见 60 秒无轮询和外部插件重新信任通过。插件权限定位首败后在活动面板复验通过。保险箱锁定时模块调用及撤销已有回执。待同版跨页。 [本机分轮实录](../../2026-12-22-workbench-delivery-program/source/delivery-20261226.md)。

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

[设备目录不可用](../../2026-12-22-workbench-delivery-program/source/windows-unit-e6c3e022b.json)仍可使用库内持久凭据。独立复核发现无回执库时报可用却不能开始授权，[邮件 OAuth](../../2026-12-22-workbench-delivery-program/source/windows-unit-6bf1401a4.json)修复后 3/3。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

[分文件单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-07d5913e7.json)插件中心 20 过，邮件 27 过，账本 29 过，保险箱 101 过。插件中心另核对[回执丢失、版本和工具开放](../../2026-12-22-workbench-delivery-program/source/windows-journeys-72c3d2d37.json)、[外部包摘要与启动重试](../../2026-12-22-workbench-delivery-program/source/windows-journeys-830360898.json)及[MCP 停用与入口](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f02392ae8.json)。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[报表与图表](../../2026-12-22-workbench-delivery-program/source/windows-unit-9235d33f4.json) 5+8 通过。邮件列表按事件刷新，MailPresentation 使用绝对时间。mail-observation 的 30 秒时钟只会在日期窗口发生变化时改变范围，不循环刷新邮件。未将绝对时间报为相对时间。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

[Mail 保存与观察](../../2026-12-22-workbench-delivery-program/source/windows-unit-9bec8ab27.json)覆盖三个快捷键和健康时不轮询，[内搜、安全表格、余额动效与保险箱](../../2026-12-22-workbench-delivery-program/source/windows-unit-07d5913e7.json)配合[金额精度](../../2026-12-22-workbench-delivery-program/source/windows-unit-9235d33f4.json)、[Safe 组件边界](../../2026-12-22-workbench-delivery-program/source/windows-unit-61173f04f.json)回读。[专项补验](../../2026-12-22-workbench-delivery-program/source/windows-unit-supplement-482d949e7.json)覆盖日期窗口与图表 memo。邮件显示绝对时间，30 秒仅核对日期边界。余额按现有动效规范小幅位移，未引入滚轮动画。保留原全量门槛。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

[共享职责检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-dfe301542.json)和[Windows 工作台](../../2026-12-22-workbench-delivery-program/source/windows-journeys-dfe301542.json)已覆盖插件中心、账本输入与保险箱锁梁。保险箱两项定向单测，仍须全量验收。

## 2026-12-27 · 19:13 · 已切至独立检出，目录提交时机与分片前提复验

[原推送检查](../../2026-12-22-workbench-delivery-program/source/windows-ci-51ccc1169.json)与[本机修正](../../2026-12-22-workbench-delivery-program/source/windows-unit-f6ff2aad9.json)。Mail 向导、MCP 来源和策略目录共 41/41。
