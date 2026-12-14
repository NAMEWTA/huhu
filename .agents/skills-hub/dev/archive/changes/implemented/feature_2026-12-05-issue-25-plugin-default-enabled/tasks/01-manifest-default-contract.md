# 01 插件作者声明默认启停

**规格与父项**　承担 P01、P02 的清单解析和 P03，向发现、运行和展示提供同一套类型。[NAMEWTA/huhu #25 · 【插件管理】功能插件按 manifest 声明默认启停，缺省关闭；按 Vault 保留选择并在各入口生效](../source/issue-25.md) · [清单契约](../spec.md#清单与发现)

**共享上下文**　采用 D02、D03 和 K2 推荐值。原 Issue 的清单基线为 `5eee0e9e`，本票路径核对于 `b391f0a6`。[十一项推荐矩阵](../decisions.md#d02-11-个内置插件的-defaultenabled-矩阵) · [接口形状](../design.md#数据)

**交付**　内置与外部清单经同一个解析入口得到布尔默认值或明确的字段诊断。调用者可以独立读取清单、计算九格的期望并消费共享的 `PluginStatus` 契约。插件作者能从可复制的最小样例看出何时需要显式写 `true`。

**直接依赖**　无。

**边界**　本票独占 contracts 的 `plugin-manifest.ts`、新 `plugin-status.ts` 及 `index.ts` 对应导出、契约测试、十个 `plugins/<id>/huhu-plugin.json` 和 `mcp-sources/index.ts` 的内联清单段。作者指南与最小样例也由本票更新。管理能力的输入输出绑定归 03，安装与信任实现归 04。

**当前代码指针**　`PluginManifestSchema` 是非 strict 的 Zod 对象，未列出的字段会被剔除。`createMcpSourcePlugin` 在 Kernel 内定义第十一个清单。作者指南还需核对安装示例中“装好即可调用”的前提。[清单与依赖环检查](../../../../../../../../packages/contracts/src/plugin-manifest.ts) · [契约测试](../../../../../../../../packages/contracts/test/sample.test.ts) · [内联 MCP 清单](../../../../../../../../packages/kernel/src/mcp-sources/index.ts) · [作者入口](../../../../../../../../skills/huhu-dev/SKILL.md) · [安装指南](../../../../../../../../skills/huhu-dev/references/install-and-test.md) · [最小扩展示例](../../../../../../../../skills/huhu-dev/assets/meeting-inbox/huhu-plugin.json)

## 实施要点

1. 在 `PluginManifestSchema` 增加 `defaultEnabled: z.boolean().optional()`，保留字段省略与布尔字面值的区别。共享 `PluginSelection`、`desiredEnabled(manifest, selection)`、`PluginRuntimeState`、`PluginReasonCode` 与 `PluginStatus` 按设计导出。默认值计算只在共享函数内定义一次。
2. `tasks/notes/automations` 显式写 `true`，`inbox/ledger/mail/safe/homecli/ssh/versioning/mcp` 显式写 `false`。将 D02 的逐项理由列入实施说明或 PR。K2 若改选，更新矩阵、十一项契约测试和交接给 07 的默认样例。
3. 作者文档分别说明 `defaultEnabled`、`activation`、工具开放及当前 Vault 的选择。最小清单演示省略或显式布尔值，调用示例列出需要先启用的业务插件及独立的工具权限。[内置插件指南](../../../../../../../../skills/huhu-dev/references/builtin-plugins.md) · [外部命令指南](../../../../../../../../skills/huhu-dev/references/external-commands.md)

## 验收

- [x] P01 同一表逐格覆盖清单 `true/false/省略` 与用户 `未设/true/false`。特别断言显式 `false` 优先于清单 `true`，同值选择的来源仍为 `user`。
- [x] P02 两类清单均保留合法布尔字段。字符串 `"false"`、数字与 `null` 均被解析入口拒绝，诊断能定位 `defaultEnabled`。已安装损坏包的管理行由 04 在真实扫描中核对。
- [x] P03 测试加载仓库实际十个 JSON 和内联 `mcp` 声明，逐 id 对照 K2，作者示例可通过同一 schema。测试中的省略字段示例仍为关。

## 验证入口

在仓库根逐个运行定向单测。现有入口为 `pnpm exec vitest run packages/contracts/test/sample.test.ts`。如为矩阵新建 `packages/contracts/test/plugin-defaults.test.ts`，单独运行 `pnpm exec vitest run packages/contracts/test/plugin-defaults.test.ts`。加载内联 `mcp` 时可在 Kernel 侧测试实际插件清单，避免生产 contracts 反向依赖 Kernel。E2E 由 07 编写、Lead 串行执行。共同资源与测试分工见[仓库约定](../../../../../../../../AGENTS.md)。
