# 01 清单契约与默认矩阵

**部分交付。** 提交 `8edc33d4631e62c8af10a0fdc22a87e04ee283a6` 覆盖 P01、P02 的清单契约。内置与外部清单经同一 schema 解析，`desiredEnabled` 计算九种默认值与用户选择组合。插件中心与调度方可共享八个诊断代码。Linux 逐文件运行 `packages/contracts/test/plugin-defaults.test.ts` 和 `packages/contracts/test/sample.test.ts`，分别通过 25、8 个用例。实际作者示例也经过解析。[派发、结果与日志](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report02.md)

K2 的十一项内置取值待用户确认。P03 的实际清单和逐项断言尚未落地。02 可使用已提交契约准备与 K2 无关的 Vault 偏好存取，真实清单启动接线等待矩阵交接。实际安装、E2E 与全量测试待后续票。[原票](../tasks/01-manifest-default-contract.md)

同一提交在 Linux Chromium 中通过包名导入的 `PluginManifestSchema` 与 `desiredEnabled` 也已实测。清单默认开启且用户显式关闭时，页面读到 false。[浏览器验证](../../2026-12-05-issue-21-web-h5-unified-host/evidences/01-shared-principal-and-contracts.md)
