# B08 · B08 标签按需上浮并精简工具栏 · 验证进展（未签收）

原票：[同名任务](../tasks/08-tree-tools.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：按需标签浮层，原树操作、焦点/键盘/窄屏；计数一致。
- 当前具体收口：冻结含标签按需浮层、逐层目录候选，精确原 native入口未运行。宽窄标签、键盘/触控与真实逐层读取预算仍要原 spec；B09 scoped unit不能替代本票。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b08-notes-tree-tag-popup-20261225 → [f5a16ebd2d4ec2adfe2d1b19fb7eaaa563e49979](https://github.com/NAMEWTA/huhu/commit/f5a16ebd2d4ec2adfe2d1b19fb7eaaa563e49979)；tree 05a3ec02ba8a6b14d3b33f803999ba8a508c0331；Git原始父链顺序 14eedb7f6556668abc90343553a406f2b8e3ad96；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [14eedb7f6556](https://github.com/NAMEWTA/huhu/commit/14eedb7f6556668abc90343553a406f2b8e3ad96) 的普通测试登记：tests/e2e/knowledge/editor-parity-shell-mounts.spec.ts, tests/e2e/knowledge/editor-s3-properties.spec.ts, tests/e2e/knowledge/explorer-keyboard.spec.ts, tests/e2e/knowledge/knowledge-combined.spec.ts, tests/e2e/visual-audit.spec.ts, tests/e2e/workflows/acceptance.spec.ts, tests/e2e/workflows/p7-knowledge.spec.ts, tests/e2e/workflows/ui09-touch-targets.spec.ts, tests/e2e/workflows/ux-matrix.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - browser-tree-tags：not run；原选择 1 项，实际0；knowledge/explorer-keyboard.spec.ts（源码 SHA256 f1e1ce9e4bf2f06f0f0bed147a6f5e74c0494780c2d8635b64203b41601d91fc）。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：plugins/notes/test/explorer-deps.test.ts；tests/e2e/knowledge/explorer-keyboard.spec.ts 旧普通入口。
- 原后续缺口（历史记录，不替代已知新事实）：等A18/A19共用浮层，合成小树普通场景一次采证。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 实机与边界复验

部分。按实机复核标签列表、完整标签视图和返回文件树的入口。bccecc338 已更新图文。待同版。 见[Windows 回执](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f02392ae8.json)。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[d84f7b3a4](../../2026-12-22-workbench-delivery-program/source/windows-journeys-d84f7b3a4.json)文件标签、键盘触控、弹层返回与叠加场景。星标、日记、档案模板和降动效覆盖待补。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

标签和显示规则叠加，独立 Web 暂显不写、恢复再计数，在[c92bc4939](../../2026-12-22-workbench-delivery-program/source/windows-journeys-c92bc4939.json)与[806b95900](../../2026-12-22-workbench-delivery-program/source/windows-journeys-806b95900.json)各过一次。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[标签与键盘](../../2026-12-22-workbench-delivery-program/source/windows-journeys-d84f7b3a4.json)对照 explorer-keyboard 中的 CDP 触控、长列表滚动、降动效及焦点恢复。与显示规则叠加的重新计数另见 806b95900。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[星标与模板回读](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f5984a5e6.json)在 93e78b192 构建打开 P7 采集开关，2/2。[资源树回归](../../2026-12-22-workbench-delivery-program/source/windows-journeys-fa82b337f.json)含标签浮层、键盘触控、折叠定位和逐层列举。日记、档案和普通导入单独回读。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

[真实拖入、档案标签、日记](../../2026-12-22-workbench-delivery-program/source/windows-journeys-calendar-fa82b337f.json)与[普通导入、同名不覆盖](../../2026-12-22-workbench-delivery-program/source/windows-journeys-3aca0383a.json)补足现有星标和模板证据。窄屏滑动两次缺少 scrollend，[触点诊断](../../2026-12-22-workbench-delivery-program/source/windows-pan-4c5c5cf2e.json)显示已达边界，仅等 touchend 和两帧仍未触发后续点击。5a6577e6b 按实际溢出逐帧移动，保留原滚动结束和点击断言，[5/5](../../2026-12-22-workbench-delivery-program/source/windows-journeys-482d949e7.json)。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

[触控矩阵](../../2026-12-22-workbench-delivery-program/source/windows-vault-files-appearance-89b593d64.json)及[工作台旅程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-89b593d64.json)通过。首败、测试修订和未覆盖组合见[B09 证据](09-batch-paths.md)。
