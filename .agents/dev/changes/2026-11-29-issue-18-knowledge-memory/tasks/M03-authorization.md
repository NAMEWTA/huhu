# M3 主体、通用文件和历史回执的授权

由独立于 Notes 生命周期的公共端口统一判断主体、已纳管路径、用途及修订。覆盖通用能力、包、事件、预览、草稿；未适配入口先对受管内容关闭。

- 规格定位为 §8、§12.2、§13、§16–§17，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为Kernel 与跨入口资源授权。直接依赖为[M2 一次提交和崩溃后恢复](M02-publication.md)。
- 对应验收为 A28、A31、A37、A38、A54、A67、A68、A69。跨入口最终签收归 M11。

## 实施入口

[capability.ts](../../../../../packages/contracts/src/capability.ts) · [exposure.ts](../../../../../packages/kernel/src/exposure.ts) · [dispatcher.ts](../../../../../packages/kernel/src/dispatcher.ts) · [vault.ts](../../../../../packages/kernel/src/capabilities/vault.ts) · [ws-workbench.ts](../../../../../packages/kernel/src/server/ws-workbench.ts) · [boot.ts](../../../../../apps/engine/src/boot.ts)

## 验收

- [ ] 与 #20 共用按组保存实现。让两个编辑者从同一 revision 修改不同组，迟到提交须报告冲突。重读后重试并重开 Vault，SSH 选择与记忆用途都应保留。若 #20 先合入通用部分，M3 在其上验证记忆组。[#20 配置管理授权票](../../2026-11-30-issue-20-ssh-workbench/tasks/08-management-grants.md) · [协作决定](../decisions.md)
- [ ] 以所有者及两个权限不同的 Web/MCP/CLI 主体读同一夹具，逐项核对树、已知 ID、附件、导出、实时事件及重放。停用 Notes、损坏策略后受管内容仍受保护。
- [ ] 在保留工具开放的情况下撤销对象授权，再查旧回执及恢复会话。只改记忆资源组后重开，确认策略递增、旧 SSH 设置保留。M11 补真实 UI 草稿与预览旅程。

[本票验收报告](../evidences/M03-authorization.md)
