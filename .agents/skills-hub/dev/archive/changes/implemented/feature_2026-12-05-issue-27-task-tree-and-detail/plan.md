# #27 实施计划

先统一源自树的读取范围，修复最优先的「计数对、列表少」问题，再交付创建与编辑。分类颜色在另一条无前置路径准备。六票均有可独立核对的产物。[规格](spec.md) · [架构](design.md) · [确认原型](prototype-review.md) · [批次](../process_2026-12-05-program-issues-21-24-25/program.md)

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

**2026-12-07 接续。** 01–04 已验收。[01](evidences/01-subtree-scope.md) · [02](evidences/02-folder-color-allocation.md) · [03](evidences/03-tree-graph-and-selection.md) · [04](evidences/04-badges-and-create.md)。05 接 #24 08，沿 `811a1dc4561e` 完成内联详情及离开保护，将同一 T2 草稿场景交 #21 09，然后由 UX06/UI03 同一写者完成控件与交互采用。06 在七项的统一候选走 `tasks-layout.spec.ts` 的父分类聚合/批选、分类色号/移动及直接编辑/未保存返回。[签收](prototype-review.md) · [批次现状](../process_2026-12-05-program-issues-21-24-25/handoff.md)
