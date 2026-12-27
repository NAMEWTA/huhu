# B01 · B01 进入项目提交图并浏览拓扑 · 验证进展（未签收）

原票：[同名任务](../tasks/01-graph-navigation.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation partial（非当前已通过）。原要求：真实图首屏/390px、1000/1001与父关系、键盘/滚动/换库。
- 当前具体收口：冻结含默认真实工作树图与分页布局，#483 graph/model/selection/target/local 普通 scoped pass；真实 workspace/sync U01 两case未跑。旧#477 workspace U01实际断言红，不能用旧sync成功冒称新分页/窄栏。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b01-graph-default-entry-20261225 → [b4d4487305f7698fa97c0895f907d293bce5a3c9](https://github.com/NAMEWTA/huhu/commit/b4d4487305f7698fa97c0895f907d293bce5a3c9)；tree d02ce70ab75ffdd5d47af048ebe35345bbcfde15；Git原始父链顺序 54e266fbfbfe91d5b29ebd2f4c7b2718a3bcbb20；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [b4d4487305f7](https://github.com/NAMEWTA/huhu/commit/b4d4487305f7698fa97c0895f907d293bce5a3c9) 的普通测试登记：plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。
  - 叶/直接前置提交 [54e266fbfbfe](https://github.com/NAMEWTA/huhu/commit/54e266fbfbfe91d5b29ebd2f4c7b2718a3bcbb20) 的普通测试登记：plugins/versioning/test/versioning-entry.test.tsx；登记不代表执行。
- 实际本机 remote-tracking feat/b01-graph-layout-and-paging-20261225 → [f408436248a2a06e5a6f124af4bb8e7e545061ba](https://github.com/NAMEWTA/huhu/commit/f408436248a2a06e5a6f124af4bb8e7e545061ba)；tree 04dafceeeb77bde7fddef20f86c0de9ab10f672d；Git原始父链顺序 f8fccb74d0394f5cd42a13551bf0aa02e8024aa3；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [f408436248a2](https://github.com/NAMEWTA/huhu/commit/f408436248a2a06e5a6f124af4bb8e7e545061ba) 的普通测试登记：packages/ui/test/commit-graph-resize.test.tsx, packages/ui/test/commit-graph-selection.test.tsx, packages/ui/test/commit-graph.test.ts, packages/workbench-app/test/keepalive-business.test.tsx, plugins/homecli/test/target-workspaces.test.ts, plugins/homecli/test/workbench-motion.test.tsx, plugins/homecli/test/workbench-tools.test.ts, plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。
  - 叶/直接前置提交 [f8fccb74d039](https://github.com/NAMEWTA/huhu/commit/f8fccb74d0394f5cd42a13551bf0aa02e8024aa3) 的普通测试登记：plugins/versioning/test/git-history-pagination.engine.test.ts；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-graph-model：passed；total=5，passed=5，failed=0，skippedOrOther=0；packages/ui/test/commit-graph.test.ts（源码 SHA256 6daffbe6b798fa123aece2f8b3a90f29840adf1f9b4d6e6467df43129bb0d42c）。
  - unit-graph-selection：passed；total=8，passed=8，failed=0，skippedOrOther=0；packages/ui/test/commit-graph-selection.test.tsx（源码 SHA256 643a3b2df0dc68b2d987812881df87df6cfe9893ebd5c6491bac06b115acbe16）。
  - unit-versioning-motion：passed；total=30，passed=30，failed=0，skippedOrOther=0；plugins/versioning/test/workbench-motion.test.tsx（源码 SHA256 d4512dc48597bd857b9c2aa78dc35a8ca3f858429b92ec06ef887214675bd3a8）。
  - unit-graph-local-worktree：passed；total=1，passed=1，failed=0，skippedOrOther=0；plugins/homecli/test/workbench-tools.test.ts（源码 SHA256 4b3b7ac54e9fd05644f37d825fcb68339fd4ec00f94dde8de2bfd43186a46048）；另 3 个原登记未选中/未执行。
  - unit-graph-target-worktree：passed；total=1，passed=1，failed=0，skippedOrOther=0；plugins/homecli/test/target-workspaces.test.ts（源码 SHA256 06893c587c76913520f2bedcb97275fb5dcbdb42aeaf460c59f2c3c9ef0e2b16）；另 22 个原登记未选中/未执行。
  - browser-workbench-graph：not run；原选择 2 项，实际0；agents/u01-commit-graph.spec.ts（源码 SHA256 1a513e8f8d60a3daf9e03a84751ae2326f517ed70a3d5531d1bd5bf9d6c16dec）。

## 历史独立回执（用途受限，不替代当前）
[历史 Linux #477](https://github.com/NAMEWTA/huhu/actions/runs/51715831891) 总结 failure；产品 fe4fa6a76859cd9b51d3dff878534b32eda891b6，不是 f542 或5ebc。[历史原件](https://github.com/NAMEWTA/huhu/blob/f542d45abaeb841534f616477c29c57863d7afee/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/source/linux-476-477/477.zip) SHA256 662feca7edb8bb4acc41f6f75e03f7089c70610ac4cecf6897e4e8be5cb121ff。仅引用已真实运行的范围：
- unit-graph-model：passed；total=4、passed=4、failed=0、skippedOrOther=0；exactInventory=True。
- unit-graph-selection：passed；total=7、passed=7、failed=0、skippedOrOther=0；exactInventory=True。
- browser-workbench-graph：incomplete；原见证 2/2；real Electron two independent ordinary entry cases；exactInventory=True。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：packages/ui/test/commit-graph-selection.test.tsx；versioning-ux11/U01原普通入口；B01新真实大图夹具。
- 原后续缺口（历史记录，不替代已知新事实）：独立 B01 正在推进；待确切新候选原生入口和全部页；可与B02同产品普通图入口。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

[图谱行数回归](../../2026-12-22-workbench-delivery-program/source/windows-unit-067bc9379.json) 首次在 100 条提交时挂满 100 行。e4039df34 复用现有虚拟化依赖和等高行，保留首尾、焦点和选中邻接行、原表头及全量拓扑。图谱选择、调整、拓扑及双父真实仓库共 18/18，其中万条视口测试使用模拟布局。放大字号、深页命中和两端宿主仍须实际运行。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

[真实桌面 1001 项](../../2026-12-22-workbench-delivery-program/source/windows-graph-viewport-cad96c923.json) 11 次分页按 Git 核对全部原始 OID 和父序，20 次位置核验，最多 24 行。18px 字号、125% 缩放、三父边、跳至最后一条、390px 搜索和键盘回焦通过。[成本取证与首败](../../2026-12-22-workbench-delivery-program/source/windows-graph-cost-cad96c923.json) 1001 项完整，10000 项第 23 个热样本后恢复全部分支时等待 100 项超过 5 秒。[原时限复验](../../2026-12-22-workbench-delivery-program/source/windows-graph-cost-retry-cad96c923.json) 10000 项完整。各冷 1、预热 1、热 30，进入和续页热 p95 两档分别 1268.5/669.915 ms、1441.1/753.711 ms，挂载峰值均 25。各轮引用、索引和目标文件前后相同。成本取证只覆盖前两页。100 页深度另验。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

[百页原件](../../2026-12-22-workbench-delivery-program/source/windows-graph-viewport-9bec8ab27.json)与[实际用例](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9bec8ab27.json)。真实 1001 条 11 页、10000 条 100 页，按 Git 校验拓扑及逐页请求，37 和 216 个位置全部命中，最多挂载 24 行，中心偏差最大 0.015625 px。首败与热测在 cad96c923 另列。

## 2026-12-27 · 08:22 存储与 Git 回执复验

部分。1c1fae42d 实机 1001 与 10000 条图逐页、窄屏、深页命中通过。待同版终验。 [Windows 实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c1fae42d.json)

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[图谱和窄屏复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9f2b16efc.json)含 390px 工作区起步、切父与双设备。[跨页](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c1fae42d.json)含 1001 与 10000 规模。仍需分离 HEAD、浅克隆、换库和重连实机。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[1001 条跨页和窄屏](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json)通过，万条默认跳过。[显式开启 HUHU_GRAPH_PERF=1](../../2026-12-22-workbench-delivery-program/source/windows-journeys-07d5913e7.json)通过万条图谱逐页、命中和回返。浅克隆分离 HEAD 缺父与 Esc 回焦通过。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

[页边 3 过](../../2026-12-22-workbench-delivery-program/source/windows-unit-6b09aa377.json)，[双宿主和回程首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-6b09aa377.json)。[原产品补反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-graph-red-6b09aa377.json)和[实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-graph-red-6b09aa377.json)证实详情仅有标题，另保留既有 Git 超时。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[入口 8 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-5cc836079.json)、[实仓图 3 项与选择](../../2026-12-22-workbench-delivery-program/source/windows-unit-93e78b192.json)、[U01 与独立仓库来回切换](../../2026-12-22-workbench-delivery-program/source/windows-journeys-93e78b192.json)核对当前目标、换库与多父分页。6590a70e6 只在选择后读正文，保留完整 OID、作者与原时区。5fbc504e6 补非默认编码与首行空白。长场景进入写操作后超时，未算整条通过。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[93e78b192 同一版本复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-retry-93e78b192.json)独立桌面通过，时长 54.8 秒，保留此前两轮失败。窄屏首行、切父、改名比较、键盘回焦与工作区交叉覆盖，用例超时与产品无改动。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

1001 条提交在 320×568、18px 下[首次无法点击刷新](../../2026-12-22-workbench-delivery-program/source/windows-journeys-69e4d81a6.json)。[实际高度和命中](../../2026-12-22-workbench-delivery-program/source/windows-short-graph-69e4d81a6.json)显示图谱容器 273px，标题 204px，工具栏 162px，列表为零。 [223a6ee27 的构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-223a6ee27.json)保留版本导航并把列表最小高度提至可滚动，搜索和刷新命中，但[第 851 行中心不在视口](../../2026-12-22-workbench-delivery-program/source/windows-journeys-223a6ee27.json)。[几何对照](../../2026-12-22-workbench-delivery-program/source/windows-graph-window-223a6ee27.json)确认路径把分支挤成 20px 宽、83px 高。92ef665c6 优先分配分支宽度，路径和长分支省略并保留完整提示。[静态检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-f441dadc9.json)通过，临时样式诊断与构建实测分列。

## 2026-12-27 · 14:39 短窗与回焦复验、存储权限首败

[桌面和 Web 构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-63626bb69.json)后，Windows 独立桌面重新运行原用例。[图谱几何](../../2026-12-22-workbench-delivery-program/source/windows-graph-window-63626bb69.json)中 1001 提交、18px、320×568、100% 和 200% 各 8 个命中检查均通过，列表高 134px。分别选择 855、859 后从详情返回，焦点、滚动、选中与真实 Git 读取次数通过，仓库摘要不变。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

[34a815b94 桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-34a815b94.json) 1001 条跨页重验通过。见[视口与缩放命中](../../2026-12-22-workbench-delivery-program/source/windows-graph-window-34a815b94.json)。本次未启用万条开关。

## 2026-12-27 · 16:49 · 深目录保存与图谱外观首测

[4051bdf42 本机构建与检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-4051bdf42.json)通过，含桌面编辑器样式、Web、根 tsconfig 工程、lint、格式和行数。1897e6f70 增加八个受邀 Web 组合。[首跑失败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-4051bdf42.json)在首个浅色场景，预期颜色 #ffffff，生产构建的自定义属性序列化为等值 #fff。按实际色值修正后重验，不能据此确认余下场景。

## 2026-12-27 · 17:11 · 提交图和存储规则的窄屏复验

4051bdf42 的首测先遇到白色表示法差异，改用既有 hex 归一后，Notion 浅色 320×568、18px 触控档仍失败。[首行顶部 536.95、行高 63，中心超出屏幕](../../2026-12-22-workbench-delivery-program/source/windows-graph-appearance-boundary-4051bdf42.json)。5d44fbb47 经 aa1cab194 合入，窄窗的范围和检索同行，实测首行顶部回到 488.95。受邀 Web 核对[八组外观及 123 处命中](../../2026-12-22-workbench-delivery-program/source/windows-graph-appearance-aa1cab194.json)，包括长中文、换父版本、选文件、键盘返回、滚动恢复和窄窗检索清除。另有[桌面 1001 条双档缩放与 Web 两项](../../2026-12-22-workbench-delivery-program/source/windows-journeys-aa1cab194.json)。普通浏览未改变 HEAD、暂存区与草稿。

[首轮门禁](../../2026-12-22-workbench-delivery-program/source/windows-unit-aa1cab194.json)中，样式归属规则仍指定 SyncPage.tsx，实际消费方为 SyncComparisonView.tsx。图选择 12 条断言虽通过，销毁后仍有虚拟滚动防抖回调访问 window，进程失败。2190af309 经 395840913 合入，更新消费方断言，等偏移量稳定再卸载。[归属 4/4、选择两轮各 12/12 与类型、格式、行数](../../2026-12-22-workbench-delivery-program/source/windows-unit-395840913.json)通过。

Windows 独立桌面启动宿主，合成资料库。八组取样覆盖四主题明暗、320 至 1920 六档宽度、568 和 800 高度、字号 12/14/18、三密度和降动效。仅证明这些组合及所跑操作，同版的 U、P 与跨场景验收仍开放。
