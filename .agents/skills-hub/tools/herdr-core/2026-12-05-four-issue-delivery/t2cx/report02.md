# #25 / 01 插件作者的清单契约回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task02.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task02.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report02.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/evidences/01-manifest-default-contract.md`，由 Lead 写入
- 执行结果 — `done`，本次派发的独立部分已交回。原票尚待 K2 和整体验收。

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu`。从 `82cea674dcd6610289c0244a36ea12d57cb128f9` 开始，验证在同一共享检出串行执行，复核时 HEAD 为 `d9a01b768d39900a8d3eec41c52163010830e805`。本次改动待 Lead 保存提交。 [原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/tasks/01-manifest-default-contract.md)

- `PluginManifestSchema` 保留可选的 `defaultEnabled` 布尔字面值和字段省略，拒绝字符串、数字及 `null`。内置与外部用同一解析入口，字段诊断指向 `defaultEnabled`。 [plugin-manifest.ts](../../../../../../packages/contracts/src/plugin-manifest.ts)
- `desiredEnabled(manifest, selection)` 统一计算当前 Vault 的期望值。显式选择优先，清单省略时跟随默认得到关闭。共享 `PluginStatus` 给出期望、来源和实际运行态。共享诊断以 `PluginDiagnosticReasonCodeSchema` 提供八项，`PluginReasonCodeSchema` 补上 `awaiting-activation` 和 `cleanup-unconfirmed`。已核对 DeepSeek Harness 固定提交的实际方法区分持久选择与运行结果。本次沿用 Huhu 的 Vault 选择类型。 [plugin-status.ts](../../../../../../packages/contracts/src/plugin-status.ts) · [主入口](../../../../../../packages/contracts/src/index.ts) · [固定源码](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/boot/plugin-manager/src/index.ts#L969-L985)
- 「会后跟进」样例显式声明 `defaultEnabled: false`。作者文档说明默认值、当前 Vault 的手动覆盖和恢复默认、激活时机、硬依赖确认与独立工具开放。示例要求先启用收件箱和扩展，MCP 调用还要启用 MCP 插件、监听并开放相应工具。 [开发指南](../../../../../../skills/huhu-dev/SKILL.md) · [最小清单](../../../../../../skills/huhu-dev/assets/meeting-inbox/huhu-plugin.json) · [内置插件](../../../../../../skills/huhu-dev/references/builtin-plugins.md) · [外部命令](../../../../../../skills/huhu-dev/references/external-commands.md) · [安装与调用](../../../../../../skills/huhu-dev/references/install-and-test.md)
- 九格断言期望值及来源，涵盖同值手动覆盖和显式关压过清单开。两个清单来源均用实际 schema 验证合法值及非法值的字段错误，作者样例也从仓库实际 JSON 解析。02 接入偏好与启动协调，03 负责生产 `PluginStatus` 投影及管理 API，04 负责真实安装和扫描损坏包的诊断。并行 #24 的 `PlanAvailabilitySchema.sourceReason` 可由其写者复用 `PluginDiagnosticReasonCodeSchema`。 [契约用例](../../../../../../packages/contracts/test/plugin-defaults.test.ts)

两次均通过项目串行入口及资源检查，Vitest 退出码均为 0。

| 命令 | 结果 | 日志 |
| --- | --- | --- |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/contracts/test/plugin-defaults.test.ts` | 25 项通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_contracts_test_plugin-defaults.test.ts.1796473803110688251.log) |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/contracts/test/sample.test.ts` | 8 项通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_contracts_test_sample.test.ts.1796473822654685922.log) |

## 阻碍与接续

K2 待 Lead 转达用户确认。待确认范围为十个实际清单 `plugins/{tasks,notes,automations,inbox,ledger,mail,safe,homecli,ssh,versioning}/huhu-plugin.json`、`packages/kernel/src/mcp-sources/index.ts` 的内联 `mcp` 清单，以及 P03 加载十一项实际声明逐 ID 比对的断言和逐项理由。作者最小样例的解析证据已交付。 [D02 和 K2](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md#d02-11-个内置插件的-defaultenabled-矩阵)

### 未运行的验证

P02 的实际安装拒绝、安装后损坏包的扫描诊断和入口零执行由 04 验证。P03 十一项矩阵断言、作者样例真实安装及调用、全量单测、E2E、构建、类型检查、Lint 和截图未运行。本派发范围没有独立 E2E spec。

## Lead 验收


Lead 已核对提交 8edc33d4631e62c8af10a0fdc22a87e04ee283a6 与 33 项定向用例。本次派发验收通过，业务 01 的 K2/P03 待决。[分项结果](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/01-manifest-default-contract.md)
