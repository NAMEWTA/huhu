# #25 01 插件作者的清单契约

本地 Herdr Core 终端 t2cx，Lead t2cw。共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery，工作目录 /home/wta/projects/huhu。在 [topic](../topic.md) 及 [manifest](../manifest.tsv) 核对本任务。前一票已在 82cea674dcd6610289c0244a36ea12d57cb128f9 合入。读取 [#25 01 原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/tasks/01-manifest-default-contract.md) 以及其 plan、spec、decisions、design、reuse 和根 AGENTS。复用已校验的 temp/sources/pinned/deepseek-harness-841f76d3/。

完整票指向 P01、P02、P03。现在实施不依赖 K2 的 P01、P02 与作者指南/最小示例，包括 PluginManifestSchema、共享 PluginStatus 和 desiredEnabled 的唯一计算、完整原因词表、真实解析的正反样本和覆盖来源。当前只有你写 plugin-manifest.ts、plugin-status.ts、contracts/src/index.ts 中的本票导出以及本票测试和文档。K2 的十一项实际声明及其 P03 断言须等 Lead 转达用户确认。完成独立部分后可交回部分回执，由 Lead 保存提交；之后继续接同一业务票的剩余部分。不得自行当作整个 01 已批准或已通过。没有可见 UI 实施。

仓库 Git 写操作由 Lead 负责，不新开 worktree、测试服务或 agent，不写别人的文件。只用 /home/wta/projects/huhu/temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <单个测试路径> 串行运行受影响 Vitest，保存日志。E2E、构建、类型检查、Lint 和其他验证归 Lead。报告变更路径、命令/日志/实际结果、未运行项、待 K2 的精确范围。报告完整发布到 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report02.md，回告 t2cw。
