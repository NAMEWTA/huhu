# B05 在原编辑器比较当前文件

[规格](../spec.md) S00、S05 · [来源](../source/feedback.md) image-1.png、image-2.png · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A06](../../2026-12-22-product-perfection-overhaul/tasks/06-notes-inline-find-plaintext-and-editor-fixes.md)、[A19](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md)、[A22](../../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) 和[计划中的交接条件](../plan.md)。[B02 从提交选文件和比较父版本](02-commit-diff.md)。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

NoteInspector 和 A19 DocumentSession 适配版本时间线，区分工作台 Git 历史、受控历史和当前编辑事务。复用 B02 精确文件读取和差异组件，不直接导入另一插件 UI。

文档只取当前文档，不写入 Git，A22 有权恢复的范围不变。更新文档详情、快照、恢复说明及三视图回归。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[files.js](../prototype/files.js) 的 filesView、compare，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 打开已改未保存的笔记，各模式对照历史与当前文稿。时间线只含当前文件，改名可追，返回原选区、滚动、草稿、撤销栈保持。
- [ ] 无仓库仍有检查点。丢权、切文档、晚到读和并发新输入没有旧内容闪回。恢复只走 A22 并验证版本和遗忘墓碑。
- [ ] 依[验收矩阵](../verification.md) D、P、U 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

拟新增单测，实施者逐个文件运行 `pnpm exec vitest run plugins/notes/test/note-timeline.test.tsx`。拟新增 spec，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/knowledge/note-timeline.spec.ts -g '文档详情原位比较草稿与提交'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#532 固定回执](https://github.com/NAMEWTA/huhu/blob/d7e9cd8b38f8f6ac6f29a880222c53b53de8d418/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-532/a19-b05-real-five-journeys.json)（c0b86639）真实 Linux Electron 中当前笔记详情富文本/源码/阅读三条原旅程 3/3，检验改名历史、原稿/焦点、编辑模式草稿和撤销及不写 Git；阅读模式为已保存稿比较，实际对照对象是 Git 提交。仍缺无 Git 库在原文档详情直接比较 HUHU 检查点的真实入口、切文档/撤权/晚到读以及依 A22 恢复和遗忘墓碑的最终同 SHA 两宿回执。 [本票证据](../evidences/05-note-timeline.md)由[计划](../plan.md)回查。
