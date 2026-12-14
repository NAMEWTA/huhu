# M3 授权与撤回底线

全部原始和派生入口共用一个资源授权与修订选择端口：`notes.*`、`vault.*` 通用能力，树、反链、@ 候选、预览、包与导出、版本历史、Git 同步、实时事件与重放、浏览器草稿、回执。当前删除和撤权先让读取失效。M3 负责网关资源组的按组比较、合并与 CAS，并实现受控的 `knowledge.policy.read/update`。未适配的入口对受管内容先关闭。

- 规格定位：§8、§12.2、§13、§16.3、§17。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：Kernel 与跨入口资源授权。直接依赖：[M2 提交与恢复](M02-publication.md)。资源组 CAS 与 [#20 08](../../feature_2026-11-30-issue-20-ssh-workbench/tasks/08-management-grants.md)、界面修复 U08 共用。M3 独占通用契约、Kernel 存储和网关 preview/update 的公共校验，以当前 schema 的夹具先验两组交错保存。
- 对应验收：A28、A31、A37、A38、A54、A68、A69、K19（raw 与通用接口不绕过部分）。跨入口最终签收归 M11。

## 实施入口

[capability.ts](../../../../../../../../packages/contracts/src/capability.ts) · [exposure.ts](../../../../../../../../packages/kernel/src/exposure.ts) · [dispatcher.ts](../../../../../../../../packages/kernel/src/dispatcher.ts) · [vault.ts](../../../../../../../../packages/kernel/src/capabilities/vault.ts) · [ws-workbench.ts](../../../../../../../../packages/kernel/src/server/ws-workbench.ts) · [boot.ts](../../../../../../../../apps/engine/src/boot.ts)

## 验收

- [x] 两个编辑者从同一 revision 分别修改 SSH 组与知识组，迟到的提交报告冲突；重读后重试并重开 Vault，两组设置都保留，只改知识组也递增 revision。没有旧格式迁移。
- [x] 所有者和两个权限不同的 Web/MCP/CLI 主体读同一夹具，逐项核对树、已知 ID、附件、导出、实时事件与重放。停用 Notes 或策略损坏时，受管内容仍受保护。
- [x] 保留工具开放、撤销对象授权，再查旧回执、恢复 MCP 会话、同 intent key 重试：无重复副作用，旧正文、标题、路径和错误细节都不泄漏。
- [x] 通过 raw 视图或普通 `notes.read`、`vault.*` 读取已被遗忘的片段，返回受控投影或拒绝，不能绕回原文。

[本票验收报告](../evidences/M03-authorization.md)
