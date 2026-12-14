# 复用台账

核验基线与 [Issue 源码固定链接](source/issue-27.md) 相同。分类、调色和草稿完整路径均已有项目实现，所需扩展集中在现有调用方。

| 用途 | 现有实现与采用方式 |
| --- | --- |
| 范围、计数、稳定同级顺序 | 在引擎父优先快照上复用 `folderScope`、`compareTaskOrder` 及现有图索引。列表、图和批选从同一范围派生，守住外部直接依赖的区分。[范围](../../../../../../../plugins/tasks/src/shared/folders.ts) · [图投影](../../../../../../../plugins/tasks/src/ui/graph-scene.ts) |
| 树行与焦点 | 采用工作台资源树的展开与选中层级，保留任务导航、分类菜单的组织动作，核对窄屏抽屉及焦点返回。[FileTree](../../../../../../../packages/ui/src/components/FileTree.tsx) · [TasksNav](../../../../../../../plugins/tasks/src/ui/TasksNav.tsx) · [T3 设计系统](../../../../notes/context/design-system.md) |
| 名称、颜色与标签 | `normalizeTag(s)` 已做 NFC、去首尾空白和前导 #、去重及上限，区分大小写。优先用主题八组 `--tag-N`、`-bg`、`-text`；扩展色从身份色函数派生，由共享主题层生成可读文字、色点及底色。复用同一行/徽标组件。[规范化](../../../../../../../packages/contracts/src/tags.ts) · [主题生成](../../../../../../../packages/ui/src/themes/generate.ts) · [扩展色](../../../../../../../packages/ui/src/themes/identity-palette.ts) |
| 数据写入 | 分类创建、复制和树版本复用 `withWrite`、`prepareWrite` 与 VaultFiles CAS；任务详情复用 `draftToWritable`、`RichEditorPort.flush`、`expectedVersion`、`baseEditHash` 与现有刷新路径。[分类存储](../../../../../../../plugins/tasks/src/engine/folders.ts) · [批操作](../../../../../../../plugins/tasks/src/engine/task-batch.ts) · [任务编辑器](../../../../../../../plugins/tasks/src/ui/TaskEditor.tsx) |
| 宿主和调度 | Tasks 提醒页沿用 #24 来源投影，导航、重新登录及手机壳沿用 #21 的宿主契约；不在 Tasks 新增调度器或浏览器专用业务存储。[#24 工作台票](../feature_2026-12-05-issue-24-automations-refactor/tasks/08-workbench-ui-and-source-views.md) · [#21 H5 票](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/09-deep-links-and-h5.md) |
