# B06 在文件树访问根 .agents

[规格](../spec.md) S00、S06 · [来源](../source/feedback.md) 文字要求 .agents/* · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A10](../../2026-12-22-product-perfection-overhaul/tasks/10-engine-vault-and-transport-hardening.md)、[A12](../../2026-12-22-product-perfection-overhaul/tasks/12-restricted-search-bm25-and-read-models.md)、[A19](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) 和[计划中的交接条件](../plan.md)。无 B 内前置。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

限定 vault.list、内核读取和受控文本保存的工作台用途，检查路径及 watcher 边界，再接 filesDeps、OK 树、文本查看与计数。保持打包、工具、普通搜索和同步策略原样。

沿用保护分类，增加按主体的读写与回执测试。同步 `skills/README.md` 的受管技能边界与知识库手册。补内核真实主体用例，不能只测 listDir。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[files.js](../prototype/files.js) 的 treeHtml、notePane，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 在授权库展开到自建 SKILL.md，改文保存，外部修改后重列回读。受管内容可看不可误写。空目录与计数维持真实状态。
- [ ] 构造同前缀、嵌套 .git、.huhu、链接、硬链接、撤权、只读和外部调用，证明拒绝越权且不索引保护内容。
- [ ] 依[验收矩阵](../verification.md) F、P 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run packages/vault/test/list.test.ts`。拟新增 spec，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/knowledge/agents-files.spec.ts -g '受控访问技能目录和编辑自建文本'`。按最新整合位置调整路径并回填本票。

当前仅规划。实施时在本票维护进展，取得结果后写 `evidences/06-agents-tree.md`，由[计划](../plan.md)回查。
