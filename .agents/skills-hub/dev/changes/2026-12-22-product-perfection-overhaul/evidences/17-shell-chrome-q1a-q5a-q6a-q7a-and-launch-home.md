# A17 · 17 壳层 Q1-A/Q5-A/Q6-A/Q7-A、启动页 Q4-A、独立 Web 登录、无桥接恢复页与首页工作室 · 验证进展（未签收）

原票：[同名任务](../tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation incomplete（非当前已通过）。原要求：顶栏/底栏、悬浮Rail、日月/恢复、启动/登录、首页工作室事务。
- 当前具体收口：Recovery 原文候选在历史 f542；#483没有 A17 专有真实旅程。首页草稿 B15 测试不是 A17 顶栏/一级导航/启动页/恢复原型验收；需工作台与原型同状态核对。

## 实际来源与分支边界
- 实际本机 remote-tracking fix/a17-recovery-original-document-20261225 → [6b1ec1bc4197d9642d5f24d11f6f0b59ccbcc95a](https://github.com/NAMEWTA/huhu/commit/6b1ec1bc4197d9642d5f24d11f6f0b59ccbcc95a)；tree d39e9f23995a32f32be563ce91d973f35fd32eaa；Git原始父链顺序 9d676e41b7f73f62bd83873be1f7444b81d87783；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [9d676e41b7f7](https://github.com/NAMEWTA/huhu/commit/9d676e41b7f73f62bd83873be1f7444b81d87783) 的普通测试登记：apps/desktop/test/window-recovery.test.ts, tests/e2e/window-chrome.spec.ts, tests/e2e/workflows/recovery-startup.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：tests/e2e/window-chrome.spec.ts；普通workbench shell、standalone-web、dashboard原入口。
- 原后续缺口（历史记录，不替代已知新事实）：A16样式前置；顶栏及恢复独立真实平台+真实prototype，兼管B15。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

产品 dbb40d82c，Windows 独立桌面。[组合 4](../../2026-12-22-workbench-delivery-program/source/windows-journeys-cae23bc33.json) 的工作室、卡片、存储回读通过，首页 U03 首败 4 项。按日期前缀和实际快捷菜单限定检查，新增第二次取消后的空写回读。[下一轮](../../2026-12-22-workbench-delivery-program/source/windows-journeys-7fd56c9a3.json) 引擎首屏超时，保存流水后没有首页标题。改为显式回到首页，断言菜单打开后再点标题关闭。[1722d505b 的五项](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1722d505b.json) 按原时限全过，含跨断点触控、回焦和单次提交。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`0690ece67` [两端实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0690ece67.json) 4/4。受管示例与重启、窄屏导航、首页工作室整板冲突、Web 深链登录及恢复均有命中。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

看板订正见 B15。[草稿 13/13](../../2026-12-22-workbench-delivery-program/source/windows-unit-b68c067b7.json)与[关窗、卡片和首页工作室 3/3](../../2026-12-22-workbench-delivery-program/source/windows-journeys-838038060.json)。失去写权限、暂时读不到本库视图时阻止提交，继续修改保留冲突标记。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

[首次实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-c92bc4939.json)全屏按旧侧栏多计 45 px，浅色 #fff 未匹配 #ffffff，崩溃后读旧帧超时。按合并顶栏同帧核对几何，主题仍逐字段匹配，先确认崩溃后新文档。[标题栏 6/6](../../2026-12-22-workbench-delivery-program/source/windows-journeys-806b95900.json)，深链回到地址后未显示原计划。19f3c02ec 首次连接同库时消费计划链接，[回程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-86e0d7ddd.json)两次通过。另查驻留页签、离开、换库和真实可见性。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

[旧构建首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-cca859536.json)有 3 项。[修复后 6+3 项](../../2026-12-22-workbench-delivery-program/source/windows-journeys-6b09aa377.json)包括无库重载失败再试、恢复页三种关窗选择、崩溃后可见计划、停放页、历史与 A→B→A 切库。准入拒绝和旧连接晚到另见[定向测试](../../2026-12-22-workbench-delivery-program/source/windows-unit-plan-5cc836079.json)，工作台类型仍待复验。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[壳层、受管副本、首页和独立 Web 深链](../../2026-12-22-workbench-delivery-program/source/windows-journeys-c92bc4939.json)与[Windows 标题栏](../../2026-12-22-workbench-delivery-program/source/windows-journeys-806b95900.json)覆盖真实宿主。另核 [u17-02 切身份](../../2026-12-22-workbench-delivery-program/source/windows-journeys-20261226.json)、[双页草稿退出](../../2026-12-22-workbench-delivery-program/source/windows-journeys-62aff085f.json)和[工作室冲突与重开](../../2026-12-22-workbench-delivery-program/source/windows-journeys-838038060.json)。93e78b192 [示例 5、浏览器草稿 19](../../2026-12-22-workbench-delivery-program/source/windows-unit-supplement-93e78b192.json)、[恢复 6](../../2026-12-22-workbench-delivery-program/source/windows-journeys-93e78b192.json)通过。
