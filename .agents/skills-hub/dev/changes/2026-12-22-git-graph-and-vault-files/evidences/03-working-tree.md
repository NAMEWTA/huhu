# B03 · B03 在图和右栏暂存并提交 · 验证进展（未签收）

原票：[同名任务](../tasks/03-working-tree.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation incomplete（非当前已通过）。原要求：普通工作树部分暂存/撤销、确认同一索引/内容、不丢草稿、不暗丢业务数据。
- 当前具体收口：冻结实读 index 绑定只读基线、普通确认重新读取 scoped通过，不代表完整提交原子事务。未出生/独立检出/split index 普通窗口只读是子范围，后续必须用原实际用户入口。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b03-workbench-read-confirmation-20261225 → [6212accac047b94b97221285759f0c495e80fdd0](https://github.com/NAMEWTA/huhu/commit/6212accac047b94b97221285759f0c495e80fdd0)；tree 4cf76848c70872af893855e6355367bee93f94d0；Git原始父链顺序 31d1854a93b207583f89d0bcba101a23ab6d14a6；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [31d1854a93b2](https://github.com/NAMEWTA/huhu/commit/31d1854a93b207583f89d0bcba101a23ab6d14a6) 的普通测试登记：plugins/versioning/test/workbench-baseline.test.ts, plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-versioning-motion：passed；total=30，passed=30，failed=0，skippedOrOther=0；plugins/versioning/test/workbench-motion.test.tsx（源码 SHA256 d4512dc48597bd857b9c2aa78dc35a8ca3f858429b92ec06ef887214675bd3a8）。
  - unit-staged-preview：passed；total=5，passed=5，failed=0，skippedOrOther=0；plugins/versioning/test/workbench-baseline.test.ts（源码 SHA256 51a021c33acb9a58ca8029b71ca43d5c4f73aec899d2b2cf413dbfc5d82841b6）。
  - browser-versioning-desktop：not run；原选择 1 项，实际0；workflows/versioning-ux11.spec.ts（源码 SHA256 39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17）。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：plugins/versioning/test/workbench-motion.test.tsx；普通版本历史原入口。
- 原后续缺口（历史记录，不替代已知新事实）：同 A22/B04事务责任，不再依赖只测mock；按普通正向用户路径做真实回读。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 实机与故障复核

Windows e67894e5a 的 [B01–03 组合](../../2026-12-22-workbench-delivery-program/source/windows-journeys-e67894e5a.json) 在 390px 切换到合并节点的另一父、查看改名和正文，再经两台同路径同名合成设备的独立 Git 仓库回 Vault。验证目标机和目录、禁止外取历史、只读操作、选区与焦点。原 index 只提交已确认版本，之后的同路径编辑和未跟踪草稿保留。初次提交后详情 5 秒未出现，关闭超时。同版单独按 90 秒原限复跑通过。未连接用户真实远端。

## 2026-12-26 · Windows 实机与边界复验

部分。390px 场景已有实机证据。2c6062ebf 另验手工暂存和提交无法带入受管凭据、差异页面不显示密钥。待同版。 见[受控提交与差异](../../2026-12-22-workbench-delivery-program/source/windows-unit-2c6062ebf.json)。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

部分。窄屏图谱返回提交、部分暂存、同路径重暂存、基线变化、丢弃取消和晚到保存实机通过。待同版。 [本机分轮实录](../../2026-12-22-workbench-delivery-program/source/delivery-20261226.md)。

## 2026-12-27 · 08:22 存储与 Git 回执复验

部分。1c1fae42d 重暂存早于读回，两次失败。9e665ccdf 按回执分隔操作，实机 2/2，刷新失败只重读 1/1。待同版。 [Windows 实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c1fae42d.json) [完整回执复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9e665ccdf.json) [重读](../../2026-12-22-workbench-delivery-program/source/windows-unit-9e665ccdf.json)

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[分组与确认](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9e665ccdf.json)覆盖部分暂存与漂移，[多行提交](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9f2b16efc.json)单列。只读冲突、成功后的单次刷新仍需实机。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[部分暂存和再暂存](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json)检查基线漂移后拒绝旧集合并保留提交说明，重新确认后只提交已核对版本。[分离 HEAD](../../2026-12-22-workbench-delivery-program/source/windows-journeys-07d5913e7.json)有暂存后继续修改的同名文件，查看历史保持两个版本不变。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[入口与独立刷新](../../2026-12-22-workbench-delivery-program/source/windows-unit-5cc836079.json)和[重新确认与冲突](../../2026-12-22-workbench-delivery-program/source/windows-unit-acdd76c07.json)覆盖拒写后保稿、提交成功只刷新一次、刷新失败只重读。93e78b192 [真实长流程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-93e78b192.json)分别等待推送和本地提交超时。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[同版实仓回读](../../2026-12-22-workbench-delivery-program/source/windows-journeys-retry-93e78b192.json)完成同路径不同字节的部分暂存、工作副本和仅提交所选版本核对，结合此前独立刷新、单项和整组、陈旧确认及多行说明用例。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

[新组合检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-00ae2c7c5.json)扩展单文件取消再暂存和成功同步独立文件。[首轮](../../2026-12-22-workbench-delivery-program/source/windows-journeys-00ae2c7c5.json)在预览后发现 index 摘要变化。用隔离仓库复现相同字节写回但 mtime 改变，[Git 原生对照](../../2026-12-22-workbench-delivery-program/source/windows-index-observer-8923493b8.json)验证单独 `--no-optional-locks diff` 会刷新缓存而 `-c diff.autoRefreshIndex=false` 不会。7cdb8f433 与生产读取策略对齐，每次读取都比对索引原件，保留所有工作区、引用和暂存断言。[静态检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-8923493b8.json)。 [交叉操作](../../2026-12-22-workbench-delivery-program/source/windows-journeys-7f80b880d.json)通过。切父核对改名，切 HomeCLI 后目标不变。取消暂存再暂存，只提交已确认版本，保留同路径新编辑。回读本地和 bare 引用、文件及暂存。

## 2026-12-27 · 16:23 · 工作区和推送回查、目录撤权与实包看板

[断线和撤权两项](../../2026-12-22-workbench-delivery-program/source/windows-journeys-42f069a1e.json)通过。真实提交成功后丢弃响应，第一次自动回查也断开。未决期间保留说明，不能再提交。显式以原意图回查同一操作，核对只新增一个提交、原父提交、暂存版本、工作文件和未跟踪稿。受邀 Web 在确认后、送到宿主前撤销访问，原请求被拒，HEAD、暂存区及工作区不变。此项不代表已在引擎内部落盘瞬间撤权。
