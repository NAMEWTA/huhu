# B14 修正数据与存储四个分区

[规格](../spec.md) S00、S14 · [来源](../source/feedback.md) image-9.png · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A10](../../2026-12-22-product-perfection-overhaul/tasks/10-engine-vault-and-transport-hardening.md)、[A16](../../2026-12-22-product-perfection-overhaul/tasks/16-css-architecture-cleanup-and-outer-scroll.md)、[A22](../../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) 和[计划中的交接条件](../plan.md)。无 B 内前置。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

检查 StoragePage、CrossfadeSwitch、settings.css 和 A16 后的存储样式。用包含块实测解释窄列成因，落实内容宽度与网格，排除全局覆盖。

不变更存储真源、导入排除表或确认策略。更新四页图解和统计定义。逐状态测隐藏到显示后的有效宽度。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[workspace.js](../prototype/workspace.js) 的 settingsView、storage，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 四页来回切换，宽屏两卡利用全宽且第三块跨列，窄屏单列，焦点和长中文不截断。核对统计口径、预览和待处理列表。
- [ ] 重建、取消、清除确认、失败重试、导入拒同名、导出与提示开关重开回读。滚动只在预期区域。
- [ ] 依[验收矩阵](../verification.md) U、P 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

拟新增单测，实施者逐个文件运行 `pnpm exec vitest run packages/workbench/test/storage-layout.test.tsx`。拟新增 spec，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/workflows/storage-layout.spec.ts -g '四个存储分区重排与回读'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#487 固定回执](https://github.com/NAMEWTA/huhu/blob/6605bea89fe9cb8077099cb308ce518dfd486424/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-487/receipt.json)（5ebc8c5）实际 Linux 的四分区重排与回读原真实入口 1/1（过渡后包含块、宽窄卡片布局、焦点、索引区及原文件保持），不是业务全项。仍缺最终同 SHA 的四页完整切换、重建/取消/失败重试、导入拒同名、导出/提示开关重开与真实操作读回。 [本票证据](../evidences/14-storage-layout.md)由[计划](../plan.md)回查。
