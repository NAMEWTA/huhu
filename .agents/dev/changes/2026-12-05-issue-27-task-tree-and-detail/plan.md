# #27 实施计划

先统一源自树的读取范围，修复最优先的「计数对、列表少」问题，再交付创建与编辑。分类颜色在另一条无前置路径准备。六票均有可独立核对的产物。[规格](spec.md) · [架构](design.md) · [确认原型](prototype-review.md) · [批次](../2026-12-05-program-issues-21-24-25/program.md)

| 票 | 直接依赖 | 验收映射 |
| --- | --- | --- |
| [01 统一分类范围与任务投影](tasks/01-subtree-scope.md) | 无 | T01–T03 |
| [02 在 Vault 内稳定分配分类颜色](tasks/02-folder-color-allocation.md) | 无 | T08、T09 |
| [03 从分类树浏览、看图与批选](tasks/03-tree-graph-and-selection.md) | 01、02；树与批选原型确认 | T01–T05 |
| [04 辨认卡片归属、一键创建任务与分类](tasks/04-badges-and-create.md) | 02、03；徽标与创建原型确认 | T06–T10 |
| [05 在详情中安全编辑并保留来源提醒](tasks/05-inline-detail.md) | 04、#24 08；详情原型确认 | T11、T12、T13 |
| [06 验证桌面、窄屏与跨 Change 的任务旅程](tasks/06-integrated-acceptance.md) | 05、#21 09 | T01–T13 |

```mermaid
flowchart LR
  T01["01 子树范围"] --> T03["03 分类浏览"]
  T02["02 色号写入"] --> T03
  T02 --> T04["04 卡片与创建"]
  T03 --> T04
  T04 --> T05["05 详情草稿"]
  T05 --> T06["06 整合验收"]
```

**接续点**　01 在 `d9a01b768d39900a8d3eec41c52163010830e805` 验收，02 接手分类树存储和色号契约。用户于 2026-12-06 确认树、卡片及详情原型。03 和 04 已完成实施及定向 Linux Electron 验收。[03 证据](evidences/03-tree-graph-and-selection.md) · [04 证据](evidences/04-badges-and-create.md) [01 证据](evidences/01-subtree-scope.md) 02 先移交 TaskFolderEditor.tsx 和 TasksNav.tsx 的新契约 SHA，03 再接手树导航和排序。02 同一提交的 Tasks 注册文件交 #24 04。05 交出的公共离开处理供 #21 09 的 Tasks 接入。06 将结果移交 #21 10。后续 E2E 在现有 `tasks-layout.spec.ts` 增加「父分类聚合与批选」「分类色号与移动」「直接编辑与未保存返回」等命名用例，由 Lead 串行运行；其余单测和验收方式见各票。产品观察原件留于 `temp/dev/2026-12-05-issue-27-task-tree-and-detail/`。
