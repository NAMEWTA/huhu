# B02 从提交选文件和比较父版本

[规格](../spec.md) S00、S02 · [来源](../source/feedback.md) image.png、image-2.png · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A22](../../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) 和[计划中的交接条件](../plan.md)。[B01 进入项目提交图并浏览拓扑](01-graph-navigation.md)。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

沿 A22 ReviewDiff 与统一算法，补确认父提交的 commit/file 契约、改名双端校验、选中与比较。共享读取器和 HomeCLI 适配一次切换。

沿用第一父默认值，补直接父参数校验和文件归属校验。覆盖 HomeCLI、浅克隆和受限路径，更新比较基线说明。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[history.js](../prototype/history.js) 的 commitPane、diffView，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 双父选第二父后，文件清单、增删行数、差异基线一致。根提交与新增用空树，改名可见两端。图只读阶段比较前后 Git 和文件摘要相同。
- [ ] 快速换文件、受限旧名、浅克隆父缺失、超限与二进制不出现假删除。键盘返回到原文件行和图节点。
- [ ] 依[验收矩阵](../verification.md) G、D、P 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run plugins/versioning/test/repo.test.ts`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/workflows/versioning-ux11.spec.ts -g '提交切父与文件差异'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#487 固定回执](https://github.com/NAMEWTA/huhu/blob/6605bea89fe9cb8077099cb308ce518dfd486424/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-487/receipt.json)（5ebc8c5）实际 Linux 的 U14 双父切文件、根/改名/二进制与只读指纹回查以及独立 Web 窄栏差异各 1/1；[#538 Linux 固定回执](https://github.com/NAMEWTA/huhu/blob/91c5fcebd7e50e75301176658e932a8846f02e74/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-538/a22-linux-r5-original-nine-groups.json) 与 [#538 Windows 固定回执](https://github.com/NAMEWTA/huhu/blob/cd8e997be895e518f457e2a2119ea8feb6a87bc6/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-538/a22-windows-r5-original-nine-groups.json)（d2587ff）中同名两条原旅程也均实际通过。仍须在最终同 SHA 补原 HomeCLI、父缺失/浅检出、超限、快速换项及键盘焦点等完整范围，不以历史局部通过勾验本票。 [本票证据](../evidences/02-commit-diff.md)由[计划](../plan.md)回查。
