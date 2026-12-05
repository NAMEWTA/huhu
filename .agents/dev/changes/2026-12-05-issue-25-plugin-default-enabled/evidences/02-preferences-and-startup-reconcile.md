# 02 Vault 偏好与启动协调

偏好存取分项在 `ac85bc5e284d37a20415d223bd7d267600ae8435` 交付。两个真实 Vault 的相反选择经重开后分别保留，并发创建、外部替换和删除均报告冲突。只读打开从原 Vault 根读取，选择变更和重置被拒绝。旧格式或损坏内容在读取时保留原字节，显式写入使用文件版本校验。测试辅助接受每个 Vault 所需的插件 ID 与显式取值。[原票](../tasks/02-preferences-and-startup-reconcile.md)

Linux 定向运行 `pnpm exec vitest run packages/kernel/test/plugin-preferences.test.ts`，15 项通过。Lead 已核对真实读写路径与该次原始日志。实际清单提供以后接入启动协调、旧启停入口替换与 Engine 用例，届时核对资源执行次数及公开工具状态。[回执与日志](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report03.md)
