# B02 · B02 从提交选文件和比较父版本 · 验证进展（未签收）

原票：[同名任务](../tasks/02-commit-diff.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation partial（非当前已通过）。原要求：双父切列表和差异,根/重命名/快速切换,原Git与字节不变。
- 当前具体收口：冻结双直接父比较、选择路径子范围通过；实际 Git/Sync graph 与两宿统一差异旅程未跑，须真实切父、迟到响应及只读回读。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b02-compare-direct-parents-20261225 → [51b087dc3a127f38fd7d024095584b3cecb791b0](https://github.com/NAMEWTA/huhu/commit/51b087dc3a127f38fd7d024095584b3cecb791b0)；tree 5180781b41dfae6b86297fd80fa5414c75fc6ea6；Git原始父链顺序 890a998d187312f8fda8cbd21b8ec6115481e1b9；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [51b087dc3a12](https://github.com/NAMEWTA/huhu/commit/51b087dc3a127f38fd7d024095584b3cecb791b0) 的普通测试登记：packages/ui/test/commit-graph-selection.test.tsx, packages/ui/test/commit-graph.test.ts, packages/workbench-app/test/keepalive-business.test.tsx, plugins/homecli/test/target-workspaces.test.ts, plugins/homecli/test/workbench-motion.test.tsx, plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。
  - 叶/直接前置提交 [890a998d1873](https://github.com/NAMEWTA/huhu/commit/890a998d187312f8fda8cbd21b8ec6115481e1b9) 的普通测试登记：packages/ui/test/commit-history-parent-comparison.test.ts；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-git-parent：passed；total=1，passed=1，failed=0，skippedOrOther=0；packages/ui/test/commit-history-parent-comparison.test.ts（源码 SHA256 5a92b82f400b73799b3831cafd5320e94bd6f60af1915b64cc10e91cbe1bc9f3）。
  - unit-graph-model：passed；total=5，passed=5，failed=0，skippedOrOther=0；packages/ui/test/commit-graph.test.ts（源码 SHA256 6daffbe6b798fa123aece2f8b3a90f29840adf1f9b4d6e6467df43129bb0d42c）。
  - unit-graph-selection：passed；total=8，passed=8，failed=0，skippedOrOther=0；packages/ui/test/commit-graph-selection.test.tsx（源码 SHA256 643a3b2df0dc68b2d987812881df87df6cfe9893ebd5c6491bac06b115acbe16）。
  - unit-versioning-motion：passed；total=30，passed=30，failed=0，skippedOrOther=0；plugins/versioning/test/workbench-motion.test.tsx（源码 SHA256 d4512dc48597bd857b9c2aa78dc35a8ca3f858429b92ec06ef887214675bd3a8）。
  - browser-versioning-desktop：not run；原选择 1 项，实际0；workflows/versioning-ux11.spec.ts（源码 SHA256 39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17）。
  - browser-versioning-web：not run；原选择 1 项，实际0；workflows/versioning-ux11.spec.ts（源码 SHA256 39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17）。
  - browser-versioning-graph：not run；原选择 1 项，实际0；workflows/versioning-ux11.spec.ts（源码 SHA256 39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17）。
  - browser-workbench-graph：not run；原选择 2 项，实际0；agents/u01-commit-graph.spec.ts（源码 SHA256 1a513e8f8d60a3daf9e03a84751ae2326f517ed70a3d5531d1bd5bf9d6c16dec）。

## 历史独立回执（用途受限，不替代当前）
[历史 Linux #477](https://github.com/NAMEWTA/huhu/actions/runs/51715831891) 总结 failure；产品 fe4fa6a76859cd9b51d3dff878534b32eda891b6，不是 f542 或5ebc。[历史原件](https://github.com/NAMEWTA/huhu/blob/f542d45abaeb841534f616477c29c57863d7afee/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/source/linux-476-477/477.zip) SHA256 662feca7edb8bb4acc41f6f75e03f7089c70610ac4cecf6897e4e8be5cb121ff。仅引用已真实运行的范围：
- unit-git-parent：passed；total=1、passed=1、failed=0、skippedOrOther=0；exactInventory=True。
- browser-versioning-graph：passed；原见证 1/1；real Electron Git/Sync ordinary graph；exactInventory=True。
- browser-versioning-desktop：passed；原见证 1/1；real Electron native；exactInventory=True。
- browser-versioning-web：passed；原见证 1/1；independent Chromium Web；exactInventory=True。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：commit-history-parent-comparison、commit-graph、commit-graph-selection；普通versioning-ux11真Desktop/Web与U01。
- 原后续缺口（历史记录，不替代已知新事实）：与B01合流后按最终SHA真实入口，旧 fe4 QA不冒充f017。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

[Windows 实际桌面两种规模](../../2026-12-22-workbench-delivery-program/source/windows-graph-cost-cad96c923.json) 核对从文件按钮按下至首行差异可命中，文件名含中文和空格。首轮 10000 项在范围复位失败，[不变时限重跑](../../2026-12-22-workbench-delivery-program/source/windows-graph-cost-retry-cad96c923.json) 通过。两档各 30 热样本，文件操作 p95 分别 414.4 和 429.6 ms，每次仅一条文件读取。未宣称相对提速。

## 2026-12-27 · 08:22 存储与 Git 回执复验

部分。此前两档热测各 30/30。1c1fae42d 双父、改名、手机 Web 及只读联验通过。待同版。 [Windows 实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c1fae42d.json)

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[第二父与比较](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9f2b16efc.json)和[只读图谱](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c1fae42d.json)仅计对应实测。受限旧名、缺父、超限与切文件的迟到响应待补。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[双父与改名](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json)通过。[浅克隆缺父、二进制、超限与受限旧名](../../2026-12-22-workbench-delivery-program/source/windows-journeys-07d5913e7.json)无假删除和受限内容。对已解码的成功响应延迟至少 500 ms，切换到带空格中文文件并观察无回闪，核对原始索引、引用、文件摘要及未跟踪草稿。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

[首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-6b09aa377.json)在详情内找合并点超时。b4fae2091 先按 Esc 核对原父节点焦点，再进入另一父边。[双库复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-5cc836079.json)通过。文件行回焦还未验。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[旧版读取中途撤权或切项目、键盘全选与编码反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-acdd76c07.json)在 5fbc504e6 后由[图 9、选择 12、树 8](../../2026-12-22-workbench-delivery-program/source/windows-unit-93e78b192.json)复验。对照 [U14](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json) 的第二父文件集、增删行数、改名及只读摘要。93e78b192 [U14 复跑](../../2026-12-22-workbench-delivery-program/source/windows-journeys-93e78b192.json)首轮超时，重跑通过。另有浅克隆用例在 151 行匹配 4 个状态，未执行后面的旧名和迟到结果断言，保留未验。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[浅克隆与分离 HEAD](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f5984a5e6.json)在 93e78b192 构建上通过。98485d5d6 将缺父提示限定到对应的状态区域，仍核对快速换文件时的晚到 blob、暂存和工作区。另见[切父与改名](../../2026-12-22-workbench-delivery-program/source/windows-journeys-retry-93e78b192.json)。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

[B02 反例](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0db7c17f5.json)中同一路径同时出现在保留的隐藏目录树和活动列表，标题选择器不唯一。[过滤到可访问的列表项](../../2026-12-22-workbench-delivery-program/source/windows-unit-e189c9fad.json)后[真实窗口](../../2026-12-22-workbench-delivery-program/source/windows-journeys-00ae2c7c5.json)通过。双向受限改名四端点、统计排除、中文空格路径同名文件、空内容、仅换行以及末尾换行逐字核对，HEAD、引用、索引原件和工作文件保持不变。 [首轮静态检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-0db7c17f5.json)。

## 2026-12-27 · 16:49 · 深目录保存与图谱外观首测

[4051bdf42 本机构建与检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-4051bdf42.json)通过，含桌面编辑器样式、Web、根 tsconfig 工程、lint、格式和行数。1897e6f70 增加八个受邀 Web 组合。[首跑失败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-4051bdf42.json)在首个浅色场景，预期颜色 #ffffff，生产构建的自定义属性序列化为等值 #fff。按实际色值修正后重验，不能据此确认余下场景。

## 2026-12-27 · 17:11 · 提交图和存储规则的窄屏复验

[实取](../../2026-12-22-workbench-delivery-program/source/windows-graph-appearance-aa1cab194.json)与[旅程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-aa1cab194.json)记录换父、选文件、返回与非写入检查。Windows 独立桌面启动宿主，合成资料库。八组取样覆盖四主题明暗、320 至 1920 六档宽度、568 和 800 高度、字号 12/14/18、三密度和降动效。仅证明这些组合及所跑操作，同版的 U、P 与跨场景验收仍开放。
