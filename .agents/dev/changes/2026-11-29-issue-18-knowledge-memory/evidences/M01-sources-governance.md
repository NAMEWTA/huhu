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

## Lead 验收

**通过**（2026-11-30，Lead t23z）整合检出 main@261f75b9 复核了提交与定向单测记录；本票无单独 E2E，跨入口签收归 M11。
