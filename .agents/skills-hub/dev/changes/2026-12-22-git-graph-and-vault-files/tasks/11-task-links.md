# B11 修复任务正文的假缺页

[规格](../spec.md) S00、S11 · [来源](../source/feedback.md) image-4.png · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A07](../../2026-12-22-product-perfection-overhaul/tasks/07-tasks-visual-conflict-and-host-drafts.md)、[A12](../../2026-12-22-product-perfection-overhaul/tasks/12-restricted-search-bm25-and-read-models.md)、[A19](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) 和[计划中的交接条件](../plan.md)。无 B 内前置。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

用已存在的深路径复现 compact 默认空 pages。统一 TaskDetail、TaskEditor、compact 和编辑器 host 对目标路径和可见候选的判断，保留 docExt 与离开守卫。

不修改通用知识索引权限。更新任务链接语义、离开守卫及创建文案，核对 `packages/editor/src/rich/compact.tsx` 与声明同步。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[workspace.js](../prototype/workspace.js) 的 taskView、taskLink，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 精确路径、带空格中文、无扩展名、MDX、目录首页、改名后，悬浮、点击及相关资源打开同一个目标，原任务草稿保留。
- [ ] 重名不给错页，加载中或撤权不显示创建。真缺失且可写才允许创建，重复操作不生成多份。
- [ ] 依[验收矩阵](../verification.md) F、P 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

拟新增单测，实施者逐个文件运行 `pnpm exec vitest run plugins/tasks/test/task-links.test.tsx`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '已有笔记在正文和相关资源一致'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#544 固定回执](https://github.com/NAMEWTA/huhu/blob/74ecc96fb53326f855f788594536876f2a55e901/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-544/official-result.json)（2e132a5）真实 Linux B11 原已有笔记正文/相关资源一致且回原任务、另原真缺失明确 md 引用经确认新建与取消无写的两条真实旅程均过。重名、MDX/无扩展/目录首页/改名、加载中与撤权不创建和重复创建去重等原矩阵及独立宿主还待最终同 SHA 实证。 [本票证据](../evidences/11-task-links.md)由[计划](../plan.md)回查。
