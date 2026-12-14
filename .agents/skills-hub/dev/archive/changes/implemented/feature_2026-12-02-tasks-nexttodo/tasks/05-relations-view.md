# 05　在文件夹列表和关系图中调整先后

在文件夹看依赖轨道，切到图连两个点，回详情检查同一条关系。

| 实施约定 | 内容 |
| --- | --- |
| 规格 | S2 的夹内次序、S3。[行为契约](../spec.md) · [产品决定](../decisions.md) |
| 直接前置 | [03](03-task-dependencies.md) |
| 复刻依据 | [固定提交与复用台账](../reuse.md) · [界面映射](../design.md) |
| 原型位置 | 网站改版文件夹内的列表/关系图。[已确认的 v2 入口](../prototype/index.html) · [走查与确认范围](../prototype-review.md) |

拥有夹内拓扑列表、轨道、图节点和连线交互。复用上游 railLayout、scene、reduce 和分层布局，沿用 03 的增删边与冲突错误。关系图沿用上游 `@xyflow/react` 与 `elkjs`（worker），仅打开关系图时按需加载（[B8](../../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b8)）。

### 可观察验收

1. 串行、分叉汇合、跨夹、过密布局对照原件。图隐藏冗余线，详情可逐一查看显式关联。
2. 两点加边、取消、确认移除及详情操作得到同一结果。成环显示涉及任务，原图不变。
3. 宽屏横排、窄屏纵排，选中有可辨高亮。显隐完成项和键盘替代入口可操作。

### 接手位置与验证

[TaskViews.tsx](../../../../../../../../plugins/tasks/src/ui/TaskViews.tsx) · [tasks.css](../../../../../../../../plugins/tasks/src/ui/tasks.css)

实施者可从 `pnpm exec vitest run plugins/tasks/test/ui-shared.test.ts` 开始，按行为缺口补定向用例，一次只运行一个文件。Lead 的实际 E2E 入口为 [tasks-layout.spec.ts](../../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts)，场景「分类轨道与关系图共用依赖」为拟增或修订的用例名。相关布局落地前核对具体原型确认范围。真实结果回填 [同名报告](../evidences/05-relations-view.md)。
