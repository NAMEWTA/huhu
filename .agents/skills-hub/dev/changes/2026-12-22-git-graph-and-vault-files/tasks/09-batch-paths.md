# B09 复制整个选区并定位原件

[规格](../spec.md) S00、S09 · [来源](../source/feedback.md) image-12.png、聊天图 2 · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A19](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) 和[计划中的交接条件](../plan.md)。无 B 内前置。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

从 FileTree 的逻辑选区经 OkExplorer 和 ResourceTree 传递复制快照。对树菜单复用现有 host.openVaultFile，桌面 realpath 校验，Web 无可信根仅提供相对路径。

核对本地化菜单、宿主声明与 mock、vendor 变更记录、可见工具栏与剪贴板失败反馈。更新树菜单的两种路径示例。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[files.js](../prototype/files.js) 的 treeMenu、clip，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 五项跨视口选区两类路径各恰好五行，顺序稳定无尾换行。父子均选不折叠，选区外右击只复制锚点。定位打开正确原目录且不启动文件。
- [ ] 失效、拒绝剪贴板、无授权和换库不能报成功。Shift+F10、可见菜单和触控可达。原删除范围与确认不变，TabStrip 单项不受影响。
- [ ] 依[验收矩阵](../verification.md) F、P、U 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run packages/editor/test/file-tree-feedback.test.tsx`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/knowledge/explorer-keyboard.spec.ts -g '五项路径复制和锚点定位'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#499 固定回执](https://github.com/NAMEWTA/huhu/blob/19cb997275fc0eb1f007ba75570ac1c47f7fe2dc/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-498-499/499-receipt.json)（990c0f0）的独立 Web 相对路径入口通过；[#541 固定回执](https://github.com/NAMEWTA/huhu/blob/f432d39ad61474d6fc6393271d18c43ad8ea8257/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-541/official-result.json) 真实 Electron 中段修改键选取曾红，[#544 固定回执](https://github.com/NAMEWTA/huhu/blob/74ecc96fb53326f855f788594536876f2a55e901/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-544/official-result.json)（2e132a5）原真实跨视口五项路径复制/锚点定位题 1/1、独立稳定命中同样 1/1，后者单列，不能证明旧偶发永久消失。尚缺最终同 SHA 的独立 Web、触控、禁止越权/失效换库及原删改和 TabStrip 边界完整回执。 [本票证据](../evidences/09-batch-paths.md)由[计划](../plan.md)回查。
