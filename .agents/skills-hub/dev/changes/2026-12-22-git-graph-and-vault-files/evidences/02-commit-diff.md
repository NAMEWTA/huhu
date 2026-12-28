# B02 · B02 从提交选文件和比较父版本 · 验证进展（未签收）

## 2026-12-29 · 真实提交图选文件

`c9c7952d4`，Windows 完整 E2E 中的 [B01 分档核对](01-graph-navigation.md)。文件差异在 1001 与 10000 条真实提交下各 32/32，热 p95 分别 329.0 和 301.5 ms。两档确认 HEAD、引用、索引与文件快照未改变。其余父版本、撤权与写入边界仍按原矩阵逐项核对。

## 2026-12-29 · 虚拟行、主动移焦和原文件恢复

`f9ec6cd9c` 的 Windows 实机从窄屏图谱切换父提交，核对改名、返回同一文件、全选后恢复单项和工作区提交。`w487-graph` 2/2 含一个 Chromium 组件用例，`w487-shell` 同步预览 1/1。首败、修正和命令见 [A15](../../2026-12-22-product-perfection-overhaul/evidences/15-design-system-v2-themes-and-typography.md)。

独立审查补充一个反例。41 项列表的已选末行未挂载，发出返回请求后用户立即聚焦另一按钮。待末行挂载，验证原行仍选中，按钮继续持有焦点。`u487-tree` 基于 `f9ec6cd9c` 加测试差异，10/10，提交 `c9c7952d4`。与原来的双同名文件、首帧 End 和分页并列。未扩大到跨主体或平台验收。

## 2026-12-28 · 离线期间撤权与迟到的差异

`b261ed80c` 的 w466-edge 因把取证配置放入 describe 而收集失败，0 实跑。`5fd82a7be` 把受邀 Web 场景分到独立文件，复用原历史夹具，浅克隆的取证开关、浅边界与暂存区对比保持不变。w468-edge 2/2，JSON 摘要见 [B01](01-graph-navigation.md)。

真实图谱读取返回后把已解码的文件结果保留至少 500 ms，断线时由桌面撤销旧密钥。重连已清空原界面，bootstrap 返回 401。换密钥登录同一库实例，确认会话和草稿范围均已改变。释放旧响应时全页无旧文本，显式重选后收到新的文件响应并看到正文。前后核对 HEAD、分支、引用、索引摘要与样本文件。未覆盖所有逐路径权限策略。

## 2026-12-28 · 切换父提交和文件差异

Windows 独立桌面 `3bc938296`，八组受邀 Web 外观、改名、选父和差异首行均有实测。两档差异各 32/32。组合一 w460-merge 6/6，无重试或跳过，使用合成仓库与本机目标。命令、关联场景和回执摘要见 [B01](01-graph-navigation.md)。仍须在最终候选核对完整组合。

## 2026-12-28 · 改名的两端与受限访问

