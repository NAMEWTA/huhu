# B 实施计划 · Git 图和文件工作流

**当前接续点（2026-12-30 01:40 顾问对齐）**：全部 15 张票据已在整合分支 `integrate/workbench-completion-20261226`（`178e2d92a`）完成功能实现与首轮 Windows 定向验证，当前原票勾选 **32/47**（B01–B12、B14–B15 均为 2/3，B13 为 4/5，均仅余最后 1 项同候选完整矩阵与收口勾选）。B2 固定原型 SHA-256 `60eba7ee...` 经 2026-12-30 复核字节一致。另有 4 份候补实机边界 E2E（覆盖 B03/B04/B09/B11/B13）暂存于 `temp/skills-hub/dev/2026-12-26-delivery-0948/{b808,b817,b818}-*.spec.ts` 待落入分支并实跑，详见 [总编排交接](../2026-12-22-workbench-delivery-program/handoff.md) 与 [独立审查](../2026-12-22-workbench-delivery-program/review.md)。每张票的同名 `evidences/` 报告继续维护逐次实测与首败。

## 单一契约与索引

每票 Bnn 对应[行为规格](spec.md)的 Snn，所有票同时适用 S00。[逐图记录](source/feedback.md)覆盖 13 张目录图、2 张聊天图与文字要求。[决策](decisions.md)记录选择，[设计](design.md)和[源码台账](reuse.md)给出当前代码入口与调用者。[体验 B2](prototype/index.html) SHA-256 `60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30`。演示没有授权实际写入。

