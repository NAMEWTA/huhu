# 24 / 01 实施派发

本机 t2cy，Lead t2cw。配合本目录 [topic](../topic.md) 和 [manifest](../manifest.tsv)。使用 /home/wta/projects/huhu 现有主检出，起点 1a02b18e。原票 [01-contracts-policy-engine](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/tasks/01-contracts-policy-engine.md)。读取该票、对应 spec.md / plan.md / decisions.md / reuse.md 与原 Issue 快照、根 AGENTS.md、dev-build。核实已有代码后按本票唯一写入范围直接实施并维护对应单测。

落实完整 #24 01，交付通用计划、动作、发生、效果、策略与写入校验、虚拟动作样本、字段级失败及权限测试。只写 automation-plan.ts 系列契约、新 policy.ts、对应同目录文件和测试。现有 packages/contracts/src/index.ts 已 export * from automation-plan，请通过该文件导出本票入口。旧生产消费者切换在后续专票，留意 D14。D03/D10 未决不能阻塞本票，纯契约与策略不选存储、不实施界面。

同一主检出有其他实现者，只写自己的范围，不操作 Git 索引、不做提交/推送，不创建额外工作树、不派发 agent。所有验证最多同时一项。定向单测统一用 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <相对测试文件>`，它加全项目 flock、检查当前内存/cgroup/各卷，再跑一个 Vitest 文件并保存日志。若主机已有其他本项以外验证、门槛不足或 OOM，先报 Lead。E2E 只编写，不运行。其余主机、构建、Lint、类型、截图、E2E 由 Lead 统一安排。

交回完整改动路径、关键用例、命令、结果/日志相对路径、未运行项及下游消费位置。报告写 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report01.md，发布完整临时稿为同号回执后向 t2cw 回告。只由 Lead 更新业务票验收证据。完成后等待下一项派发。
