# B01 进入项目提交图并浏览拓扑

[规格](../spec.md) S00、S01 · [来源](../source/feedback.md) 图与插件入口，image.png · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A03](../../2026-12-22-product-perfection-overhaul/tasks/03-shared-ui-primitives-and-css-baseline.md)、[A20](../../2026-12-22-product-perfection-overhaul/tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md)、[A22](../../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) 和[计划中的交接条件](../plan.md)。无 B 内前置。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

复用 A03 迁出的 git.history 和共享 CommitGraph，沿用 A20 的 HomeCLI 设备边界，在 A22 拆分后的 Git 页实施。交付按 OID 选择、分支过滤、拓扑续页和可点击右栏，收回原先独占图子页的布局。

复用读层和行模型，B03 才接写入。同步 Git/文件历史入口及深链说明，保留 HomeCLI 选中、列宽和只读测试。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[history.js](../prototype/history.js) 的 gitRows、gitView，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 从无目标的新窗口打开已初始化库，图在首屏，390px 下也先显示工作区行。点击或键盘选合并点后右栏显示作者、完整提交与父列表，回图保留位置。
- [ ] 跨 1000/1001 条与三父合并无断边或伪连线。强制刷新、换库、无仓、浅克隆、分离 HEAD 与 HomeCLI 切设备不串读。
- [ ] 依[验收矩阵](../verification.md) G、P、U 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run packages/ui/test/commit-graph-selection.test.tsx`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/workflows/versioning-ux11.spec.ts -g '项目图首屏与跨页合并'`。按最新整合位置调整路径并回填本票。

当前仅规划。实施时在本票维护进展，取得结果后写 `evidences/01-graph-navigation.md`，由[计划](../plan.md)回查。
