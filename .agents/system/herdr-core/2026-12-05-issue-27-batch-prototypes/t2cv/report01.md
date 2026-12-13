# #27 与四项批次实施前独立审查

基线为 `main@b391f0a6993dc616db1ba985c9532411cac8a6f2` 及当前工作区资料。Issue #27 的 Markdown 与 JSON 正文一致，快照无评论。v0.0.3 与基线的 Tasks 目录树哈希一致。现有代码证实优先缺陷的成因：侧栏累计后代未完成数，中央列表只取直属任务，关系图只接收一项分类。实施前资料及四个候选可交付用户走查。下列问题影响相关产品票开工，第一项也影响原型确认范围。

## 规格发现

1. **高 · T2 提醒来源的操作在两个候选中冲突。** #24 08 第 17、24、29 行要求从来源改期、在中心读取同一修订，并把来源操作权限交给 #27 05。#27 原型确认记录第 23 行及 `prototype/views.js:374–384` 只在同一 T2 来源区提供读取和跳转，改期移到中心。现有 `TaskReminderPlans.tsx:81–82,100–112` 按权限提供排期控件和添加提醒。请统一来源区可写操作、脏任务草稿与跳转顺序，并同步两项确认范围，否则照 #27 原型实施会丢失 #24 08 的来源改期路径。见 `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/tasks/08-workbench-ui-and-source-views.md`、`.agents/dev/changes/2026-12-05-issue-27-task-tree-and-detail/prototype-review.md`。

2. **高 · Tasks 草稿的会话失效交接缺少明确产物。** #27 `design.md:21` 将 Web 失效和主动导航接入同一离开处理，T12 的主动路径允许保存并离开。#21 `spec.md:62` 要求确认失效后冻结并停止写入，03 负责 `browser-drafts.ts`，09 只写明消费 #27 05 的草稿身份和离开处理。基线 `apps/desktop/src/web/main.tsx:37–51` 会在失效时卸载工作台，`plugins/tasks/src/ui/TasksModule.tsx:134–140,276–309,706–710` 还有路由、外部打开及模块切换入口。明确 #21 03 提供冻结能力、#27 05 提供差量草稿和编辑基线、#21 09 在卸载前接线。主动跳转走离开选择，失效走冻结和在途回执核对。用仍有未保存正文的 T2 验证失效后零新提交、同 Key 显式恢复、异 Key/Vault 隔离。见 #21 `tasks/03-access-keys-and-browser-sessions.md`、`tasks/09-deep-links-and-h5.md` 及 #27 `tasks/05-inline-detail.md`。

3. **中 · 原型额外限制日期组合。** #27 `prototype/model.js:154–159` 在详细新建和详情保存都拒绝「截止日早于开始日」，走查也将此拒绝列为预期。Issue、T11、`plugins/tasks/src/shared/draft.ts:63–71` 和 `packages/contracts/src/dto/task.ts:83–97` 的现有规则无此限制。照原型实现会改变可保存的任务。用现有规则演示校验，或将该日期限制作为单独待确认的产品决定。

4. **中 · 只读验收需覆盖详情子控件。** T12 要求只读详情里的事件和快捷键零写入。当前 `plugins/tasks/src/ui/TaskDetail.tsx:338–360,436–485` 仍无条件挂载评论编辑器，提交直接调用 `tasks.comments.add`。如果 05 只给新字段加门禁，只读用户仍会触发写请求。保留评论时间线，补只读 Vault 和只读任务的评论及「评论并关闭」零写调用判据。

## 规范与派发发现

**高 · 补明两处共享文件的唯一写者。** #27 02 的直接契约切换会改 `TaskFolderEditor.tsx:46–64` 的颜色输入及 `TasksNav.tsx:119–127` 的颜色读取。#27 03 也写两处，分别清理排序位置及树排序。#27 `plan.md:23` 要求串行交接，但 03 可在 02 完成交接前进入，票据指向的批次写入表未列实际顺序。另按 #27 `design.md:15` 清理能力描述和 #24 `tasks/04-tasks-chain.md:9` 交接 Tasks 注册，两票均会触及 `plugins/tasks/src/engine/index.ts`。派发前逐处指定先写票、交接 SHA 和接手条件，纯逻辑可独立准备。见 #27 `tasks/02-folder-color-allocation.md`、`tasks/03-tree-graph-and-selection.md` 和批次 `program.md:174–186`。

## 已复核的修订与交付边界

- **分类切换与删除已在资料中闭环。** #27 `design.md:9–13`、D5、T09 与 01/02/03 对齐。唯一新文件为 `.huhu/tasks/folder-tree.json`，旧索引原位保全并忽略，仅有旧索引时可重建分类，新文件损坏时报错并保全。原任务 ID 和原直属分类 ID 可读，未知归属在根出现且只计一次，列表、图和批选共用判据。可写任务可显式重分配。真实删除写者在 `plugins/tasks/src/engine/task-deletion.ts:390–416`；02 已纳入该路径，删除及恢复经 `prepareWrite` 原样带游标，删除最高号后仍使用新号。复制在队列及同一事务分配新身份的色号。
- **差量更新已在资料中闭环。** 当前 #27 设计、T11 和 05 确定创建沿用完整输入，更新比较打开基线和规范化后的可写字段，沿用 `expectedVersion` 与 `baseEditHash`。05 明确断言失联分类只改标题成功且保留原 ID，显式选根才发 `null`，Agent 改正文不重写未改执行设置。与 `plugins/tasks/src/engine/service.ts:453–479` 的条件写入一致。
- **批次依赖与确认状态。** 独立复算 32 节点、56 边、15 条跨 Change 边，无环、六个起点、唯一终点 #21 10。#24 08 → #27 05 → #21 09 → #27 06 → #21 10 在双方票据各有交付。#25 05 已交候选、P27 仍待确认，原来 26 票审查保留历史归属。四个入口存在，独立读取的目录指纹、ZIP 摘要及打包资源字节与记录一致。#24 权威记录已将 T2 深链更正为 Lead 的 Chromium 走查。四套原型含 #21 P1/P2 均待用户本人确认，产品实施仍待授权。

**未运行验证**　独立审查只读取文档、Git、源码、依赖图和原型资源。浏览器交互据 Lead 验收记录，本轮未运行浏览器、产品单测、E2E、服务、构建或真实持久化、并发与权限验证。

## Lead 验收

首轮报告已收讫。三项源码与数据契约修订已核对，五项后续发现逐项修订并由[第二次派发](task02.md)复核。首轮原型可从[当时的冻结包](../../../../dev/archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/recovery/huhu-previews-0f8919ef5541.zip)恢复。
