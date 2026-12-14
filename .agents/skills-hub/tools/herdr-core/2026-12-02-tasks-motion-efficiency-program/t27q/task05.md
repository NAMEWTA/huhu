# Task 05（task04 完成后接着做）: 关系图解除连线后详情未刷新
- 工作树/约束同 task04。报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report05.md`，完成输出 `DONE t27q`。
- `tests/e2e/workflows/tasks-layout.spec.ts:268`：在关系图确认解除「补充素材 → 发布上线」后，后端 prerequisiteIds 已不含 extra（267 行 poll 通过），但右侧详情 `task-dependencies` 里仍显示「补充素材」（toHaveCount(0) 得到 1）。证据 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass6/tl-graph.log`、`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass6/r/tl-graph/`。查详情依赖区的数据来源是否未随关系变更刷新（或该文本来自另一区块），修产品。
