# B08 标签按需上浮并精简工具栏

[规格](../spec.md) S00、S08 · [来源](../source/feedback.md) image-3.png、image-5.png · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A18](../../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md)、[A19](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) 和[计划中的交接条件](../plan.md)。无 B 内前置。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

在 NoteExplorer、TagFilter、ResourceTree 和 OK 宿主命令边界移除文件树全部展开。复用 toolbar-expandable 的单面板行为和 A18 控件，不删完整标签视图。

更新文件树快捷操作和标签说明。B07 未落地时先验证已有精确标签，组合场景在整合后验证。档案的独立调用保留。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[files.js](../prototype/files.js) 的 filesView、tags，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 初始不占高度，点击弹出，精确选择、清除、完整视图及长列表滚动可达。Esc、再次触发、外点、触摸和降动效结果一致。
- [ ] 折叠、定位、逐层打开、星标、日记、档案、模板与导入仍能用。与显示过滤叠加时递归统计和下限不虚增。
- [ ] 依[验收矩阵](../verification.md) F、U 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run plugins/notes/test/explorer-deps.test.ts`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/knowledge/explorer-keyboard.spec.ts -g '标签浮层与保留的树操作'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#487 固定回执](https://github.com/NAMEWTA/huhu/blob/6605bea89fe9cb8077099cb308ce518dfd486424/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-487/receipt.json)（5ebc8c5）真实 Linux 桌面 B08 原标签/树入口 1/1，验证不占首屏、真实纵向滚动、键盘与触控、焦点回归、递归标签计数和只逐层读取已打开目录。仍缺最终同 SHA 的完整保留工具动作、显示规则叠加、降动效与独立宿主细项复验。 [本票证据](../evidences/08-tree-tools.md)由[计划](../plan.md)回查。
