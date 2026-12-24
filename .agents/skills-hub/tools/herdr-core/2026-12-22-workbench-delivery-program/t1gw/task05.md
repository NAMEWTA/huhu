# t1gw · A12 只读库身份和取消后的健康状态

Windows gpt-6.3-astra Standard xhigh，wt-slot-1 原分支，从 b393e917b6042b9c7dab9ca34b4ded5ef2734da5 接续。先 git status --short --branch、核身份、topic、manifest、根 AGENTS、dev-build、dev-debug、dev-tdd 和 A12 原票。沿用 task04 约束和 task03 验证锁，实测 35 GiB 可用，C/D 42/247 GiB，NTFS 无 inode。禁止再派发、其他检出写入、切分支、合并、推送和重负载。独占本分支 packages/vault/src 和对应单测、apps/engine/src/boot.ts 与 boot-vault.ts、packages/kernel/src/capabilities/health.ts 和对应单测中上述两个问题的必要改动。保持 boot.ts 行数约束，勿改 A13 或任务业务。其它范围先回告。另有固定提交的独立任务审查，不妨碍本单实施。

读 ../t1hd/report06.md 和 ../t1hn/report01.md，先用合成夹具从真实入口复现，给出反例后修复，核对正反、回滚、可恢复、热路径和只读全程不写。S4 只读库打开时根身份传至监听、采集和发布，不能切到不同根，保留稳定链接根。S8 取消重建后，已更新现存文件未持久化要准确告警，区分无写取消、只读、失败、逐项恢复及提前清理。优先复用现有身份和告警。顾问已按升级规则交回。两次修复同一失效仍存在就暂停该项交 Lead，继续独立部分。勿扩展到新能力。

仅单文件定向单测逐个经共享验证锁执行，禁止 E2E、构建或全仓检查。分小提交核对暂存范围及 diff --check。保留首败及所有实跑日志于主检出 temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r5/。唯一回执 D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report05.md，写清提交、依据、实际验证、失败、未验及 Lead 接续项，终端回告路径后停止。