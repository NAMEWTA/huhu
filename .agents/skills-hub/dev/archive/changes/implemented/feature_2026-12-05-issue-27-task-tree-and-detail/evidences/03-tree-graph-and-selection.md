# 03 分类范围内的批选

提交 `c023b6172d5acb175a2d90dfd2cc36afa2624786`。批操作按当前可见、可写且显式勾选的 ID 和版本提交。图外直接邻居不进入父分类批选，收起分组会清除失效勾选。单项批更新后，其他任务文件逐字节相同。混合分类重排被拒时，文件和批操作记录均保持原状。四份定向测试共 140 项通过。[按例回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cx/report06.md)

用户于 2026-12-06 确认固定原型。提交 `97b80355` 使分类树、父分类聚合、图与批选消费同一范围，并移除聚合列表的手工排序入口。八个定向文件 202 项通过。Lead 在组合提交 `791d7298` 的隔离检出构建 Linux Electron，以新 Vault 默认插件设置实走三条分类旅程，全部通过。 [实施与定向验证](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d4/report01.md) · [Electron 构建](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/approved-tasks-tree-electron.log) · [三条实际旅程](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/approved-tasks-tree-e2e.log)
