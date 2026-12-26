# B04 分清纯推送和受控同步

[规格](../spec.md) S00、S04 · [来源](../source/feedback.md) 图上和更改区的远端动作 · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A09](../../2026-12-22-product-perfection-overhaul/tasks/09-mcp-redacted-stderr-policy-and-reauth.md)、[A22](../../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) 和[计划中的交接条件](../plan.md)。[B03 在图和右栏暂存并提交](03-working-tree.md)。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

沿 A22 的 sync、sync-plans、SyncPage、描述符和处理器增加纯推送预览及受限 pushHead。共用认证、原意图、冲突会话、配置修订和出站历史校验。保留原同步模式。

更新同步文案、命令手册与能力开放测试。补 `safe-sync.test.ts`、`auto-sync.test.ts`、`domain-exposure.engine.test.ts` 相关回归，外部不可直接调用新能力。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[commands.js](../prototype/commands.js) 的 remoteView、publishLocal，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 向本地 bare 端只推预览的既有提交，未提交文件和 index 不变。勾选账本两项与 MCP 后先取消再重开，全关。按范围同步能看到本地提交影响并回读结果。
- [ ] 被禁文件曾入历史后删除、远端分叉、目标变化、撤权、断线和并发自动同步逐项阻断或按原意图回查。禁止强推及用纯推送暗中提交工作文件。
- [ ] 依[验收矩阵](../verification.md) W、P 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run plugins/versioning/test/sync.test.ts`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/workflows/versioning-ux11.spec.ts -g '只推送已提交内容与范围同步'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#499 固定回执](https://github.com/NAMEWTA/huhu/blob/19cb997275fc0eb1f007ba75570ac1c47f7fe2dc/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-498-499/499-receipt.json)（990c0f0）实际纯推送/范围同步区分入口通过，[#538 Linux 固定回执](https://github.com/NAMEWTA/huhu/blob/91c5fcebd7e50e75301176658e932a8846f02e74/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-538/a22-linux-r5-original-nine-groups.json)、[#538 Windows 固定回执](https://github.com/NAMEWTA/huhu/blob/cd8e997be895e518f457e2a2119ea8feb6a87bc6/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-538/a22-windows-r5-original-nine-groups.json)（d2587ff）原同名题（声明行 312）两宿均过；同批 Windows 另两条明确范围同步原入口 0/2，不能据局部推送绿认领整票。还需最终同 SHA 严格回读远端/工作文件/index、撤权、断线、分叉、禁止强推与并发同步等未全覆盖边界。 [本票证据](../evidences/04-push-and-sync.md)由[计划](../plan.md)回查。
