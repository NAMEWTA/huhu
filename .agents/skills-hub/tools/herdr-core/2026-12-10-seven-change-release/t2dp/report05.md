# #24 09 注册与规模夹具交付

t2dp 提交 735755425c175c79aede2637b776874b54e6d114（注册、规模及共用夹具）与 485a38f0f36d8e96de2d286ca8087fed6a402ba1（安装扩展的生命周期及两个中断用例）。仅修改测试、测试夹具和规模脚本。

## 已验证

用 /tmp/huhu-seven-run 12 逐个执行 pnpm exec vitest run。registration-proof.test.ts 1/1、plan-scale.test.ts 小样本 1/1、plan-journal-recovery.test.ts 22/22 通过。内置测试插件通过真实 PluginManager、Dispatcher 和 Vault 注册文本、枚举、对象引用、锁定字段及每对象定义。验证两个对象实例、混合补丁原子拒绝、用户计划预览和创建、调度执行及效果回查。此单测的领域回调由夹具提供。

候选 485a38f0，小样本种子 241209，16 计划、256 条发生、每页 4 条、每场景 3 次。逐页核对全部 256 个全局 ID 和单计划 16 个 ID，覆盖并列时间戳。重开同库后，原待办发生与新到期计划均完成，重复 tick 新增零次效果。冷样本释放 SQLite 页缓存并保留 OS 缓存，暖查询立即重复。每次恢复都从相同数据库副本重开，暖样本先读目录和历史。

| 小样本场景 | 冷 P50 / P95（ms） | 暖 P50 / P95（ms） |
|---|---:|---:|
| 目录首屏 | 2.175 / 2.731 | 2.944 / 3.248 |
| 组合筛选 | 1.739 / 1.920 | 1.943 / 2.599 |
| 全局历史末页 | 0.318 / 0.371 | 0.389 / 0.451 |
| 单计划历史末页 | 0.381 / 0.412 | 0.324 / 0.344 |
| 重开后的恢复 tick | 12.025 / 14.311 | 12.920 / 13.043 |

目录首屏从 plans_directory 读取 5 条候选，最近历史走 occurrences_by_plan。恢复查询的一条分支为 SCAN plans USING INDEX sqlite_autoindex_plans_1，实际访问全部 16 条计划；组合筛选也访问 16 条计划。Lead 已在 485a38f0 干净检出执行全尺寸基准，并接手基于 scanstatus 的索引及恢复查询复核。

JSON 保存环境、SQLite 源码 ID、原始时延、全部场景分位数、EXPLAIN QUERY PLAN、应用解码、SQLite 返回行与扫描循环。耗时采自生产调用。实际扫描计数来自相同源码 ID 且具备 ENABLE_STMT_SCANSTATUS 的 CLI 在私有副本上重放实际绑定 SQL。

[小样本 JSON](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plan-scale-73575542-smoke.json) · [规模日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plan-scale-73575542.log) · [注册日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/registration-proof-73575542.log) · [恢复回归日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plan-journal-regression.log)

## 未运行与待验收

实施者未运行全尺寸基准、E2E、构建或全仓检查。全尺寸入口为 scripts/measure-automation-plans.sh，HUHU_SQLITE_SCAN_CLI 指向主检出的 temp/dev/2026-12-10-seven-release/plan-scale-tools/sqlite3。全尺寸结果与旧版可比基线由 Lead 汇总。

待 Lead 执行 pnpm e2e tests/e2e/workflows/automation-registration.spec.ts --workers=1。三个用例分别覆盖实际安装授权、到期写笔记及停用/恢复/撤权/卸载，以及在笔记受理前和笔记受理后发生确认前中断测试库 Engine。断点用例检查重开同一 Vault 后的发生、原 operationRef、父命令回执与笔记效果。工作台表单和跨入口联验仍归 #24 09 整体验收。
