# B15 卡片设置分组和草稿回读

[规格](../spec.md) S00、S15 · [来源](../source/feedback.md) image-11.png · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A17](../../2026-12-22-product-perfection-overhaul/tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) 和[计划中的交接条件](../plan.md)。无 B 内前置。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

接入 A17 的 Dashboard 编辑事务，复用对话框字段与动作区，改标题输入、插件配置、推荐尺寸、条件复制与移除的分组，按实例处理。

按 A17 确定的编辑事务执行，禁止改成独立即时保存。更新看板设置与保存/取消的说明。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[workspace.js](../prototype/workspace.js) 的 card、homeView，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 焦点环不碰按钮，窄屏可滚到末项，复制条件未改。标题与尺寸可分别修改，移除后取消整板恢复，保存后重开状态正确。
- [ ] 空看板、失权、同名实例、修订冲突和关窗都由原事务结算。移除卡片不删除业务对象。
- [ ] 依[验收矩阵](../verification.md) U、P 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run packages/workbench/test/dashboard-draft.test.tsx`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/workflows/dashboard-appearance-package.spec.ts -g '卡片设置分区与整板撤销'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#487 固定回执](https://github.com/NAMEWTA/huhu/blob/6605bea89fe9cb8077099cb308ce518dfd486424/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-487/receipt.json)（5ebc8c5）Draft 普通 10/10；[#544 固定回执](https://github.com/NAMEWTA/huhu/blob/74ecc96fb53326f855f788594536876f2a55e901/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-544/official-result.json)（2e132a5）真实桌面与同一 Linux 独立 Web 的原卡片设置分区、实例操作、整板取消及保存回读 1/1。仍需最终同 SHA 空看板、失权、修订冲突/关窗原事务与真实安装后回读等完整矩阵，不把同一 Linux 两种渲染端当双操作系统。 [本票证据](../evidences/15-card-settings.md)由[计划](../plan.md)回查。
