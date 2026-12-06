# #24 05 Mail 账户同步与定时草稿

04 主启动和 Tasks 交接 3b3ee097d3b32faa6652952db27ee438a464f905。#21 08 的 OAuth、文件流和目录已在 8ebd48cad7e4f28ce520ccb894a73b8d6d62c1b4 固化，Lead 核了 16 份日志共 223 项通过；公开 Host 对 OAuth 的接线归 Lead。现在独占 Mail Engine、领域定向测试、Mail 的旧同步入口，完成 tasks/05-mail-chain.md 全票。沿真实 PlanRuntime 作用域注册来源、每账号内置实例和受治理的单次草稿，冻结真实用户确认版本、窗口和收件人。提交通知及 Outbox 三态按已有实物对账，结果未知不重发，逐个收件人留下明确回执。删除本票旧来源和 L9 读写，保证加入/停用、暂停、重启、重试、只读和失败路径可检查。仅用受控测试收件端与测试账户验证。

如需要变更 Automations engine/index 或 boot 的接线，向 t2d5 和 Lead 给出准确调用签名，由 #24 06 唯一写者串行纳入；请先完成独立的 Mail 模块和正式 apply。既有 08 OAuth 传参保留，和新调度使用同一真实 Mail 服务。可见来源 UI 属 08，不碰 Tasks 详情、共享 automation-center.spec.ts。编写本票独立 Playwright spec（只写不跑）。单测仅经 runs/unit-one 然后依次读日志。无 E2E、构建、类型检查、提交或再派发。report05.md 逐项说明账户、发送前后、选择性 retry、L9 及分别验证和待联验之处。
