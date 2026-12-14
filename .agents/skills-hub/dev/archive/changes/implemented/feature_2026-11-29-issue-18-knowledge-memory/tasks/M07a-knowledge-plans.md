# M7a 知识计划与有界模型调用

Notes 通过 `periodicPlanSourceService("notes")` 注册提取、整理、Wiki、索引动作，Automations 补来源列表与标题映射。新增 manual 发生：暂停时可手动执行一次。来源变化先持久记录 dirty，再唤醒 Automations。实现 `knowledge.jobs.list/read/run/cancel`。从邮件传输抽出公共端点与传输，分别构造 completion 和 embeddings 请求，补 token 限额、阶段 deadline、调用与重试预算、finish_reason/usage 处理、严格 schema 与截断拒绝。

- 规格定位：§11.2、§11.3、§16.1 jobs、§20 M7a。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：Automations 来源、手动发生与有界模型适配器。直接依赖：[M4 统一读与手动记忆](M04-unified-read-memory.md)。
- 对应验收：A41、A42、A50、A71、K05（blocked 状态部分）。跨入口最终签收归 M11。

## 实施入口

[automation-plan.ts](../../../../../../../../packages/contracts/src/automation-plan.ts) · [index.ts](../../../../../../../../plugins/automations/src/engine/index.ts) · [periodic-plans.ts](../../../../../../../../plugins/automations/src/engine/periodic-plans.ts) · [PlanDirectory.tsx](../../../../../../../../plugins/automations/src/ui/PlanDirectory.tsx) · [ai-transport.ts](../../../../../../../../plugins/mail/src/engine/ai-transport.ts) · [index.ts](../../../../../../../../plugins/notes/src/engine/index.ts)

## 验收

- [x] 知识计划在自动化中心可查看、改期、暂停、删除，与 Notes 使用同一 planId/revision。暂停后“立即整理”只产生一条 manual 发生，同 intent key 返回同一回执，计划保持暂停。
- [x] 删除计划后重启不自建；丢失 wake 后只追补已启用的计划。Automations 停用时显式读写照常，`knowledge.jobs.run` 返回 `blocked:scheduler-unavailable`；模型未配置显示 `blocked:model-unconfigured`。
- [x] 适配器对截断、finish_reason 异常、超 token、schema 不符、重定向、超大响应分别拒绝，不把“JSON 能解析”当成功。取消沿发生传到正在进行的请求。
- [x] 运行中暂停、删除计划或切换 Vault 都释放资源。Notes 没有私有 timer，也没有第二个任务中心。

[本票验收报告](../evidences/M07a-knowledge-plans.md)
