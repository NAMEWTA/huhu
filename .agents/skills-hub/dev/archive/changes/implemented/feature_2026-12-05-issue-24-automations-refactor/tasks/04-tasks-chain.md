# 04 为 Tasks 提醒、跟进和派遣交接执行权

父项为 [Huhu #24 · 重构 Automations 通用定时插件](../source/issue-24.md)。[To Do 提醒](../spec.md#to-do-提醒) · [Tasks 与 homecli](../spec.md#tasks-与-homecli) · [D06 稳定主体](../decisions.md#d06-稳定-web-主体归一化)

**直接依赖**　[03](03-clock-journal-recovery.md) 的可预览统一时钟、带真实恢复相位的发生/效果日志、手动意图键及单消费者交接点。持久归属消费 [#21 01](../../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/01-shared-principal-and-contracts.md) 的共享主体函数。接手 Tasks 注册文件前，先取得 [#27 02](../../feature_2026-12-05-issue-27-task-tree-and-detail/tasks/02-folder-color-allocation.md) 已切换分类描述符的提交 SHA。本票随后才写 plugins/tasks/src/engine/index.ts，保留已切换的输入及分类契约。其余计划逻辑可先准备。

**交付**　在全新 Vault 创建 Task 提醒、登记默认扫描、按用户条件扫描或按模板派遣。能从发生回到唯一的通知、Task 和原生运行。此票首次在整合分支启用生产动作，Tasks 的原执行路径在同一提交交出对应执行权。可见页面由 08 实施。

**写入边界**　负责 Tasks 注册与领域端口、Automations 旧提醒/跟进/扫描接缝、`TaskScanOccurrences` 主体摘要、默认扫描旧标记移除、对应 Engine 装配和测试。homecli 保持只信任 Tasks。06 另管 Tasks 活动观察。07 仅对 `dispatch.ts` 补技术定时用途，在本票之后写。#25 管启动偏好，#21 管 Web 认证和私有/公开 MCP registry 汇总。[旧扫描及模板受理](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/automations/src/engine/task-scan-occurrences.ts) · [Tasks 端口](../../../../../../../../plugins/tasks/src/engine/index.ts) · [homecli 可信边界](../../../../../../../../plugins/homecli/src/engine/dispatch-capabilities.ts)

## 实施要点

- `tasks.default-scan → tasks.dispatch.scan` 每 Vault 一条，固定原扫描条件、指定执行设备和实例键。默认 15 分钟，仅 15/30/60 可选。暂停、手动、恢复默认走策略。错过合并最近一槽，宽限 30 分钟。删除 `default-task-scan.ts` 的 L11 标记与旧 create/restore/delete 特例，不接管旧规则文件。用户条件扫描/模板派遣始终为 user。
- 注册 `tasks.todo.remind` 和 `tasks.followup.dispatch`。用户选择后冻结 Task 引用，执行前检查完成/存在、授权和可派性。提醒复用通知递送检查点，无通知捷径。跟进复用 Tasks 的受理回执。迁入同时移除旧 tick 对这两类的执行与写入，保留其他消费者仍需要的公共递送端口。
- `tasks.dispatch.template` 按 occurrence 冻结模板版本/内容摘要，复用 `createFromRule/acceptRule` 的稳定 taskId、dispatchId、inputRevision/hash，Tasks 检查占用后才进入 `homecli.runs.dispatch`。丢确认先核对原操作。手动/定时均记录计划时间、受理及原生最终结果。输出供 08 的来源投影使用。
- 生产接线统一 `[vaultInstance, ...stablePrincipal(caller, subject)]`，覆盖 PlanService 意图、手动发生、createdBy 和 Tasks 扫描/模板派遣。优先导入 #21 已交付的共享函数。其未先落地时，本票仅按约定签名在 contracts 实现 desktop/cli/mcp/http/plugin 分支，Web 认证和规范化分支由 #21 接入。02/03 核心直接使用传入的规范化主体。网关外部身份每次重验 `taskScanPrincipalCurrent`，工作台沿原授权。不在 #24 新增另一套 registry。[#21 D03](../../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d03)

## 验收

- [ ] 默认扫描反复启动只一条，15 → 30 → 恢复默认有效，删除、改 owner 或混合补丁全拒。用户自建扫描与 Task 提醒在 Tasks 筛选下各自保留管理类型。
- [ ] 提醒到点前完成/删除 Task 分别记原因、零通知。有效 Task 重复领取或丢确认只有一条原通知。跟进过期记错过，重复受理沿原 ID。
- [ ] 模板两个不同时隙得到两份不同 Task，每个时隙反复派发只有一份。记录 Task/dispatch/run 和原生会话归属，忙/停用/确认丢失分别可见。外部绕过 Tasks 调 homecli 被拒。
- [ ] 验证同主体重传与另一主体复用意图键的隔离，撤销外部授权即时生效。#21 Web Key 重登和公开 registry 注销待跨 Change 实际环境联验。
- [ ] 每个迁入动作只由新调度器领取，旧提醒、扫描、跟进入口停止写/领。01–03 的无生产执行阶段在本票结束。中间 UI 缺口留给 08。

**验证入口**　实施者分别运行 `pnpm exec vitest run plugins/tasks/test/automation-task-chain.test.ts`（拟新增）及受影响单文件。编写拟新增 `tests/e2e/workflows/automation-tasks-chain.spec.ts`，交给 Lead 运行用例“完成的 To Do 不提醒”“模板两次发生各建一单，重传沿原任务”“跟进从原受理回读”。实际 UI 往返待 08，实施者只写 E2E。
