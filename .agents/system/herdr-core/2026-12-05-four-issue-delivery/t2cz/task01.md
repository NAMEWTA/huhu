# 27 / 01 实施派发

本机 t2cz，Lead t2cw。配合本目录 [topic](../topic.md) 和 [manifest](../manifest.tsv)。使用 /home/wta/projects/huhu 现有主检出，起点 1a02b18e。原票 [01-subtree-scope](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/tasks/01-subtree-scope.md)。读取该票、对应 spec.md / plan.md / decisions.md / reuse.md 与原 Issue 快照、根 AGENTS.md、dev-build。核实已有代码后按本票唯一写入范围直接实施并维护对应单测。

落实完整 #27 01 的纯数据契约与实际纯投影，覆盖 A/根/未知分类、去重、完成及拓扑顺序、图仅补直接外部邻居、列表/图/计数一致。只改 folders.ts 公共范围、task-lists.ts、graph-scene.ts 及本票测试；若范围需扩展先回报。UI 树、批选、卡片、详情留待原型确认。前端生产代码前按根 AGENTS 执行 zh-modern-web-guidance search/retrieve，可沿用 Lead 本次搜索 render accessible lists 并基于对应指南完成核对，或按本票实际需求重新检索。

同一主检出有其他实现者，只写自己的范围，不操作 Git 索引、不做提交/推送，不创建额外工作树、不派发 agent。所有验证最多同时一项。定向单测统一用 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <相对测试文件>`，它加全项目 flock、检查当前内存/cgroup/各卷，再跑一个 Vitest 文件并保存日志。若主机已有其他本项以外验证、门槛不足或 OOM，先报 Lead。E2E 只编写，不运行。其余主机、构建、Lint、类型、截图、E2E 由 Lead 统一安排。

交回完整改动路径、关键用例、命令、结果/日志相对路径、未运行项及下游消费位置。报告写 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report01.md，发布完整临时稿为同号回执后向 t2cw 回告。只由 Lead 更新业务票验收证据。完成后等待下一项派发。
