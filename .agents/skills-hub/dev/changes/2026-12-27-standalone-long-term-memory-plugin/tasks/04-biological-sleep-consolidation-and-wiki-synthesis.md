# 04 生物睡眠三层巩固、Wiki 蒸馏与 30 天归档回滚

直接依赖为 [C3.03](../../2026-12-27-standalone-long-term-memory-plugin/tasks/03-alma-formation-pipeline-via-homecli-ai.md)。

经 automations 调度。数据库事务与 Markdown 落盘分阶段，持久记录 run_id、文件前后版本及发布进度。中断后核对同批文件再恢复，外部编辑冲突停止并提示，不静默覆盖。

拟新增定向入口 `pnpm exec vitest run plugins/memory/test/sleep.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-4每日三层生物睡眠巩固主题-wiki-蒸馏与-30-天可回滚软归档) · [design.md](../design.md#memorydb-核心-schema)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `electron/memory-sleep-service.ts`、`server-go/internal/memories/sleep.go`（PM-508、Commit `733986e44`）
交付：实现每日三层漏斗生物睡眠巩固引擎、主题 Wiki 自动蒸馏（`.huhu/memory/wiki/<slug>.md`）、PM-508 原子替换与 30 天软归档一键恢复，并通过 `plugins/automations` 注册统一排期（零私有业务定时器）。
边界：独占写入 `plugins/memory/src/engine/{sleep-engine,cauchy-cluster,wiki-distill,automations-plans}.ts` 及对应单测。
当前代码指针：
- 已有：`plugins/automations/src/engine/plan-service.ts`（统一计划注册入口）（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`plugins/memory/src/engine/{sleep-engine,cauchy-cluster,wiki-distill,automations-plans}.ts`

## 实施要点
- **Layer 1（纯规则，0 AI 成本）**：
  - Unicode NFC + 空白归一 + `temporalDuplicateIdentity`（同文不同日期锚点隔离），按 `pickSurvivorScore`（`permanent +1,000,000 > scoped +100,000 > importance*1000 > accessCount > recency`）保留幸存者；
  - 归档已过 `expires_at_ms` 或创建超 30 天且 `access_count == 0` 的 `temporary` 记忆。
- **Layer 2（精确 Cauchy-Schwarz 聚类，0 AI 成本）**：
  - 按 `namespace` 与 `source_kind` 严格隔离；
  - 预归一化 + 四段后缀范数检查点（`1/4, 1/2, 3/4`）做零假阴性精确剪枝，每 64 节点让出事件循环；
  - Union-Find 聚类；超 `50` 人巨簇执行 Kruskal 风格按边权降序贪心拆分为 `<= 50` 子簇全交 L3（Hub Defense，抵御各向异性雪崩）；
  - 含 `temporary` 或 `originAnchors` 的簇交 L3 审时间（Temporal Mediation）；其余簇仅对与更高分幸存者直接满足 `>= 0.95` 的近邻执行 `nearDuplicates` 自动归档；
  - 无向量模式下自动退化为词法高重合度（`words-rank`）候选聚簇送 L3。
- **Layer 3（经 `homecli.ai` 集群综合 + Wiki 蒸馏）**：
  - 每批 20 条，输出 `KEEP / DELETE / SYNTHESIZE`；强制“零信息丢失与簇不归零”不变量（试图删空全簇无替代则拒收）；
  - **PM-508 原子替换铁律**：先算齐所有新综合记忆向量并在单 SQLite 事务内写入全部新行（继承 `max(accessCount)`、全簇 `originAnchors` 并集、加 `sleep-merged` 标签），全部成功后再将旧行软归档进 `memory_archive`；任一步失败全量回滚、旧记忆零损失；
  - 对高频聚合主题通过 `wiki-distill.ts` 生成/更新 `.huhu/memory/wiki/<slug>.md`（保留来源记忆 ID 追溯与更新时间）；
  - 支持 Dry-Run 预览、`AbortSignal` 中止、开机自愈僵尸 `running` 记录、同日连败 3 次退避、以及按单条 `archive_id` 或整次 `sleep_run_id` 无损恢复。
- **统一排期（`automations-plans.ts`）**：通过 `plugins/automations` 注册每日 `03:00` 睡眠计划与后台增量提取计划，绝对不私建 `setInterval`。

## 验收
- [ ] L1 测试：同文不同 `originAnchors` 均被保留；超过 30 天零访问的 `temporary` 记忆被归档进 `memory_archive`。
- [ ] L2 测试：Cauchy-Schwarz 剪枝结果与全量精确余弦矩阵 100% 零假阴性一致；80 条高底噪各向异性巨簇被 Hub Defense 拆分为 `<= 50` 子簇；链式传递 `A~B=0.96, B~C=0.96, A~C=0.80` 仅吸收直接近邻而不误杀 C。
- [ ] PM-508 回归：模拟 L3 写入第 2 条综合记忆时抛异常，验证全部新行回滚且原簇旧记忆 100% 留在 `memories` 表中未归档。
- [ ] Dry-Run 预览零数据库写入；实跑成功后产出主题 Wiki 页并可通过 `restoreByRunId` 完整回滚原记忆；`oxlint` 无私建定时器违规。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/memory/test/cauchy-cluster.test.ts`、`plugins/memory/test/sleep-engine.test.ts`、`plugins/memory/test/wiki-distill.test.ts`。
