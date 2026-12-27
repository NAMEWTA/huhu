# B15 · B15 卡片设置分组和草稿回读 · 验证进展（未签收）

原票：[同名任务](../tasks/15-card-settings.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation incomplete（非当前已通过）。原要求：标题/尺寸/复制/移除分组、窄屏及取消整板、保存回读。
- 当前具体收口：冻结含同一看板草稿按实例分组。#483和#484 dashboard unit10项9过1红480；#484真实category为null-or-undefined-access且symbol=open，已证实原测试在原生Dialog卸载后误解引用。新候选修原退出语义并继续原真实焦点/草稿断言，未跑新完整10及两宿、安装包实际case。A23 Node 26项dashboard报告身份检查不是实际包通过。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b15-dashboard-card-settings-20261225 → [f7ed0eb1583f55e57e0a08c6da4825eef32c27d6](https://github.com/NAMEWTA/huhu/commit/f7ed0eb1583f55e57e0a08c6da4825eef32c27d6)；tree 584be3d14975f6f0aa20e61fbb405dd424276320；Git原始父链顺序 44fa9f2a44918c87a8213ade5b70bdbbcc7a5ff9；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [44fa9f2a4491](https://github.com/NAMEWTA/huhu/commit/44fa9f2a44918c87a8213ade5b70bdbbcc7a5ff9) 的普通测试登记：packages/workbench/test/dashboard-draft.test.tsx, tests/e2e/workflows/b15-dashboard-card-settings.spec.ts, tests/e2e/workflows/dashboard-appearance-package.spec.ts；登记不代表执行。
- 实际本机 remote-tracking feat/b15-native-settings-close-20261225 → [75ae32d64b9b39b9d538a7074e8f4fd2cd2e0f70](https://github.com/NAMEWTA/huhu/commit/75ae32d64b9b39b9d538a7074e8f4fd2cd2e0f70)；tree 2fd53c1697d6eede28b96e80feda5c6ab4ec9bce；Git原始父链顺序 f542d45abaeb841534f616477c29c57863d7afee；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [75ae32d64b9b](https://github.com/NAMEWTA/huhu/commit/75ae32d64b9b39b9d538a7074e8f4fd2cd2e0f70) 的普通测试登记：packages/workbench/test/dashboard-draft.test.tsx；登记不代表执行。
  - 叶/直接前置提交 [f542d45abaeb](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee) 的普通测试登记：plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-dashboard-draft：incomplete；total=10，passed=9，failed=1，skippedOrOther=0；packages/workbench/test/dashboard-draft.test.tsx（源码 SHA256 3c77b651794b43b678aaa599452c28c497533cabcbd0c3378ac00d0a15e582a0）；失败 ID 7829c0adb92551ab6cafea10cbe8d235bef2c755151efd48c67180dfdfc29b0e，源行 480，类别 other。
  - node-dashboard-manifest：passed；tests=26，pass=26，fail=0，cancelled=0，skipped=0，todo=0；scripts/check-candidate-report-dashboard.test.mjs（源码 SHA256 975f5bfe18c8bdd77a0579d2f993ce0c5b4c166f89ea58caccc433571505fe18）。
  - browser-dashboard-native-web：not run；原选择 1 项，实际0；workflows/b15-dashboard-card-settings.spec.ts（源码 SHA256 b62e7bb38814804f5306d26bec25300b0619bdb84e4a525bc3abca208688cedb）。

- [同源原正式诊断 #484](https://github.com/NAMEWTA/huhu/actions/runs/51721646134) QA 816e40e75c3bb4ab35723e950a014ce653c77762，同 f542，原件 SHA256 638866035cac7fa6332aa06bb0bb2ff0dbfeca26eb8f13beb1e838a8bdb295c3。unit-dashboard-draft 实际再次 9/10，1失败，0skip；原源行 480；类别 null-or-undefined-access；固定源码符号 open, dialog, expect。一切后续补片需新的真实运行。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：packages/workbench/test/dashboard-draft.test.tsx；dashboard-appearance-package 原两个候选用例仅包模式；新增精确普通原生/候选。
- 原后续缺口（历史记录，不替代已知新事实）：与A17首页绑定，一次候选真实产品普通case + 最终包，保留取消后恢复业务对象。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

[Windows 工作室及卡片](../../2026-12-22-workbench-delivery-program/source/windows-journeys-cae23bc33.json) 通过。覆盖窄屏重开、冲突、停用占位、零卡恢复、桌面与 Web 分区及整板撤销。构建 dbb40d82c。候选安装包未验证。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

部分。8f4a691b2 桌面与 Web 卡片、整板撤销、工作室冲突和关窗保存或放弃草稿通过。待冲突中关窗组合及同候选。 [本机分轮实录](../../2026-12-22-workbench-delivery-program/source/delivery-20261226.md)。

## 2026-12-27 · 同步确认与跨进程存储回读

[独立桌面关窗](../../2026-12-22-workbench-delivery-program/source/windows-journeys-51a72c613.json) 1/1，验证关闭中另一端改板时保留当前输入和焦点，采用新布局后再关窗，重新核对笔记与面板修订。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[两项反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-b68c067b7.json)在冲突后继续编辑时丢失对照入口，在没有本库快照时仍调用保存。125137cbd 统一保存、继续编辑和关窗条件，保留原修订冲突与原意图。草稿文件 13/13。失权与重新授权只在组件层验证。

[实机首轮](../../2026-12-22-workbench-delivery-program/source/windows-journeys-b68c067b7.json)卡片设置和工作室通过，关窗冲突定位器同时匹配页面状态栏和退出中的提示段落。bac09e21b 直接断言可见状态栏，继续编辑后再次验证对照提示和禁用保存。保持原修订、未结算笔记与采用最新后关窗的检查。[同一构建复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-838038060.json) 3/3，含桌面和 Web 复制、编辑标题与尺寸、取消和回读。候选安装包、同版矩阵留待终验。

## 2026-12-27 · 14:39 短窗与回焦复验、存储权限首败

[受邀 Web 验证](../../2026-12-22-workbench-delivery-program/source/windows-journeys-63626bb69.json)通过。编辑中撤销、送达前撤销返回 401、落盘后延迟返回 200，核对同库不同主体、新标题和筛选草稿、修订、布局及磁盘字节。新主体凭证独立签发，原密钥不复活。

## 2026-12-27 · 16:23 · 工作区和推送回查、目录撤权与实包看板

[桌面、Web 与关窗冲突](../../2026-12-22-workbench-delivery-program/source/windows-journeys-42f069a1e.json)和[Windows 非发布包](../../2026-12-22-workbench-delivery-program/source/windows-journeys-packaged-42f069a1e.json)通过。编辑两张原有卡片后移除概览，取消后整板未改。重做两项编辑，仅一次整板保存，刷新并重开两卡读回。独立关窗用例由另一端制造修订冲突，保留看板草稿和未结算笔记。 独立审查指出只核宽度可能漏掉窗口限高，8f5ba26df 同时核实宽高。1280×900、390×568 和 320×568 见[工作台复测](../../2026-12-22-workbench-delivery-program/source/windows-journeys-eaf77a8f0.json)、[实包复测](../../2026-12-22-workbench-delivery-program/source/windows-journeys-packaged-eaf77a8f0.json)和[检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-eaf77a8f0.json)。

## 2026-12-27 · 17:11 · 提交图和存储规则的窄屏复验

0cab6fd60 [触控结果](../../2026-12-22-workbench-delivery-program/source/windows-storage-appearance-0cab6fd60.json)及[Windows 旅程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0cab6fd60.json)逐组核对看板和未执行写入。Windows 独立桌面启动宿主，合成资料库。八组取样覆盖四主题明暗、320 至 1920 六档宽度、568 和 800 高度、字号 12/14/18、三密度和降动效。仅证明这些组合及所跑操作，同版的 U、P 与跨场景验收仍开放。
