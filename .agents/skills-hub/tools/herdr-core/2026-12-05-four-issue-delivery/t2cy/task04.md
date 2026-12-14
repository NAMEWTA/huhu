# #21 03 Web 短期会话服务

本机 t2cy，Lead t2cw，主检出 /home/wta/projects/huhu，共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery。#21 01 已于 82cea674dcd6610289c0244a36ea12d57cb128f9 交接；你的 MCP handler/registry 分项已于 5126fdeb28e8ce237a5c763d76d46332766c4a57 提交。依据 [#21 03](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/03-access-keys-and-browser-sessions.md) 允许先行的 Key / 会话后端，落实独立 WebSessions 与单文件定向验证。

从已有 web-invitations / TokenTable 和 D02 原文出发。此分项只管已由唯一 Key 真源验证的有效 Web Key 对应的临时 session、只存令牌哈希、按 Key/监听代次关联、到点主动取消、重登替换和主动退出、撤销 Key / 关闭代次、失败计数按来源地址与全局限制及 Retry-After。用可控时钟、参数化限额和活的 AbortSignal 分别验证两把 Key、三个会话和在途生命周期。阈值与 TTL 的生产默认值是用户待确认的 D02，作为必需的策略参数传入，用小型明确的测试参数验证行为；不把测试参数写成生产默认或用户决定。校验结果/稳定主体来自真实认证边界，设计一处对接 GatewayTokens 的接口，不再设立持久 Key 存储。

本次写 Kernel server 的 WebSessions、必要范围内的直接单测。公开路由/界面、boot、Dispatcher、旧邀请入口及其 E2E 改名按正式接线顺序同批替换，避免中间安装新版时旧入口损坏。请给出实际切换入口和要退出的旧存储对象。Lead 保有 web-assets.ts，t2cz 保有公开配置与 WebListener。仅 runs/unit-one 单文件定向验证，无 Git、E2E 执行、worktree 或新 agent。回执 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report04.md，交回后告知 t2cw。
