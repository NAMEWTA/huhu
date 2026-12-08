# 模块所有权与跨 Change 交接

基线 [a1c0c2a](https://github.com/NAMEWTA/huhu/tree/a1c0c2a82165aeb465ae0be57f70eac5ed48164f)。下列能力名来自 manifest；正式 Bot 目标、分组、原路回报和联合视图均为 #29 所需的新接线。能力已登记只能证明有接入点，不能直接记为产品验收。

| 权威所有者 | 本 Change 如何接入 | 交接时必须能证明 |
|---|---|---|
| Kernel、Engine 与插件中心（#25） | 使用 manifest、能力描述符、Zod 校验、Cordis 作用域、贡献注册与现有授权网关。启停按 Vault 选择，默认关闭；普通读、实际执行及管理分权 | 插件关闭后陈旧 URL 和直接写命令都被拒；另一个 Vault 的工作不受影响。[作者指南](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/skills/huhu-dev/references/builtin-plugins.md) |
| Tasks（含 #27） | `tasks.dispatch*`、`tasks.receipts.consume`、问题与回复承接根 Task、正式委托、回件与最终验收。需增加 Bot target、双方关联和缺失查询；Bot Home 和关系树基于同一权威数据 | A/B 两笔可分别受理、阻塞、撤回、验收。项目内 native worker 不另造 Delivery。个人 Inbox 的速记业务继续由 Inbox 所有。[Tasks 清单](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/plugins/tasks/huhu-plugin.json) |
| Automations（#24） | 所有定点、循环、检查、巡看、记忆整理、事件触发和计划运行归统一模块。Bot 页只是计划摘要和管理入口。群目标引用 group/thread/member；模板带入的计划先暂停 | 主工作台可查看、编辑、暂停、恢复、删除；时区、休眠补触发和重复 occurrence 只产生一份有效投递；退组再跑有拒绝记录。[Automations 清单](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/plugins/automations/huhu-plugin.json) |
| HomeCLI / HC（#28） | `homecli.runs.dispatch/inspect/answer/stop`、项目树、工作区/diff 与跳转由 HomeCLI 提供，HC 管真正的终端和项目协作。跨项目/主机的工作与证据经该端口关联 | 选定目标主机，交付、追问、停止、收报告、重开证据有真实回执。没有本轮绑定的内部成员只在原项目上下文显示。Pi RPC 普通管道，Personal 不嵌套 PTY。[HomeCLI 清单](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/plugins/homecli/huhu-plugin.json) |
| Notes / Knowledge / Memory | Bot 内人格和记忆入口与用户资产相连。知识取用通过 `knowledge.context.get`、`knowledge.cite`，长期提议、修订、遗忘和时间线经 `memory.*`。Bot 私人记忆映射 scope，保存来源、版本与撤回依据 | A 的私有记忆不可被 B 的检索泄露；一次整理可查变动并按版本撤回；用户后续手改不能被旧撤回覆盖。[Notes 清单](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/plugins/notes/huhu-plugin.json) |
| Web/H5、核心 UI（#21 及核心 UI Change） | 共享 Workbench 主从布局、鉴权、主题、控件、移动导航、按能力渲染与深链。手机连接同一 Engine。远端主机与手机作为读端的权限分别识别 | 关页继续、抢答、无权限深链和返回焦点可复验。需登录、只读、远端组限制各有原因。[核心 UI 规格](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/.agents/dev/changes/2026-12-07-core-ui-plugin-contract/spec.md) |
| 渠道、账号、分享与远端宿主 | 已有的来源/连接使用其服务，基线没有等价接线的由任务 09 实现或协调责任模块补齐。渠道 Adapter 与 AI Harness Adapter 是不同接口。传递来源身份和回报地址；通过原提供者校验连接、撤销与回执 | 对照表每种渠道、团队/手机分享与远端能力均要有实际回路或明确有责缺口；缺服务或凭据不能产生“已送达”状态。 |

#29 独立于[七成员父编排](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/.agents/dev/changes/2026-12-05-program-issues-21-24-25/program.md)。按前序归档条件启动后核验共享文件的写者、交付 SHA 和能力签名。独立的 [#30 性能计划](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/.agents/dev/changes/2026-12-08-whole-system-performance/coordination.md) 使用自己的基线；未来 #29 的运行量不计入它已有的样本。#29 在自己的发行候选上复验关闭页面后常驻成本、列表分页以及多 Bot 并发的功能完整性。
