# M3 授权与撤回底线验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M03-authorization.md)

## 实施记录

状态 — 实施完成，待 Lead 验收。

- 实现提交 — `d0c6b4130e5d1755aee4cc18b571bd8fe0041efe`
- Kernel 从 Notes 已提交代次读取来源、路径、用途、主体许可与接纳 hash。授权取可信主体、网关所选作用域、记录用途的交集。桌面管理 `knowledge.policy.read/update`，按策略修订写入并递增政策代次。Web 授权绑定会话，CLI 使用本机认证主体，MCP 可按已认证的 `mcp:<credentialId>` 授权。MCP 持久回执所有权继续绑定逻辑会话。
- 通用树、搜索、计数、标签、反链、普通/raw 文件读取、附件、数据包、事件及回执使用当前授权。有作用域限制时，全文检索先筛选文件再计算相关度。发布待定、修订不符、已撤回、插件停用或治理损坏时拒绝读取，外部未授权与不存在共用 `NOT_FOUND`。内部治理路径、真实路径别名及硬链接不能旁路。未适配的历史、Git 和批量流程对受管内容关闭。后续实现可用 `knowledgeAccessResourceStep` 随同一发布记录维护受管条目状态。
- Web 事件缓冲按会话存储，恢复时重核事件，策略变化触发重同步。浏览器读检查通过后才恢复持久草稿，权限拒绝后清除已加载正文和浏览器草稿。
- #20 08 / U08 接口 — `ToolAccessResourcesSchema` 的 `resources` 是按组补丁，现有键为 `ssh.hosts` 与 `knowledge.scopes`。省略组保留当前值，空数组清除该组。`toolResourceChanges` 按 ID 集合判断变化和新增项，接入方注册该组新增 ID 的校验器。`gateway.policy.preview` 返回同一次快照的 `revision` 与 `catalogRevision`，`update` 携带两者提交。共享 CAS 失配时重新预览，重试只提交编辑的组。只变更资源也递增全策略修订号。`gateway.get.toolAccess.resources` 返回已保存选择。获邀 Web 的设置入口只返回 SSH 组。两组夹具覆盖两种写入顺序、过期写、并发前预览、重读重试、Vault 重开和清空单组。
- 复用项目的 `ExposureStore`、网关 capability 目录和 CAS、`Dispatcher`、`OperationReceipts`、Web 会话及 `EventReplay`、Notes 文件和草稿流程、Vault 导出与索引。本票没有新增上游移植或依赖。

每条验证命令均持 `/home/wta/projects/huhu/temp/dev/verify.lock` 串行运行，日志位于 `temp/dev/2026-11-29-issue-18-knowledge-memory/M01-sources-governance/`。

- `volta run --node 24.22.1 pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts` — 100 通过，含 gateway preview/update 两种交错顺序。
- `volta run --node 24.22.1 pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts` — 3 通过，含 Linux Vault 固定夹具、树和搜索过滤、附件字节、导出选择、事件可见性及撤权后旧回执和同键重试。
- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts` — 1 通过，启动真实 Engine 并验证 Notes 停用、恢复和发布指针损坏。
- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/document-session.test.ts` — 119 通过，含浏览器草稿授权恢复与撤回。
- `volta run --node 24.22.1 pnpm --filter <包名> run typecheck` — `@huhu/contracts`、`@huhu/vault`、`@huhu/kernel`、`@huhu/plugin-notes`、`@huhu/engine`、`@huhu/workbench`、`@huhu/plugin-ssh`、`@huhu/plugin-versioning` 均通过。

未运行的验证

- 由 Lead 运行 [governance.spec.ts](../../../../../../../../tests/e2e/knowledge/governance.spec.ts) 的 `M03 Desktop、邀请 Web、CLI 和 MCP 共用授权与撤回`。该用例使用两个真实邀请浏览器会话、Linux Electron、CLI 和真实 MCP 工具调用。跨入口签收归 M11，受控历史与 Git 发布、墓碑传播与物理清理归 M8。
- 未运行构建、打包与全仓套件。Windows/macOS、release、真实 SSH/密钥及远程 HC 未验证（用户自测）。

### 目录授权保存与撤回

- 状态 — 实施完成，待 Lead 验收。提交 `ac5c4b5a`。
- `knowledge.policy.update` 复用 M3 修订号及治理代次。按路径更新用途规则会保留主体授权，主体更新会保留用途规则。两种陈旧提交都返回版本冲突，Engine 重开保留规则与授权。
- 桌面知识检索、获邀 Web 的资源主体、普通 CLI 和当前 MCP 会话共用生效用途及来源修订。主体作用域、网关资源选择和工具开放均继续参与判断。撤回父目录用途立即阻断继承引用、Wiki 及导出，已明确授权的单文件仍可使用。桌面所有者继续在普通编辑器读写原件。
- 在共享锁内逐文件执行 `volta run --node 24.22.1 pnpm exec vitest run <文件>`。目录 Engine、Catalog、摄取、授权 Engine、Kernel 各通过 2、4、10、2、3 例。同一锁内对 `@huhu/contracts`、`@huhu/kernel`、`@huhu/plugin-notes` 运行 `pnpm --filter <包名> run typecheck`，均退出 0。原始记录见本票 M11 附件目录的 `task08-*.log`。
- 待 Lead 运行 `tests/e2e/knowledge/vault-purpose.spec.ts`「M11 目录用途继承和撤回同时约束桌面、邀请 Web、CLI 与 MCP」。 本轮未运行 Electron / 邀请 Web E2E、构建、打包或全量套件。Windows/macOS、真实 SSH／密钥和真实远程 HC 未验证（用户自测）。
- 补交 `fbc71cf6`。手动摄取只写回原始记录的覆盖和断点，目录用途仍在读取时计算。复测恢复继承、摄取和撤回的连续旅程，目录 Engine 2 例、摄取 10 例、Notes 类型检查均通过。

## Lead 验收

**通过**（2026-11-30，Lead t23z）在整合检出 main@261f75b9（Linux，xvfb）运行 `tests/e2e/knowledge/governance.spec.ts`「M03 Desktop、邀请 Web、CLI 和 MCP 共用授权与撤回」通过（日志 temp/dev/2026-11-30-program-workbench-wave/lead/e2e-2-13.log）。资源组 CAS 契约已交 #20 08 与 U08 使用。

## 独立审查补充

- 修复提交 `a14c582d3a8f3c4b5a02fc50df9b375a66390581`。首页的近期笔记与统计转发 MCP 会话身份，Notes 委托继续按真实凭据主体及当前授权读取。
- 持锁执行 `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts`，2 例通过。真实 MCP HTTP 会话的直接 Notes 读取、两处首页代理结果及撤权后的空结果均已核对。
- 持锁执行 `volta run --node 24.22.1 pnpm --filter @huhu/engine run typecheck`，通过。复验日志位于主检出 `temp/dev/2026-11-29-issue-18-knowledge-memory/M09a-first-wiki/` 的 `review-m3.log` 与 `engine.typecheck.log`。
