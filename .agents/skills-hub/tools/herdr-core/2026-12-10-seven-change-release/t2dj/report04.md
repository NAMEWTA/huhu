# task04 执行回执

状态为 done，待 Lead 验收。执行者 t2dj，Lead t2dd。检出 seven-ui，分支 batch/seven-periodic-retirement。父提交 fac478cf，提交 5821a5ef03bc9d83951cbfe7abda6e874eca06bb。工作树干净，无推送。

## 已退役的读写与装配

| 清单 | 实际结果 |
| --- | --- |
| L1、L2 | 删除 PeriodicPlanSource 及 defaults、legacy 扩展，连同 Spec、Control、来源服务名和配置入口。删去只由模拟目录测试实现的 PlanDirectory 契约。 |
| L3 | 删除含 imported 的旧 JSON Store、载入、写入及周期注册。 |
| L4 | 删除 importSources、importSource、importReady。Automations 的 apply、心跳、时区与开关回调、停机和旧目录读写均已卸下 PeriodicPlans。Notes Wiki 走知识任务模块的 registerBuiltin、ensureBuiltin、runNow。 |
| L5 | 删除 periodic-occurrences.sqlite 的读写服务与逐文件 readLegacyOccurrence；删除旧目录测试。Notes 恢复不再读取、重写旧周期 JSON 或清除旧发生目录；包选择仍按路径排除旧发生目录，避免打包历史活动内容。 |
| L6 | terminal.envRefs 仍为受保护终端规则的拒绝与清理输入。 |
| L7 | hasLegacyTerminalEnvironment、legacyEnvironment 仍参与受保护终端的状态判断和展示。 |
| L8 | replacingLegacy 与 terminalActivation 的已有终端运行对账继续使用。L6–L8、automation-rule kind、受保护终端 Scheduler 按派发边界保留，后续由 #28 对接。 |
| L9 | Mail 生产端无旧 readLegacy。领域发件、草稿与原受理结果未改。 |
| L10 | Versioning 生产端无旧 legacy(config)。Ledger 的 legacyOffsetRecordIds 是冲销业务字段。 |
| L11 | Tasks 无 default-task-scan 生产入口，仍有显式构造旧 marker 的反证测试。 |

核对 apps、packages、plugins 和 tests 的符号使用，PeriodicPlanSource/Control/Spec、PeriodicPlans、旧服务常量和 readLegacyOccurrence 已清零。统一计划读写仍经 PlanService、PlanScheduler；现有外部动作注册、插件生命周期和执行权保持原接线。

## 已交 08 的事件契约

计划、发生和效果表共用连接级 SQLite 临时触发器。事务内按 kind/id 去重；COMMIT 成功后，对当前物理 Vault 且 owner.vaultId 相符的行发 entity.changed。数据库格式和版本没有变化。本次未改 09 所有的索引与 tick 选行。

| kind | id | 其他字段 |
| --- | --- | --- |
| automation-plan | planId | planId、sourcePlugin、op=updated |
| automation-occurrence | occurrenceId | planId、sourcePlugin、op=updated；领域效果修改同样使该发生失效 |

两类消息只提示重读。工作台经 plans.list/read/history/readOccurrence 获取授权投影；来源激活等纯注册态变化依已有 plugin.stateChanged。插件订阅只接收本来源的通知，外部来源还需当前 automations.register 授权。私有桌面及公开 Web 流沿用凭据校验，公开流在发送和重放时核对 Automations 可用状态及原有知识授权。事件不携带目标、参数、效果正文。已向 t2df 与 t2dd 提交 SHA 和契约。

## 定向验证

以下均用 /tmp/huhu-seven-run 12 pnpm exec vitest run，每次一个文件，共 32 项通过。

| 文件 | 通过 | 结果 |
| --- | ---: | --- |
| apps/engine/test/automation-periodic-retirement.test.ts | 1 | 真实 Engine 打开、重开含 JSON、逐文件发生和旧 SQLite 样本的临时 Vault；三份文件逐字节相同。查询旧计划/发生为空，旧计划历史为空。新提醒运行后留下可读取的 Task 与通知效果。两个真实桌面 WS 收到相同计划及发生身份，CLI 凭据连接被拒。 |
| plugins/automations/test/registry-plan-store.test.ts | 8 | 桌面和 Web 身份订阅并回读同一修订与效果；同事务发生和效果只通知一次，回滚、幂等重放及无变化更新无事件。其他来源插件未收到通知。 |
| packages/kernel/test/public-workbench.test.ts | 5 | 两个真实 Web 会话接收同一投影提示；停用后实时流不再投递，旧序列重放要求重新同步。 |
| plugins/automations/test/action-registry.test.ts | 2 | 外部动作登记正常；权限撤销后停止通知，不能伪造计划事件。 |
| packages/contracts/test/automation-plan.test.ts | 16 | 当前协议及受保护规则/任务活动契约通过。 |

日志位于 /tmp/t2dj04-{retirement-final,registry-final,public,external,contracts}.log。git diff --check 通过。

## 交接与未运行验证

- boot.ts 基线已在本机监听就绪后执行 external reconcile、exposure.initialize，再释放 schedulingReady；本票无独立 boot 提交或 SHA₂。#21 新宿主装配、外部真实进程与重启顺序应在集成候选验收。
- 在本票基线仍有旧 plans.summary 和 submit 的受保护 rule 分支。已向 08 指明旧调用方及 7e7911f1 的新中心投影，query.ts 与 SSH MonitorDashboard 归 t2df。按 Lead 最新安排，有界首页摘要与 AW6 留待新派发。
- 本票未跑全仓类型检查、lint/门禁脚本、全量单测、E2E、构建、打包；未对旧 Mail、Ledger 数据做整合端到端验收。Lead 在整合候选负责这些验证。此次没有改可见 UI 或用户 Vault。
