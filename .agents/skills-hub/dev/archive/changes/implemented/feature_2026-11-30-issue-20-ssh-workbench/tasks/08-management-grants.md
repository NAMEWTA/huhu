# 08 独立授予与撤销 SSH 配置管理范围

所有者能区分仅使用已选主机与管理本 Vault SSH 配置，受限身份、另一主体、旧令牌与撤权后的恢复会话均遵守新边界。

- **规格范围**　S5 授权，规格 §5，主验 F03、F04。[本地规格](../spec.md) · [原 Issue](../source/issue-20.md)
- **直接依赖**　[03 确认密码、多跳、分栏文件与隧道原型](03-experience-prototype.md) 的授权视图已确认；01 提供主体/能力契约。SSH 专用守卫可用夹具先行，生产策略接入依赖 [#18 M3](../../feature_2026-11-29-issue-18-knowledge-memory/tasks/M03-authorization.md) 的通用组保存接口。授权表、对话框与原型到期日字段分别使用 [U01](../../bug-fix_2026-11-30-workbench-ux-repair/tasks/U01-shared-layout.md)、[U02](../../bug-fix_2026-11-30-workbench-ux-repair/tasks/U02-date-time.md)。
- **实施范围**　SSH 组的字段、主体、委派与守卫，及 SshHostGrants 专用面板。通用保存逻辑归 M3，目录及插槽归 U08。

当前实现可从以下位置查阅。[资源 schema](../../../../../../../../packages/contracts/src/capability.ts) · [版本与保存](../../../../../../../../packages/kernel/src/exposure.ts) · [SSH 授权面板](../../../../../../../../packages/workbench/src/gateway/SshHostGrants.tsx) · [网关描述符](../../../../../../../../packages/kernel/src/capabilities/system.ts)。

## 验收

- [x] 用当前 schema 分别建立空授权、仅有 `ssh.hosts` 的策略，并在重开 Vault 后复读。只勾主机不获得管理权。新授予绑定指定主体，工具范围和 Task 委派继续限制实际动作。调用者不可给自己授权。
- [x] 分别先改 SSH 再改另一组、反序操作，再用过期 revision 保存。重开后未改组完整、冲突可见、单独改资源会递增 revision。未安装记忆功能时以合同夹具验证，组合后与 M3 真数据复验。
- [x] 在原 MCP 会话中撤权或关工具，重新发现/查询/重试已存在对象均按现行授权。同一凭据下如有分离会话，作业所有权不混用。

## 验证入口

扩展 [kernel-exposure](../../../../../../../../packages/kernel/test/kernel-exposure.test.ts) 与 [SSH 暴露策略](../../../../../../../../plugins/ssh/test/domain-exposure.engine.test.ts)。Lead 从现有网关和真实 MCP 会话验授权变化。[#18 M3](../../feature_2026-11-29-issue-18-knowledge-memory/tasks/M03-authorization.md)

[本票验收报告](../evidences/08-management-grants.md)
