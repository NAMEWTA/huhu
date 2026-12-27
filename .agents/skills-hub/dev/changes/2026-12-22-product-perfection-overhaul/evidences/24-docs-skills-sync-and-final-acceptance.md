# A24 · 24 公开文档与随包技能同步及单一验收工作树全量三平台整合验收 · 验证进展（未签收）

原票：[同名任务](../tasks/24-docs-skills-sync-and-final-acceptance.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：not ready（非当前已通过）。原要求：同一最终产品全仓+E1-3+原型真实三宿+发布资产+知识复盘和工作树清理。
- 当前具体收口：39票没有本批同一终验产品全绿记录；f542有五质量红、三普通scope红和17个实际宿主case未跑。5ebc只是后续冻结候选，不带正式 main 两次推送或发布凭证。等待39票原验收、A23、原型真实组合、复盘与交付终点。

## 实际来源与分支边界
- 本次分支索引未发现能准确归属于原票的专有 feat/fix ref。共享来源与原入口如下，不借其它票的名称签证。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：完整原票清单、一次性普通CI与非发行候选安装包。
- 原后续缺口（历史记录，不替代已知新事实）：等39与两原型及所有噪音清理/两推、真实发行门；禁止把历史绿拼终验。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 实机与边界复验

部分。已按 Windows 实机更新启动、导航、工作台和 MCP 四图。缺同版全套与组合验收、知识沉淀、主线推送、发行和分支回收。 见[Windows 回执](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f02392ae8.json)。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

[9f7099917 的 CLI 手册](../../2026-12-22-workbench-delivery-program/source/windows-unit-9f7099917.json)补文件投影、索引计数、操作范围和版本核对。CLI 构建及离线 `--skill` 与技能正文、CLI、MCP 源文逐字匹配。便捷命令首次 5000 ms 超时，仅改临时目录后原限 1 过、17 未选。桌面包在此前生成，随包结果另验。

[3f7ecf09e 本地未发布目录包](../../2026-12-22-workbench-delivery-program/source/windows-journeys-3f7ecf09e.json)四项均过。离线脚本读取手册并逐文件对比 Vault 内随包技能，`vault.info` 先开放再实调。SSH 使用合成回环主机，未连接用户设备。

## 2026-12-27 · 15:45 · 桌面包原生文件监听、编辑器样式重放与项目历史撤权

3f7ecf09e Windows 仓库外目录包补验。[锁定时的邮件和 MCP、备份还原](../../2026-12-22-workbench-delivery-program/source/windows-journeys-credentials-3f7ecf09e.json)和[原生监听](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f33f55882.json)通过。外写笔记可检索，改名后原路径消失，新路径及文件正文与 API 一致。 [夹具检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-f33f55882.json)覆盖 d61c8d944。独立引擎夹具改为提供随包技能目录，Linux 仍须最终工作流实跑。

## 2026-12-27 · 16:23 · 工作区和推送回查、目录撤权与实包看板

Windows x64 仓库外目录包 `3f7ecf09e`，按 eaf77a8f0 的[实际宽高与整板用例](../../2026-12-22-workbench-delivery-program/source/windows-journeys-packaged-eaf77a8f0.json)通过，使用独立桌面和合成资料库。常规与凭据校验使用明确分组，缺项、重复、替换和跳过一律拒收，见[清单及工作流检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-42f069a1e.json)。尚缺正式同版实包及三平台工作流。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

[Windows 独立桌面采集](../../2026-12-22-workbench-delivery-program/source/windows-journeys-02d0e5692.json)在 dfe301542 上仅覆盖公开示例用例。已检查标签筛选后弹层收起、笔记属性日历显示当月和“已选”按钮，关闭后正文不变。实际查看 1440×900 合成资料库原图后更新 docs/screenshots/filter.png 和 date.png。73ab43b46 经 02d0e5692 合入，样例、整板保存覆盖、单页与选区复制范围、图片入口、提醒核对和键盘调时均更新。[脚本格式、行数及静态检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-02d0e5692.json)通过。
