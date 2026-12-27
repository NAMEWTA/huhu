# B11 · B11 修复任务正文的假缺页 · 验证进展（未签收）

## 2026-12-26 Windows 定向复验 · d84f7b3a44f833b7e6be5757fed1ef92dd63831c

Windows 隔离桌面 tests/e2e/knowledge/note-timeline.spec.ts 的组合 3 实测同一任务正文与相关资源跳转，比较草稿并恢复选区通过。见[文档详情实测](05-note-timeline.md)。该项不单独证明撤权或跨资料库的链接隔离。

原票：[同名任务](../tasks/11-task-links.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation incomplete（非当前已通过）。原要求：任务正文和相关资源同一链接、歧义正常显示、已有笔记和普通创建/draft回读。
- 当前具体收口：冻结任务 canonical MDX和草稿不重挂切片，两组指定ordinary unit通过；未跑本票实际任务描述/授权候选/窄窗入口。最新 compact reference routing见5ebc父链，后续真入口待回执。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b11-canonical-task-links-20261225 → [6bd33cb4a0df811d7c8a4f1cdf9d0aa787e87a4a](https://github.com/NAMEWTA/huhu/commit/6bd33cb4a0df811d7c8a4f1cdf9d0aa787e87a4a)；tree 2379931a54090ef0379ede7c362db5b0d60c4ff0；Git原始父链顺序 8e240c6e858fa05de56a4e24abc97270c669a51b；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [8e240c6e858f](https://github.com/NAMEWTA/huhu/commit/8e240c6e858fa05de56a4e24abc97270c669a51b) 的普通测试登记：packages/editor/test/compact-link-navigation.test.tsx, plugins/tasks/test/tasks-module.test.tsx；登记不代表执行。
- 实际本机 remote-tracking feat/b11-compact-reference-routing-20261225 → [d8f315a62d4c554173df8721a95f448f3f5fdbc7](https://github.com/NAMEWTA/huhu/commit/d8f315a62d4c554173df8721a95f448f3f5fdbc7)；tree 851811e477f6502aef25dcc167e0e40745b6b89a；Git原始父链顺序 c65a2178e4c07b9ebd3db98ccadf2071fccf2762；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [c65a2178e4c0](https://github.com/NAMEWTA/huhu/commit/c65a2178e4c07b9ebd3db98ccadf2071fccf2762) 的普通测试登记：tests/e2e/workflows/task-journey.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-compact-links：passed；total=2，passed=2，failed=0，skippedOrOther=0；packages/editor/test/compact-link-navigation.test.tsx（源码 SHA256 207426704d243be28b95213f46b0b7bd0ffacffdc8c9995ec3a9d83b5168f0d6）。
  - unit-task-links：passed；total=2，passed=2，failed=0，skippedOrOther=0；plugins/tasks/test/tasks-module.test.tsx（源码 SHA256 580311c7d652a42bc4d2f6b84bcf8e9a31def7a69c759fc8a06a5a22d94f0a9b）；另 116 个原登记未选中/未执行。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：plugins/tasks/test/task-references.test.tsx、TaskReferences.tsx 现有；task-journey普通入口。
- 原后续缺口（历史记录，不替代已知新事实）：A19 Tasks与Notes公共契约，补真实已存在笔记点击与草稿。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[改名与回读](../../2026-12-22-workbench-delivery-program/source/windows-journeys-b68c067b7.json)通过。带斜线目录遇 MDX 首页返回普通目录，跨模块打开又可能误选大小写相近的相邻目录。[单测反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-5156453d2.json)。4294ae32e 限定已授权目录和精确首页，歧义不代选，无首页保持目录，任务 3/3、笔记导航 7/7。新双端首页旅程待新构建。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[四个实机场景](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json)核对正文和相关资源、改名后重读、返回保草稿、明确缺页的取消与确认创建，包含独立 Web。目录首页及邻近同名的单测见 5156453d2。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[双端任务正文与相关资源](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json) 4/4，[路径与歧义](../../2026-12-22-workbench-delivery-program/source/windows-unit-5156453d2.json) 10/10。93e78b192 [撤权与创建](../../2026-12-22-workbench-delivery-program/source/windows-unit-supplement-93e78b192.json) 2+8 通过，真实引擎 1/2，取消与重复确认场景超时。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[同一产品真实引擎](../../2026-12-22-workbench-delivery-program/source/windows-unit-real-git-93e78b192.json)取消与重复确认重跑通过，2/2。未调整超时。结合此前 4 条真实入口、歧义、撤权及创建验证。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

[重载首轮](../../2026-12-22-workbench-delivery-program/source/windows-journeys-024f243d9.json)180 秒超时。窄屏已恢复任务详情，列表不可操作。8e9392d2b 直接核对恢复的任务、计划 ID、修订、台北时间与 UTC，[重测](../../2026-12-22-workbench-delivery-program/source/windows-journeys-5e1288cc2.json)通过，启停、删除、任务和文档回读均通过。

## 2026-12-27 · 16:23 · 工作区和推送回查、目录撤权与实包看板

[受邀 Web 1/1](../../2026-12-22-workbench-delivery-program/source/windows-journeys-42f069a1e.json)。准备新建后，所有者在同一会话内收紧目录权限。确认框关闭，旧确认拒写，再次核对也不产生文件。正文和相关资源分别打开获准候选，撤权目录与独有正文未出现在列表、悬浮或提示中。任务版本、修订、正文、原件及目标目录逐项读回。
