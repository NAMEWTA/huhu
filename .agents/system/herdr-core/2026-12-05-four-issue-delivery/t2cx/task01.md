# 21 / 01 实施派发

本机 t2cx，Lead t2cw。配合本目录 [topic](../topic.md) 和 [manifest](../manifest.tsv)。使用 /home/wta/projects/huhu 现有主检出，起点 1a02b18e。原票 [01-shared-principal-and-contracts](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/01-shared-principal-and-contracts.md)。读取该票、对应 spec.md / plan.md / decisions.md / reuse.md 与原 Issue 快照、根 AGENTS.md、dev-build。核实已有代码后按本票唯一写入范围直接实施并维护对应单测。

落实完整 #21 01，优先提供 Web Key 的持久主体、用途、Host、bootstrap、15 个路由及正反样例。核对同一个模块及所有保留段、客户端可导入性。只拥有本票共享契约和对应测试。你是本轮 packages/contracts/src/index.ts 唯一写者（仅加本票导出）。其他生产接线分别由 03/04/07 和 #24 接手。

同一主检出有其他实现者，只写自己的范围，不操作 Git 索引、不做提交/推送，不创建额外工作树、不派发 agent。所有验证最多同时一项。定向单测统一用 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <相对测试文件>`，它加全项目 flock、检查当前内存/cgroup/各卷，再跑一个 Vitest 文件并保存日志。若主机已有其他本项以外验证、门槛不足或 OOM，先报 Lead。E2E 只编写，不运行。其余主机、构建、Lint、类型、截图、E2E 由 Lead 统一安排。

交回完整改动路径、关键用例、命令、结果/日志相对路径、未运行项及下游消费位置。报告写 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report01.md，发布完整临时稿为同号回执后向 t2cw 回告。只由 Lead 更新业务票验收证据。完成后等待下一项派发。
