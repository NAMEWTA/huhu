# B03 在图和右栏暂存并提交

[规格](../spec.md) S00、S03 · [来源](../source/feedback.md) 图与 VS Code 工作区 · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A22](../../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) 和[计划中的交接条件](../plan.md)。[B01 进入项目提交图并浏览拓扑](01-graph-navigation.md)、[B02 从提交选文件和比较父版本](02-commit-diff.md)。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

连接 GitPage 工作区和 changesPane。补 status 的一致基线与 engine/index.ts 的工作台写前复核，沿用 sync.exclusive 与 A22 多行提交、放弃确认。

不改变同步策略。核对插件 manifest、工具场景、说明字段、锁和原行为回归。参考 `plugins/versioning/test/repo.test.ts` 的真实 index 夹具。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[history.js](../prototype/history.js) 的 changesPane、工作区行，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 同一文件部分暂存再改，两个分组比较方向各自正确。取消暂存不丢文件，逐项与整组动作一致，多行信息只提交确认过的集合。
- [ ] 确认后外部替换同名同状态的 index 内容时拒写并保留消息，冲突和只读禁写。提交成功后只刷新一次对应结果。
- [ ] 依[验收矩阵](../verification.md) W、D、P 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run plugins/versioning/test/workbench-motion.test.tsx`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/workflows/versioning-ux11.spec.ts -g '部分暂存和提交基线漂移'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#538 Linux 固定回执](https://github.com/NAMEWTA/huhu/blob/91c5fcebd7e50e75301176658e932a8846f02e74/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-538/a22-linux-r5-original-nine-groups.json)、[#538 Windows 固定回执](https://github.com/NAMEWTA/huhu/blob/cd8e997be895e518f457e2a2119ea8feb6a87bc6/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-538/a22-windows-r5-original-nine-groups.json)（d2587ff）的原部分暂存/重新暂存差异旅程两宿均过，但同一原基线漂移题（声明行 498）两宿仍红；[#544 固定回执](https://github.com/NAMEWTA/huhu/blob/74ecc96fb53326f855f788594536876f2a55e901/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-544/official-result.json)（2e132a5）真实 Linux 的整组暂存、取消、提交及独立放弃未暂存旅程均过，保留已暂存内容、晚到保存及邻项。最新原基线漂移整题尚需同 SHA 重跑，且 Windows 旧提交失败、外部索引变化、确认消息及只读冲突和刷新回执的完整门仍未签。 [本票证据](../evidences/03-working-tree.md)由[计划](../plan.md)回查。
