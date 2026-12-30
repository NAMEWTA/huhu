# 版本历史与知识库审核入口

本轮仍在开发与复验（**尚未整体验收签收**）。2026-12-30 01:40 顾问核对基线：`integrate/workbench-completion-20261226` `178e2d92a`，B 原票勾选 **32/47**（15 票均完成功能实现与首轮定向验证，B01–B12、B14–B15 均为 2/3，B13 为 4/5，均等待同一最终产品候选的完整矩阵与 Linux 实机原型对照）。B2 原型 `60eba7ee` 校验一致。当前收口关注点：① 4 份候补 E2E 边界用例（`b818-versioning-write-receipt` 覆盖 B03/B04、`b808-task-reference-create` 覆盖 B11、`b817-tree-selection-scope` 覆盖 B09、`b817-automation-tasks-chain` 覆盖 B13）仍在 `temp/skills-hub/dev/2026-12-26-delivery-0948/` 待入分支实跑；② `plugins/notes/test/reference-create.engine.test.ts:36`（B11 引擎新建测试）在 `q815a-notes` 触发 D 盘机械盘 5s 默认上限待补 Windows `durableWait`；③ B07 `display-preferences.ts:53` 已确认不读不迁移旧 `hiddenPaths` 数组（仅对旧文件返空规则以便重配）。按逐票结果核对通过、失败和未验范围，每行同名报告保留首败、修订和实际覆盖的提交。

[规格](spec.md) · [实施计划](plan.md) · [决策](decisions.md) · [原型确认](prototype-review.md) · [整批证据](../2026-12-22-workbench-delivery-program/evidence.md) · [最新进度与顾问建议](../2026-12-22-workbench-delivery-program/handoff.md) · [独立审查](../2026-12-22-workbench-delivery-program/review.md)

| 编号 | 原票 | 结果与证据 |
| --- | --- | --- |
| B01 | [进入项目提交图并浏览拓扑](tasks/01-graph-navigation.md) | [查看报告](evidences/01-graph-navigation.md) |
| B02 | [从提交选文件和比较父版本](tasks/02-commit-diff.md) | [查看报告](evidences/02-commit-diff.md) |
| B03 | [在图和右栏暂存并提交](tasks/03-working-tree.md) | [查看报告](evidences/03-working-tree.md) |
| B04 | [分清纯推送和受控同步](tasks/04-push-and-sync.md) | [查看报告](evidences/04-push-and-sync.md) |
| B05 | [在原编辑器比较当前文件](tasks/05-note-timeline.md) | [查看报告](evidences/05-note-timeline.md) |
| B06 | [在文件树访问根 .agents](tasks/06-agents-tree.md) | [查看报告](evidences/06-agents-tree.md) |
| B07 | [在插件设置维护逐行忽略规则](tasks/07-display-ignore.md) | [查看报告](evidences/07-display-ignore.md) |
| B08 | [标签按需上浮并精简工具栏](tasks/08-tree-tools.md) | [查看报告](evidences/08-tree-tools.md) |
| B09 | [复制整个选区并定位原件](tasks/09-batch-paths.md) | [查看报告](evidences/09-batch-paths.md) |
| B10 | [直接弹图并居中无预览操作](tasks/10-attachment-viewer.md) | [查看报告](evidences/10-attachment-viewer.md) |
| B11 | [修复任务正文的假缺页](tasks/11-task-links.md) | [查看报告](evidences/11-task-links.md) |
| B12 | [让贴边提醒浮层完整可用](tasks/12-reminder-layout.md) | [查看报告](evidences/12-reminder-layout.md) |
| B13 | [一次拖动覆盖全天](tasks/13-time-arc.md) | [查看报告](evidences/13-time-arc.md) |
| B14 | [修正数据与存储四个分区](tasks/14-storage-layout.md) | [查看报告](evidences/14-storage-layout.md) |
| B15 | [卡片设置分组和草稿回读](tasks/15-card-settings.md) | [查看报告](evidences/15-card-settings.md) |

## 终验范围

开发阶段的定向测试按各自提交记录。整批验收须在同一产品提交上核对[五组跨模块场景](../2026-12-22-workbench-delivery-program/spec.md)、全量套件、性能与制品。版本与正式发行在产品验收、主线交付及知识整理完成后单列。
