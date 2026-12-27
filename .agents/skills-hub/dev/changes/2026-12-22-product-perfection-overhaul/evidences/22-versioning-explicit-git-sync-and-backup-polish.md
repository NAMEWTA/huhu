# A22 · 22 版本与备份：K02 显式 Git 同步预览勾选、受控历史还原与文件拆解 · 验证进展（未签收）

原票：[同名任务](../tasks/22-versioning-explicit-git-sync-and-backup-polish.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation partial（非当前已通过）。原要求：明确预览同步与只推真实提交、受控历史普通恢复、导入导出和真实进度、同步拆解。
- 当前具体收口：历史源已含普通 Git 历史准备和 B03/B04 读取/事务切片；B03/B04 scoped green 不等于本票 Versioning/备份全部。旧特殊历史复现不迁入普通验收；保留实际分支父序和旧回执，不把单次 success 签整票。

## 实际来源与分支边界
- 实际本机 remote-tracking fix/a22-file-history-prepared-review-20261225 → [15c584dceece763109c13e298bba23f863638b4a](https://github.com/NAMEWTA/huhu/commit/15c584dceece763109c13e298bba23f863638b4a)；tree df33f1d78cabec2df7a4af456b48d54504cc157d；Git原始父链顺序 b76f503ac052b043b27355edf76d430f8a7e39f5；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [15c584dceece](https://github.com/NAMEWTA/huhu/commit/15c584dceece763109c13e298bba23f863638b4a) 的普通测试登记：plugins/versioning/test/sync.test.ts；登记不代表执行。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 历史独立回执（用途受限，不替代当前）
历史 #467–470 官方状态，仅来源保全，不作为本轮普通覆盖：
- [467](https://github.com/NAMEWTA/huhu/actions/runs/51711007840) 产品 15c584dceece763109c13e298bba23f863638b4a，官方结论 failure，原件摘要 e349c9e7b6ee45bb6b80117b3c2675c45f0f66865d4354b483b4c910130bc66f。
- [468](https://github.com/NAMEWTA/huhu/actions/runs/51711174841) 产品 2a2c6b0857b6f9e8e58fbed681f8a7059e0ec797，官方结论 success，原件摘要 edbb5cd74b8815d15e4813a09f6c3d0385395f30ac317b59e706f9e5202ab62b。
- [469](https://github.com/NAMEWTA/huhu/actions/runs/51711200607) 产品 98e0a3158e65f99ecf52fd610fb9df3bf1dc6647，官方结论 failure，原件摘要 7d857931debf7889261740514e56c200882e35039c89705f488c7c451a8e99a6。
- [470](https://github.com/NAMEWTA/huhu/actions/runs/51711981860) 产品 25028f992134c1ee4b70204bdbebb215fde29556，官方结论 failure，原件摘要 b9d8707067ff339f3fb0109d366b274947cbbf648da93463ef1dd0749339361c。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：Versioning原普通 Git/sync/history入口；普通导入导出；已有普通B02/B05 QA。
- 原后续缺口（历史记录，不替代已知新事实）：先补可见普通事务、B03/B04依赖和数据包UI；不迁移特殊复现进一般验收。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 实机与故障复核

Windows e67894e5a 运行 tests/e2e/workflows/versioning-graph-integration.spec.ts 和 agents/homecli-machines.spec.ts 的同路径双机用例。[首次与单跑](../../2026-12-22-workbench-delivery-program/source/windows-journeys-e67894e5a.json) 双机独立通过。组合首轮在提交后 5 秒未看到详情，关闭时到 90 秒总限。同提交同用例原时限复跑约 42.75 秒通过。双亲比较和改名、两台同路径合成 Core 的 Git 只读访问与回到原选择、暂存后同路径再编辑、只提交原 index、纯推送、禁止历史拒绝、默认关闭项、范围取消和冲突取消都核对。实际 Git 只接临时裸库。另有 [bed9c957b 双库收发](../../2026-12-22-workbench-delivery-program/source/windows-journeys-bed9c957b.json)，尚待最终同提交串联。

## 2026-12-26 · 凭据存储、计划与 Windows 独立桌面复核

按[最新存放决定](../../2026-12-22-workbench-delivery-program/source/vault-credentials-20261226.md)核验整库复制、备份、分享和 Git。桌面真实写入器 ZIP 重建 ID 后仍取得相同凭据，原副本清除不影响新副本，见[首轮回读](../../2026-12-22-workbench-delivery-program/source/windows-unit-c4bf15152.json)。同版 Git、SSH 和分享还待通过。

## 2026-12-26 · Windows 实机与边界复验

部分。完整备份换设备、换库 ID、SSH、分享排除、同步缺键拒绝、并发冲突成组择取与手工提交隔离已通过，待同版联验。 见[凭据边界](../../2026-12-22-workbench-delivery-program/source/vault-credentials-20261226.md)。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

部分。830360898 显式范围 2/2、版本包 2/2。完整备份、分享排除、缺键拒绝、冲突整组择取、手工提交隔离有回执。待普通同步确认改动后组合复验。 [本机分轮实录](../../2026-12-22-workbench-delivery-program/source/delivery-20261226.md)。

## 2026-12-27 · 同步确认与跨进程存储回读

[手动同步](../../2026-12-22-workbench-delivery-program/source/windows-journeys-44d1d67be.json)在图谱和更改区打开同一预览，三项勾选取消后重开均关闭，普通同步确认和合并冲突本地提交号可回读。换仓后须重新确认目标。[认证与预览](../../2026-12-22-workbench-delivery-program/source/windows-unit-44d1d67be.json) 11 过，行数另案。

## 2026-12-27 · 09:04 桌面六态、技能安装与同步反例

部分。1c1fae42d 实机同步与纯推送组 4/4。d3ba3add8 加测暴露同步预览、地址和冲突续推缺口，dbc229898 已整合修复，待复验。 [首败和对照](../../2026-12-22-workbench-delivery-program/source/windows-unit-d3ba3add8-regressions.json)

## 2026-12-27 · 09:26 四槽、同步确认和减少动效

部分。dbc229898 同步引擎、界面和冲突 60/60。实际工作区推送清单和图谱在 9f2b16efc 定向通过。待合并验收。 [三组单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-dbc229898.json) [首轮](../../2026-12-22-workbench-delivery-program/source/windows-journeys-916f01b28.json) [复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9f2b16efc.json)

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

[导入导出](../../2026-12-22-workbench-delivery-program/source/windows-unit-6bf1401a4.json)首轮三项失败。a28746692 对四个完整派遣目录名不分大小写执行双向排除，包括计算条目。保留工作空间与 SSH 密码。整文件 59/59。Git 同步计划主库和伴随文件由[推拉](../../2026-12-22-workbench-delivery-program/source/windows-a12-a16-c516846b8.json)单独验证。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[Web 持久意图](../../2026-12-22-workbench-delivery-program/source/windows-unit-ebcdeb2e6.json)最初被服务器拒绝。保存和服务器还原现支持原键核对。上传在实际领取 PUT 后，以原句柄核对 restore，隔离不同主体，拒绝二次领取。[不完整上传](../../2026-12-22-workbench-delivery-program/source/windows-unit-37a01d7fa.json)首轮收到 400 但查不到失败回执，现核实已领取但未提交时记录失败，目标不创建。未领取、授权失效或回执不可用仍不能推断结果。[存储与双端](../../2026-12-22-workbench-delivery-program/source/windows-journeys-b68c067b7.json) 4/4。原 Git 定向 60 项通过，另 111 项未选。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

[范围检查和预览](../../2026-12-22-workbench-delivery-program/source/windows-unit-views-806b95900.json) 15/15，历史分页 UI 5/5。[分页、历史、传输进度及投影](../../2026-12-22-workbench-delivery-program/source/windows-unit-07d5913e7.json)共 30/30。[只推送和按范围同步](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json)逐项核对账本与 MCP 初始未选、选后预览、取消重开，冲突后检查引用、草稿和索引。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[历史探针](../../2026-12-22-workbench-delivery-program/source/windows-unit-5cc836079.json) 3/3，包含重启后遗忘墓碑。[数据包与 SSH](../../2026-12-22-workbench-delivery-program/source/windows-unit-9235d33f4.json) 60+2 通过。0e4940e6a 仅排除本机 SSH 信任文件。完整备份换机与 Git 新副本都可使用库内密码，需再次确认指纹。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

sync.ts 888 行，VersioningModule.tsx 264 行，buildDiffRows 单一实现位于 packages/ui/src/components/review-diff-model.ts。复核 [Shadow Git 历史 18 项与分页 6 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-07d5913e7.json)、[历史页 5 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-views-806b95900.json)及[引用锁与重启 2 项、范围恢复 1 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-ea1aabcba.json)。保留运行日志和二进制的跨场景核对。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

[真实 HTTP 与二进制冲突](../../2026-12-22-workbench-delivery-program/source/windows-unit-52290eca1.json)验证遗忘后同 entryId、跨普通笔记回填与逐块二进制合并均被拒绝，整文件选择保真。结合[运行日志](../../2026-12-22-workbench-delivery-program/source/windows-unit-9235d33f4.json)、[计划库排除](../../2026-12-22-workbench-delivery-program/source/windows-unit-1ea5c16e5.json)、[取消与目标同名拒绝](../../2026-12-22-workbench-delivery-program/source/windows-journeys-93e78b192.json)。首次运行的空参数解构未通过 lint，1d3f643b9 改用 test.info()，[复查](../../2026-12-22-workbench-delivery-program/source/windows-unit-1558a7300.json)通过。[两次独立桌面导入](../../2026-12-22-workbench-delivery-program/source/windows-unpack-1558a7300.json)每次按 ZIP 清单核对 33582597 字节，核对处理中四个采样时刻、12 点填充数、引擎回执，完成后进度消失且末文件逐字节一致。