| 实施票 | 来自 A 的直接输入 | 内部直接依赖 | 原型定位 |
| --- | --- | --- | --- |
| [B01 进入项目提交图并浏览拓扑](tasks/01-graph-navigation.md) | A03、A20、A22 | 无 | [gitRows、gitView](prototype/history.js) |
| [B02 从提交选文件和比较父版本](tasks/02-commit-diff.md) | A22 | B01 | [commitPane、diffView](prototype/history.js) |
| [B03 在图和右栏暂存并提交](tasks/03-working-tree.md) | A22 | B01、B02 | [changesPane、工作区行](prototype/history.js) |
| [B04 分清纯推送和受控同步](tasks/04-push-and-sync.md) | A09、A22 | B03 | [remoteView、publishLocal](prototype/commands.js) |
| [B05 在原编辑器比较当前文件](tasks/05-note-timeline.md) | A06、A19、A22 | B02 | [filesView、compare](prototype/files.js) |
| [B06 在文件树访问根 .agents](tasks/06-agents-tree.md) | A10、A12、A19 | 无 | [treeHtml、notePane](prototype/files.js) |
| [B07 在插件设置维护逐行忽略规则](tasks/07-display-ignore.md) | A11、A19 | B06 | [settingsView、preview](prototype/workspace.js) |
| [B08 标签按需上浮并精简工具栏](tasks/08-tree-tools.md) | A18、A19 | 无 | [filesView、tags](prototype/files.js) |
| [B09 复制整个选区并定位原件](tasks/09-batch-paths.md) | A19 | 无 | [treeMenu、clip](prototype/files.js) |
| [B10 直接弹图并居中无预览操作](tasks/10-attachment-viewer.md) | A06、A19 | 无 | [showPhoto、notePane](prototype/files.js) |
| [B11 修复任务正文的假缺页](tasks/11-task-links.md) | A07、A12、A19 | 无 | [taskView、taskLink](prototype/workspace.js) |
| [B12 让贴边提醒浮层完整可用](tasks/12-reminder-layout.md) | A07、A18、A19 | 无 | [reminders、editTime](prototype/workspace.js) |
| [B13 一次拖动覆盖全天](tasks/13-time-arc.md) | A15、A18 | 无 | [全天日弧](prototype/index.html#time) · [交互](prototype/time-arc.js) · [样式](prototype/time-arc.css) |
| [B14 修正数据与存储四个分区](tasks/14-storage-layout.md) | A10、A16、A22 | 无 | [settingsView、storage](prototype/workspace.js) |
| [B15 卡片设置分组和草稿回读](tasks/15-card-settings.md) | A17 | 无 | [card、homeView](prototype/workspace.js) |

## 交接条件

- **A03、A20、A22**。已迁出读取器和类型，Vault 与 HomeCLI 设备的现有图可读，A22 提供受控预览、排除、冲突、历史、备份和统一差异核心。B01 以共享消费者验证完成的 A20 结果为输入，B02 消费 B01 的稳定图选择及请求范围，B03 消费工作区行和比较基线，B04 消费 B03 的一致状态、锁及回查路径和 A09 的脱敏导出。
- **A06、A07、A10–12、A19**。文档事务可读、真实保存/离开路径稳定，插件登记、保护目录与受限检索有测试，Notes 导航和任务入口已拆分。B05 另取 B02 的文件差异契约。B07 依赖 B06 的目录类型与授权投影来校验显隐和计数。笔记、任务和图片不能重新引入 A19 移除的全库刷新。
- **A15–18**。共享视觉、密度、滚动、卡片事务、弹层和降动效已有实际交付。B12 先用原日期字段也可验证面板；B13 不依赖 B12 的弹层。组合时必须验证二者同时存在。B14 同时保留 A10/A22 数据包行为。
- [A 规格](../2026-12-22-product-perfection-overhaul/spec.md)和原决定持续有效，包括 A13 断连与保活、A14 入口拆包和双宿主隔离。表中只列直接需要的具体产物，A 内传递依赖按原票追溯。

## 调度与合入

A 与 B 的全部主干功能已于整合分支合流（原依赖排程顺序如下，保留供返修错开写入参考；不再处于“A 尚未实施”阶段）。当前 B 的核心收口工作为：① 将 `temp/` 中 4 份候补 E2E 用例（`b818-versioning-write-receipt`、`b808-task-reference-create`、`b817-tree-selection-scope`、`b817-automation-tasks-chain`）合入仓库并实跑；② 结合 A19（含 `reference-create.engine.test.ts` 的 B11 Windows 等待修正）与 A23/A24 在同一最终产品候选上完成 `verification.md` 全组矩阵及 Linux 真实桌面对照 B2 原型的逐页视觉终审。以下原分组顺序仍适用于后续返修的写入隔离：

1. B01 → B02 → B03 → B04。先稳定图和两种差异，再连写能力和推送。共享层的每次接口变化在同一批修改 Vault、HomeCLI、描述符和测试。
2. B05 → B06 → B07 → B08 → B09 → B10。先让文稿可比较，再处理资源访问和显示；依次接手 NotesModule、ResourceTree、OK host、菜单、图片分派和同一知识库 E2E。B07 保持唯一匹配器，B09 不把菜单选择逻辑塞入权限层。
3. B11 → B13 → B12 → B14 → B15。先处理任务链接与共享时间值，再测贴边嵌套，随后交接设置和首页。共享样式、注册表、锁文件、同名测试和公开手册任一时刻只给一个写入者。被阻塞时继续其他满足输入的工作。

每票应可独立运行。不得提交临时双入口或破损的中间 API。先核对 A 的整合版本、授权和上一份真实报告，按根指令列入口、输入、输出、权限和副作用。实施者只跑受影响的逐文件单测并交 Playwright 用例。更新 [README](../../../../../README.md)、[工作台图解](../../../../../docs/workbench.md)、适用的[随包技能](../../../../../skills/README.md)、当前知识和索引。只修改本票影响的章节，公开截图用脱敏测试库。

## 验收

按[验证设计](verification.md)记录真实结果，首个错误修复后复跑同条件和相邻风险场景。B01–B05 合验只读浏览、事务比较、部分暂存、推送与同步，B06–B11 合验受限访问与跨模块链接，B12–B15 合验小屏与原有提交语义。每张票有实际结果后写同名 `evidences/` 报告。整批 Lead 在 B 合入后按 A23 和 A24 验收，报告必须指向同一候选。B 的 `evidence.md` 只在 B 的全部契约达到终点后汇总，不代写原 Change 的证据。
