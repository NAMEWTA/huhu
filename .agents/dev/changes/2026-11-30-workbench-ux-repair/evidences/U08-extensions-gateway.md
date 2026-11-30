# U08 扩展卡片与网关能力目录验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U08-extensions-gateway.md)

## 实施记录

**实施完成，待 Lead 验收。** 工作区提交 `4ead08f5d7a43529c35dd2fb52fb9374315fab2d`。

- 发现扩展使用共享卡片。名称和版本在标题行，发布者、两行描述、分类标签、权限代码各占自己的位置，安装和已安装状态固定在底栏。安装前读取权限映射并确认，失败时保留对话框供重试。
- 工具页把内置能力与外部 MCP 工具放进同一张 DataTable。来源、状态支持多选，筛选标签可单独移除，名称与说明可搜索。行开关立即显示提交状态，失败时撤销乐观显示并复读权威状态。保留“不可开放”和“逐项开放”限制。全选匹配项位于表格上方的工具栏，沿用对可编辑行的筛选。
- 勾选行后可开放、关闭或取消选择。“更多”提供按插件、来源和筛选范围的策略。预览列出目标、变更前后状态和版本。内置选择使用 M3 的全策略 revision 与目录修订，只提交改动的 `changes`。外部 MCP 选择使用其自己的发布 CAS。混合批次中的两个范围分别保存。后一个范围冲突时，预览保留剩余目标和已保存数量，刷新后可提交剩余范围。撤销依据保存时的版本，恢复相应开关状态。
- SSH 主机授权用独立面板插槽挂载现有 `SshHostGrants`。它通过 M3 的资源组补丁提交 `ssh.hosts`，空数组清空这组。“无授权主机”提示来自当前快照。后续由 #20 08 接入专用面板。[M3 消费契约](../../2026-11-29-issue-18-knowledge-memory/evidences/M03-authorization.md#实施记录)
- MCPHub 固定版本为 `f4aad3de1857385b234887bb46f81fbc2fbf8816`。移植卡片、按来源组织选择和行级开关，接入 Huhu 的共享卡片、DataTable、ChoiceSwitch、Popover 与 Dialog。[来源文件与落点](../../../../../docs/upstream/ledger.md#工作台第二波待移植来源)

### Linux 已运行

以 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 为共同前缀，串行运行以下命令。原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U08-extensions-gateway/`。

- `pnpm exec vitest run packages/workbench/test/tool-directory.test.ts`，3 项通过。覆盖空目录、一个内置加多个外部来源、来源／状态／文本组合、逐项开放限制、两类保存的版本及补丁形状。日志为 `tool-directory-vitest.log`。
- `pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts`，100 项通过。包含 SSH 与知识资源组以两种顺序交错提交，验证过期版本被拒绝和重试后保留两组。日志为 `kernel-exposure-vitest.log`。
- `pnpm --filter @huhu/workbench run typecheck`，退出码 0。最终日志为 `typecheck-final.log`。

### 待 Lead 验收

- [mcp-aggregation.spec.ts](../../../../../tests/e2e/workflows/mcp-aggregation.spec.ts) 的“U08 统一目录多选来源与状态，开关失败回滚，混合批量与 CLI 和 MCP 结果一致”和“U08 网关工具写入与独立 SSH 授权保留知识资源组”。同一文件的 UX14 和 P3 复验撤权与外部工具、资源、提示的原入口。
- [acceptance.spec.ts](../../../../../tests/e2e/workflows/acceptance.spec.ts) 的“能力网关：逐项即时保存，批量预览遇版本冲突可刷新后保存”。
- [shell.spec.ts](../../../../../tests/e2e/shell.spec.ts) 的“外部扩展（ACC-PL-03/04）：发现页安装快速剪藏，权限确认后运行命令写入收件箱；卸载保留数据”和“能力网关：开放/关闭能力开关、不可开放的能力无开关；创建令牌只显示一次并可撤销；MCP 开关”。
- [gateway-package-boundaries.spec.ts](../../../../../tests/e2e/workflows/gateway-package-boundaries.spec.ts) 的“G8.2 同包批量授权拒绝陈旧策略，Web 缺资源和缺入口返回明确错误”。此用例由隔离候选包包装器运行。
- Linux Playwright、CLI/MCP 联验和画面对照待跑。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC、发布包为未验证（用户自测）。