Windows x64 独立桌面，干净提交 `639cf5c36`。w391-refs 的受限改名双向隐藏、中文与空格、空文件和仅换行差异、浅克隆缺父及换文件不回闪通过。w391-g1、w391-g1c 均完成两父切换及对照。[组合及哈希](../../2026-12-22-workbench-delivery-program/evidence.md#两卷图谱与双资料库复验)。

## 2026-12-28 · 受限路径与切换

Windows 独立桌面 `75c7f1b82`，命令、筛选、计数和原件摘要见[组合旅程复核](../../2026-12-22-workbench-delivery-program/evidence.md#组合旅程复核)。w385-refs 核查受限改名的两侧、含空格中文路径、不同目录同名、空文件和仅换行，切换未显示上一请求内容。w385-looks 的双父长中文详情八态通过。w384-g1 走到纯推送回读后中断，未据此前段单独签收。

## 2026-12-28 · 单路径元数据读取

`d06579da7` 添加一条窄回归后失败。新增文件预览得到正确正文，但比目标多一次 cat-file -s。主检出 `3e50732e0` 加 readHistoryBlob 与对应测试差异，改用 ls-tree -zl 同时核对单条路径、模式、对象号和字节数。只读取普通文件，保留两端授权、缺失、不可用及 96 KiB 上限。无授权不会启动 Git。

Windows 独立桌面，Vitest 逐文件执行 git-history-blob 11/11、commit-history-parent-comparison 2/2、git-history-pager 2/2、git-history-pagination.engine 3/3、target-workspaces 的同名检出 1/1。共 19/19，HomeCLI 另 23 项按标题排除。实际 Git 两档 1001 / 10000 提交、三父边、浅检出、双父差异与预览上限均通过，两个目标的同名检出未串读。只证明每个存在的普通文件少一次子进程调用，桌面超时在 [B01 后续复验](01-graph-navigation.md) 中按原时限通过。

## 2026-12-28 · 差异首行与范围复位

Windows `d06579da7` 的 1001 / 10000 档差异各 16 / 32 次成功，包含冷启动与预热。点击后核对所选完整提交、第一父、文件名、两端内容及两行渲染。1001 档第 16 轮另在范围复位后读对照文件超时。详见 [B01 原始分项与失败](01-graph-navigation.md)。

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
[历史 Linux #477](https://github.com/NAMEWTA/huhu/actions/runs/51715831891) 总结 failure；产品 fe4fa6a76859cd9b51d3dff878534b32eda891b6，不是 f542 或5ebc。历史原件 SHA256 662feca7edb8bb4acc41f6f75e03f7089c70610ac4cecf6897e4e8be5cb121ff。仅引用已真实运行的范围：
- unit-git-parent：passed；total=1、passed=1、failed=0、skippedOrOther=0；exactInventory=True。
- browser-versioning-graph：passed；原见证 1/1；real Electron Git/Sync ordinary graph；exactInventory=True。
- browser-versioning-desktop：passed；原见证 1/1；real Electron native；exactInventory=True。
- browser-versioning-web：passed；原见证 1/1；independent Chromium Web；exactInventory=True。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：commit-history-parent-comparison、commit-graph、commit-graph-selection；普通versioning-ux11真Desktop/Web与U01。
- 原后续缺口（历史记录，不替代已知新事实）：与B01合流后按最终SHA真实入口，旧 fe4 QA不冒充f017。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

Windows 实际桌面两种规模 核对从文件按钮按下至首行差异可命中，文件名含中文和空格。首轮 10000 项在范围复位失败，不变时限重跑 通过。两档各 30 热样本，文件操作 p95 分别 414.4 和 429.6 ms，每次仅一条文件读取。未宣称相对提速。

## 2026-12-27 · 08:22 存储与 Git 回执复验

部分。此前两档热测各 30/30。1c1fae42d 双父、改名、手机 Web 及只读联验通过。待同版。 Windows 实机

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

第二父与比较和只读图谱仅计对应实测。受限旧名、缺父、超限与切文件的迟到响应待补。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

双父与改名通过。浅克隆缺父、二进制、超限与受限旧名无假删除和受限内容。对已解码的成功响应延迟至少 500 ms，切换到带空格中文文件并观察无回闪，核对原始索引、引用、文件摘要及未跟踪草稿。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

首败在详情内找合并点超时。b4fae2091 先按 Esc 核对原父节点焦点，再进入另一父边。双库复验通过。文件行回焦还未验。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

旧版读取中途撤权或切项目、键盘全选与编码反例在 5fbc504e6 后由图 9、选择 12、树 8复验。对照 U14 的第二父文件集、增删行数、改名及只读摘要。93e78b192 U14 复跑首轮超时，重跑通过。另有浅克隆用例在 151 行匹配 4 个状态，未执行后面的旧名和迟到结果断言，保留未验。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

浅克隆与分离 HEAD在 93e78b192 构建上通过。98485d5d6 将缺父提示限定到对应的状态区域，仍核对快速换文件时的晚到 blob、暂存和工作区。另见切父与改名。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

B02 反例中同一路径同时出现在保留的隐藏目录树和活动列表，标题选择器不唯一。过滤到可访问的列表项后真实窗口通过。双向受限改名四端点、统计排除、中文空格路径同名文件、空内容、仅换行以及末尾换行逐字核对，HEAD、引用、索引原件和工作文件保持不变。 首轮静态检查。

## 2026-12-27 · 16:49 · 深目录保存与图谱外观首测

4051bdf42 本机构建与检查通过，含桌面编辑器样式、Web、根 tsconfig 工程、lint、格式和行数。1897e6f70 增加八个受邀 Web 组合。首跑失败在首个浅色场景，预期颜色 #ffffff，生产构建的自定义属性序列化为等值 #fff。按实际色值修正后重验，不能据此确认余下场景。

## 2026-12-27 · 17:11 · 提交图和存储规则的窄屏复验

实取与旅程记录换父、选文件、返回与非写入检查。Windows 独立桌面启动宿主，合成资料库。八组取样覆盖四主题明暗、320 至 1920 六档宽度、568 和 800 高度、字号 12/14/18、三密度和降动效。仅证明这些组合及所跑操作，同版的 U、P 与跨场景验收仍开放。
