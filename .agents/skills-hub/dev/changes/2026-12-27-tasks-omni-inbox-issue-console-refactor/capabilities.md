# C4 任务能力与调用方对照

[行为规格](spec.md) · [实施计划](plan.md) · [领域切换](tasks/05-workbench-deeplink-badges-channels-and-cli-surface.md) · [总计划](../2026-12-27-huhu-next-architecture-program/plan.md)

对照 `1b0c84e2c` 的 `plugins/tasks/huhu-plugin.json` 中 `contributes.capabilities`，以下 65 个名称均省略 `tasks.` 前缀。表格用于核对替换前的行为。新接口在同一批次换入，删除旧定义和调用，禁止转发别名、旧格式读取和双写。能力声明数量与用户能发现或调用的工具数量分开计算。

| 票与入口 | 项数 | 现有能力后缀 | 要保留或明确替换的行为 |
| --- | --- | --- | --- |
| 05 · GitHub 适配 | 11 | `github.source.create`、`github.source.retire`、`github.question.allow`、`github.events.accept`、`github.events.read`、`github.deliveries.allow`、`github.deliveries.claim`、`github.deliveries.confirm`、`github.deliveries.read`、`github.deliveries.verify`、`github.deliveries.pendingVerification` | 来源创建与停用、答复许可、事件受理与读取、投递授权及核实。保持事件、评论和回执标识，重复和迟到回声只生效一次。 |
| 05 · 邮件适配 | 2 | `mail.deliveries.submit`、`mail.deliveries.read` | 保留发送和读取，明确授权，提交后断线用原意图查状态。插件不可用时可读已有回执。 |
| 01、04 · 依赖图 | 4 | `dependencies.graph`、`dependencies.reachable`、`dependencies.add`、`dependencies.remove` | 编辑边、查询可达、拒绝自依赖和环、回读推导到期日。 |
| 01、04 · 分类与批量 | 15 | `folders.list`、`folders.create`、`folders.update`、`folders.move`、`folders.copy`、`folders.deletePreview`、`folders.delete`、`batch.setStatus`、`batch.move`、`batch.reorder`、`batch.chain`、`batch.delete`、`deletions.list`、`deletions.resume`、`delete` | 保留复制、移动、排序、串联、删除预览、按对象确认和中断恢复。删除前检查引用与运行任务。 |
| 01、04 · 编辑器 | 4 | `picker`、`drafts.read`、`drafts.write`、`comments.add` | 保留选择、逐对象草稿、讨论追加、重开和并发修订冲突反馈。 |
| 02、03、04 · 派发和答复 | 19 | `runs`、`dispatch`、`dispatch.read`、`dispatch.list`、`dispatch.summaries`、`dispatch.retry`、`dispatch.recent`、`dispatch.directory`、`dispatch.targets`、`dispatch.resources`、`dispatch.cancel`、`dispatch.stop`、`dispatch.stop.read`、`receipts.consume`、`questions.list`、`reply`、`reply.read`、`supplement`、`supplement.read` | 映射四级目标、资源、历史、停止、重试、提问与追加。核对回执和轮次，断线不换键，停用仍能看历史。 |
| 02、03、05 · 外来事件 | 3 | `agent.create`、`mcp.authorize`、`automation.receipt` | 保留来源授权、原事件去重、自动化回执与权限收回。Agent 不能将任务置为完成。 |
| 03、05 · 注意事项 | 1 | `attention` | 移除旧声明。收件、导航角标、深链和首页共读一个查询结果，未回答问题保持可见。 |
| 01、04 · 任务记录 | 6 | `list`、`read`、`create`、`update`、`duplicate`、`setStatus` | 保留创建、查询、编辑、复制与人工完成。确认或撤销都产生一次关联事件。 |

## 两个已有渠道如何交接

1. 01 在清除旧代码前锁定 `plugins/tasks/test/{github-fixture,github-delivery-verification.test,persistence-http.test}.ts` 中的回归输入。03 给出来源、事件、动作、授权和回执契约。04 将 `TaskRunDeliveries.tsx` 的读取、核实、查看原讨论与错误恢复装配到时间线。05 完成渠道切换。01–05 在同一整合差异中交付。
2. GitHub 适配优先沿用 `scripts/github-task-{connector,delivery,delivery-proof}.mjs` 的来源循环和证明处理，转到受控本机渠道命令。旧 `github-sources.ts`、`result-delivery.ts` 的库内来源授权、事件去重、领取及核实由独立的引擎适配文件承接，拟放 `apps/engine/src/task-channels/{github,github-delivery}.ts`。在启动与停库处登记和解除，调用 `tasks.hub`，不将渠道管理开放给 Agent。保持来源、仓库、Issue、获准作者和交付标识的校验。切库、停用、撤权立即阻止后续写入。
3. 邮件动作接回 `plugins/mail` 的已授权账户，区分草稿、发送和已知回执。任务只保留关联与可回读结果。核对新描述符、处理器、插件可选依赖、CLI、脚本、入口、技能与离线手册同批更新。测试仅用临时库和假渠道，不连接真实邮箱或远端仓库。
4. 定向用例覆盖重复事件、来源退役、未授权答复、异步核实、回声先到、提交成功但响应丢失、换库后回执隔离。现有测试行为随适配器移动，拟增 `apps/engine/test/task-channels.test.ts`。涉及公开入口才由 Lead 选择 `tests/e2e/workflows/github-task-connector.spec.ts` 的 TW4 或 TW5 对应假服务用例。禁止实际发评论或触发工作流。
