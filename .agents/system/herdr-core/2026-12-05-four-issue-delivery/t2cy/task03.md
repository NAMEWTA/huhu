# #21 04 共用 MCP HTTP handler 与监听代次

本机 t2cy，Lead t2cw。共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery，工作检出 /home/wta/projects/huhu。#24 01 已收到第二份回执，Lead 接手 policy-fields.ts 的可选 JSON 字段编译修正和验证。请转到 [#21 04](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md) 明确可独立准备的 handler 与 registry，不占用 #24 当前交接文件。

按 [#21 设计](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/design.md) 提取 `createMcpHttpHandler({sessions, admit})` 供两监听共用，私有回环使用真实旧入口及既有的授权边界。新增或复用 `McpRegistries` 以独立登记和注销活动监听代次。考虑实际恢复存储与配额的所有权、只关闭对应代次、真实会话活性以及外部工具枚举。使用已有 Kernel 单测夹具从正常入口验证私有流程和两监听的登记/注销。#21 01 已合入 82cea674dcd6610289c0244a36ea12d57cb128f9。

限此分项的 packages/kernel/src/server 下实现、必要包导出与定向单测。实际公开监听装配、GatewayTokens/WebSessions、boot、Dispatcher、原型界面及生产 Tasks 扫描不在本次写入范围。记录下一写者接线须传什么。每次只经 runs/unit-one 跑一个实际受影响 Vitest 文件。E2E 不运行、不操作 Git、不创建其他会话或检出。报告 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report03.md，交回后通知 t2cw。
