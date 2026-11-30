# 08 独立授予与撤销 SSH 配置管理范围

所有者能区分仅使用已选主机与管理本 Vault SSH 配置，受限身份、另一主体、旧令牌与撤权后的恢复会话均遵守新边界。

- **规格范围**　S5 授权，规格 §5，主验 F03、F04。[本地规格](../spec.md) · [原 Issue](../source/issue-20.md)
- **直接依赖**　[03 确认密码、多跳、分栏文件与隧道原型](03-experience-prototype.md) 提供经确认的授权设置视图及 S0 主体/能力契约。
- **实施范围**　contracts、Kernel 策略、Gateway UI、委派与 SSH 策略判断。与 #18 M3 只落一份通用按组比较/CAS 的改动。本票实现 SSH 专用权限、持久化和网关显示。

当前实现可从以下位置查阅。[资源 schema](../../../../../packages/contracts/src/capability.ts) · [版本与保存](../../../../../packages/kernel/src/exposure.ts) · [SSH 授权面板](../../../../../packages/workbench/src/gateway/SshHostGrants.tsx) · [网关描述符](../../../../../packages/kernel/src/capabilities/system.ts)。

## 验收

- [ ] 从旧的无 resources 文件和仅有 ssh.hosts 的文件启动。只勾主机不获得管理权。新授予绑定指定主体，工具范围和 Task 委派继续限制实际动作。调用者不可给自己授权。
- [ ] 分别先改 SSH 再改另一组、反序操作，再用过期 revision 保存。重开后未改组完整、冲突可见、单独改资源会递增 revision。未安装记忆功能时以合同夹具验证，组合后与 M3 真数据复验。
- [ ] 在原 MCP 会话中撤权或关工具，重新发现/查询/重试已存在对象均按现行授权。同一凭据下如有分离会话，作业所有权不混用。

## 验证入口

扩展 [kernel-exposure](../../../../../packages/kernel/test/kernel-exposure.test.ts) 与 [SSH 暴露策略](../../../../../plugins/ssh/test/domain-exposure.engine.test.ts)。Lead 从现有网关和真实 MCP 会话验授权变化。[#18 M3](../../2026-11-29-issue-18-knowledge-memory/tasks/M03-authorization.md)

[本票验收报告](../evidences/08-management-grants.md)
