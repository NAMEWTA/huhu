# B05 · B05 在原编辑器比较当前文件 · 验证进展（未签收）

原票：[同名任务](../tasks/05-note-timeline.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation partial（非当前已通过）。原要求：当前文稿/保存历史，改名+来回焦点保稿，现有统一历史。
- 当前具体收口：#483 当前文档历史元数据7例 exact通过，不等于真实文稿与版本读取；旧#477聚合7/7但 exactInventory=false，不能说旧报告严格通过。原桌面/当前文稿真入口未跑。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b05-saved-timeline-20261225 → [959b42d68862e02ec2b3e28aa34b5282a1331125](https://github.com/NAMEWTA/huhu/commit/959b42d68862e02ec2b3e28aa34b5282a1331125)；tree 67eb984cf3a6b5ef0c16696020d2684c286c08fe；Git原始父链顺序 652bd66f0aa308eeffba1c3a418347a640825206；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [652bd66f0aa3](https://github.com/NAMEWTA/huhu/commit/652bd66f0aa308eeffba1c3a418347a640825206) 的普通测试登记：plugins/notes/test/note-saved-timeline.test.tsx, plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-saved-timeline：passed；total=7，passed=7，failed=0，skippedOrOther=0；plugins/notes/test/note-saved-timeline.test.tsx（源码 SHA256 eab2c12b03b237b15514538a9267a1636764a40db87628e410e4dca6ef3fb085）。
  - unit-versioning-motion：passed；total=30，passed=30，failed=0，skippedOrOther=0；plugins/versioning/test/workbench-motion.test.tsx（源码 SHA256 d4512dc48597bd857b9c2aa78dc35a8ca3f858429b92ec06ef887214675bd3a8）。
  - browser-versioning-desktop：not run；原选择 1 项，实际0；workflows/versioning-ux11.spec.ts（源码 SHA256 39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17）。
  - browser-versioning-saved：not run；原选择 1 项，实际0；workflows/versioning-ux11.spec.ts（源码 SHA256 39d9df857b538f67a3244729c7e739a5537c4d6a81788d6adff45b189e840d17）。

## 历史独立回执（用途受限，不替代当前）
[历史 Linux #477](https://github.com/NAMEWTA/huhu/actions/runs/51715831891) 总结 failure；产品 fe4fa6a76859cd9b51d3dff878534b32eda891b6，不是 f542 或5ebc。[历史原件](https://github.com/NAMEWTA/huhu/blob/f542d45abaeb841534f616477c29c57863d7afee/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-476-477/477.zip) SHA256 662feca7edb8bb4acc41f6f75e03f7089c70610ac4cecf6897e4e8be5cb121ff。仅引用已真实运行的范围：
- unit-saved-timeline：incomplete；total=7、passed=7、failed=0、skippedOrOther=0；exactInventory=False。
- browser-versioning-saved：passed；原见证 1/1；real Electron ordinary saved versions；exactInventory=True。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：plugins/notes/test/note-saved-timeline.test.tsx；plugins/versioning/test/workbench-motion.test.tsx；普通versioning-ux11:204。
- 原后续缺口（历史记录，不替代已知新事实）：A19/B05/A22衔接后补真实当前文稿+版本返回；不把旧两版快照冒为新原位。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。
