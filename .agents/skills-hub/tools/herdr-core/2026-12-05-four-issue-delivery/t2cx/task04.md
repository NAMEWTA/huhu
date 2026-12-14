# #21 06 服务端模块凭据的存取

本机 t2cx，Lead t2cw。共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery，工作检出 /home/wta/projects/huhu。依据 [#21 06](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/06-server-credentials-and-linux-release.md) 可独立准备的 LocalCredentialProtection 读、建、删部分。D05 的根初始化和 serve 启动策略待用户确认，本次只处理已经安全提供现有根文件的情况。

从实际接口、已有目录和桌面/测试 provider 出发，实现已有根文件下的 ServerCredentialProtection，包括 owner、路径和权限检查、HKDF 与 GCM 包裹、并发创建、失败原子性、重开与撤销。在 apps/engine/src/server-credential-protection.ts 及对应独立的 Engine 定向单测交付。按实际公共接口验证后保全既有根和其他模块数据，用临时 Vault/状态路径。CLI 命令、包配置、boot 与默认初始化选择由后续票接手。不得写出测试秘密到日志。遵照原票与模块凭据接口，避免新增与发行或 GUI 无关的配置。

不操作 Git 或另开 agent/worktree。复用全局串行 runs/unit-one 逐次运行一份定向测试，E2E 只写。本次交回契约实现和剩余上游条件至 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report04.md，通知 t2cw。
