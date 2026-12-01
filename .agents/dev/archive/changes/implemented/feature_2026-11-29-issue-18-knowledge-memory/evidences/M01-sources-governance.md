# M1 来源与共同治理验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M01-sources-governance.md)

## 实施记录

状态 — 实施完成，待 Lead 验收。

- 实现提交 — fd1ac0fcfcba396274804ed35f201fad0695ff41
- 复用 Notes 身份表和移动流程。受控改名保持源 ID，相同字节的另一文件和不同机器的同名会话单独登记。普通原件继续原地读写，来源修订存完整 SHA-256。
- Markdown/UTF-8、大小超限仅文件名、局部解析 PDF、解析失败和未知格式分别有覆盖状态。PDF/Excel 使用隔离 adapter 夹具，真实附件解析归 M5。YAML 字符串及数组标签按合同核对，生产窗口和解析对接归 U03/M11。
- 受管根先预览碰撞和大小写别名；取消保留目录、原字节和普通访问。Wiki 嵌套类型在现有树、ID、检索、反链、版本 CAS、Notes 编辑和数据包导出可达。UTF-8 和语义解析复用 Huhu 文件端口，R16-i 格式分流按固定 `normalize_any` 语义适配。 [固定上游](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/utilities.py#L2073)
- 受管文件用接纳 hash 检测未接纳修改，坏 YAML 和未来 schema 有明确诊断。Evidence 字节定位回核片段；未保存的旧源版本返回 `REVISION_UNAVAILABLE`。

每条命令均持 `/home/wta/projects/huhu/temp/dev/verify.lock` 串行，日志位于 `temp/dev/2026-11-29-issue-18-knowledge-memory/M01-sources-governance/`。

- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-catalog.test.ts` — 4 通过。
- `volta run --node 24.22.1 pnpm --filter <包名> run typecheck` — `@huhu/contracts`、`@huhu/vault`、`@huhu/plugin-notes` 均通过。
- 实际应用界面与授权入口留待对应票联验。Windows/macOS、release、真实 SSH/密钥及远程 HC 未验证（用户自测）。

### Vault 与目录用途继承

- 状态 — 实施完成，待 Lead 验收。提交 `ac5c4b5a`。
- 用途规则与主体授权保存在原有知识策略记录。Vault 根以 `null` 表示。未设置的用途从祖先继承，祖先关闭某用途后其下级的该项继承立即失效。文件级明确用途优先，文件可恢复范围继承。
- 沿用 Vault 遍历、Notes 身份、精确内容 hash、原文规范化和持久发布。经规则接纳的既有文件及 watcher 新文件进入同一目录与解析覆盖；跳过保护目录、受管派生目录、软链接与硬链接。复用项目实现及用户已确认的来源设置原型，未新移植上游。
- 在共享锁内逐文件执行 `volta run --node 24.22.1 pnpm exec vitest run <文件>`。目录 Engine、Catalog、摄取、授权 Engine、Kernel 各通过 2、4、10、2、3 例。同一锁内对 `@huhu/contracts`、`@huhu/kernel`、`@huhu/plugin-notes` 运行 `pnpm --filter <包名> run typecheck`，均退出 0。原始记录见本票 M11 附件目录的 `task08-*.log`。
- 待 Lead 运行 `tests/e2e/knowledge/vault-purpose.spec.ts`「M11 目录用途继承和撤回同时约束桌面、邀请 Web、CLI 与 MCP」。 本轮未运行 Electron / 邀请 Web E2E、构建、打包或全量套件。Windows/macOS、真实 SSH／密钥和真实远程 HC 未验证（用户自测）。
- 补交 `fbc71cf6`。手动摄取只写回原始记录的覆盖和断点，目录用途仍在读取时计算。复测恢复继承、摄取和撤回的连续旅程，目录 Engine 2 例、摄取 10 例、Notes 类型检查均通过。

## Lead 验收

**通过**（2026-11-30，Lead t23z）整合检出 main@261f75b9 复核了提交与定向单测记录；本票无单独 E2E，跨入口签收归 M11。
