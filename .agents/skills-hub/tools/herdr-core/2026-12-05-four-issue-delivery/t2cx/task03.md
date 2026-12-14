# #25 02 的 Vault 偏好存取

本机 t2cx，Lead t2cw。共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery，工作检出 /home/wta/projects/huhu。核对 [topic](../topic.md)、[manifest](../manifest.tsv)、[01 部分交接](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/01-manifest-default-contract.md) 与 [02 原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/tasks/02-preferences-and-startup-reconcile.md)。上游已提交的通用选择、期望和八项诊断见 8edc33d4631e62c8af10a0fdc22a87e04ee283a6。

本次仅准备本票不消费 K2 实际矩阵的部分，由你独占 PluginPreferences、其测试和拟定的按 Vault 写入新格式的测试辅助。落实 D01、D03、D04 的真实存取和冲突行为，覆盖文件缺失/损坏/旧格式/并发创建/外部替换/删除/只读 Vault、两个 Vault 的隔离和批量原子写。用真实 VaultFiles 入口和通用三态选择验证。只读检查须读取实际 Vault 根的偏好，旧格式字节保全直到用户显式写入。先核实已有逻辑并复用。不要选择 K2 或提前改动十一项实际清单、启动流程或其他共享文件。真实启动协调和旧入口替换在明确有其直接输入之后一起落地。完成此分项即可回报，不声称 02 全票通过。

同检出不操作 Git、不创建 worktree 或 agent。只用 /home/wta/projects/huhu/temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <相对测试文件> 逐个运行 Vitest，E2E 只写。报告路径 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report03.md。交回代码范围、真实读写与失败后字节证据、命令/日志、剩余项及所需前置。
