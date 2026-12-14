# 01 清单契约与默认矩阵

**整票完成。** 提交 `8edc33d4631e62c8af10a0fdc22a87e04ee283a6` 覆盖 P01、P02 的清单契约。内置与外部清单经同一 schema 解析，`desiredEnabled` 计算九种默认值与用户选择组合。插件中心与调度方可共享八个诊断代码。Linux 逐文件运行 `packages/contracts/test/plugin-defaults.test.ts` 和 `packages/contracts/test/sample.test.ts`，分别通过 25、8 个用例。实际作者示例也经过解析。[派发、结果与日志](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cx/report02.md)

用户于 2026-12-06 确认 K2。提交 `3db84558472a73e796f094a9631bd8d4e078c597` 将十一项默认值写入十个实际 JSON 和内联 MCP 清单。新增 Kernel 用例直接从磁盘和 MCP 工厂读取声明，逐个对照三项开启、八项关闭。在修改前十一项均缺少该字段，修后通过。共享契约同次通过 25 项。02 据此装配真实 Vault 的启动协调。[原票](../tasks/01-manifest-default-contract.md) · [修改前](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/approved-plugin-defaults-before.log) · [实际清单](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/approved-plugin-defaults-after.log) · [共享契约](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/approved-plugin-defaults-contracts.log)

同一提交在 Linux Chromium 中通过包名导入的 `PluginManifestSchema` 与 `desiredEnabled` 也已实测。清单默认开启且用户显式关闭时，页面读到 false。[浏览器验证](../../feature_2026-12-05-issue-21-web-h5-unified-host/evidences/01-shared-principal-and-contracts.md)
