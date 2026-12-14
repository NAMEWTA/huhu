# #25 / 02 Vault 偏好存取回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task03.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task03.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report03.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/evidences/02-preferences-and-startup-reconcile.md`，由 Lead 写入
- 执行结果 — `done`，本次偏好存取分项完成。02 仍待启动接线及整体验收。

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu`。验证基于 `8edc33d4631e62c8af10a0fdc22a87e04ee283a6` 与下列三个未提交文件。 [原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/tasks/02-preferences-and-startup-reconcile.md)

- `PluginPreferences(vault.files)` 通过 Vault 根的 `.huhu/plugins.json` 提供 `status()`、`selection(id)` 和 `update(changes)`。缺失和无法识别的状态从修订号 0 开始。可读的旧格式或损坏文件在显式写入时以原字节版本校验，并从修订号 1 写入新格式。无安全写入基准的文件路径返回错误。空批次保持现有文件状态。 [plugin-preferences.ts](../../../../../../packages/kernel/src/plugin-preferences.ts)
- 每个更新批次通过一次 `VaultFiles.write` 原子提交，复用其文件版本 CAS。创建竞态和读后删除归为 `VERSION_CONFLICT`。与清单默认同值的显式选择保留 `user` 来源，`null` 删除指定覆盖。 [批次与冲突用例](../../../../../../packages/kernel/test/plugin-preferences.test.ts#L93)
- 用例检查旧格式、损坏 JSON、错误版本、非法布尔值及非法 UTF-8 的读前后字节相等，显式更新只写入重新选择的项，工具开放文件字节保持一致。实测两个 Vault 持有相反选择并分别重开。并发创建保留胜出批次，外部替换即使使用同一修订号也保留外部字节，外部删除后文件保持缺失。注入发布错误后原字节、修订号和目录条目均一致，后续更新成功。只读 Vault 实际进入临时运行目录，放入相反选择的副本后仍读取原 Vault 根偏好，启用、停用和重置均返回 `READ_ONLY_VAULT`。 [用例](../../../../../../packages/kernel/test/plugin-preferences.test.ts)
- `seedPluginPreferences(vaultRoot, choices)` 为 Engine 测试和 E2E 的 `prepareVault` 提供同步准备入口。空选择不生成文件。显式选择只写入指定 ID，以独占创建保护既有偏好。 [测试辅助](../../../../../../apps/engine/test/fixtures/plugin-preferences.ts)

执行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/plugin-preferences.test.ts`。资源检查通过，Vitest 退出码 0，1 个文件的 15 个用例全部通过。 [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_plugin-preferences.test.ts.1796474284200426663.log)

## 阻碍与接续

本分项无阻碍。02 的剩余工作需要 K2 用户确认、十一项实际清单和 P03 交接。届时从 Kernel 包入口导出 `PluginPreferences`，在 `boot.ts` 创建共享实例并完成两段启动协调，接通 `PluginManager` 和外部准入。同批替换 `ExposureStore` 的旧插件偏好入口和对应消费者，更新受默认值影响的 Vitest 前置并向 07 交接 E2E 夹具。03 的管理能力消费 `status()` 和 `update()`，后续验证写入到实际运行态的行为。

### 未运行的验证

启动协调、真实 Engine 重启、管理 API 启停和受默认矩阵影响的其它用例由后续接线验证。本分项没有独立 E2E spec。未运行全量单测、E2E、构建、打包、类型检查、Lint 或截图。

## Lead 验收

已核对三份交付文件、真实 Vault 的冲突与只读用例及 15 项通过的原始日志。偏好存取提交 `ac85bc5e284d37a20415d223bd7d267600ae8435`。#25 02 的实际启动与停用仍待 K2 和 P03。[分项证据](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/02-preferences-and-startup-reconcile.md)
