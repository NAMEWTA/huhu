# 03 以同一时钟预览、领取并从三个断点恢复

父项为 [Huhu #24 · 调度语义、数据与切换](../source/issue-24.md#调度语义数据与切换)。[触发契约](../../../../../../../../packages/contracts/src/automation-plan-fields.ts) · [时钟与恢复](../spec.md#时钟与恢复) · [表与索引](../design.md#数据库与分页) · [D05](../decisions.md#d05-时间dst错过窗口与崩溃恢复)

**直接依赖**　[02](02-registry-builtin-plan-store.md) 的同库事务/计划和意图表、带作用域处理器、可查询内置/用户实例及权限守卫。

**交付**　在有已注册测试动作的 Engine 中，无副作用预览与真实领取得到同一时隙，用可重开的 SQLite 验证已登记未送、已送未确认、有回执的恢复。生产动作此时仍由旧机制驱动。

**写入边界**　负责新时钟/PlanScheduler、预览、发生与效果日志、索引、手动运行与恢复/分页，接入 02 的库与策略。复用 croner、`ScheduleGate`、间隔函数与现有 SQLite 唯一领取。向 04 提供在一个消费者交接时启用新执行权的装配点。旧核心最终移除归 07。[纯时钟与预览](../../../../../../../../plugins/automations/src/engine/clock.ts) · [现有排期函数](../../../../../../../../plugins/automations/src/shared/cron.ts) · [全局暂停](../../../../../../../../plugins/automations/src/engine/schedule-gate.ts) · [SQLite 日志](https://github.com/NAMEWTA/huhu/blob/c38e8c9443a3d79f3da9ec7da5ef9b243beccef8/plugins/automations/src/engine/periodic-occurrences.ts)

## 实施要点

- 四种触发共用一个纯时钟，区间以 UTC 纪元边界、日历/cron 以工作台时区计算。预览投影目标、前提、错过策略及最多三次时刻。改时区仅重算未来墙上时刻。用同组输入对照 croner 的 DST 缺口/重叠、跨日和月末，保留账本的月末起始锚点。
- 单一心跳按 owner/next_at 索引取到期小批，事务核对修订、暂停、owner 和动作代次，在唯一 `(planId,revision,slotKey)` 上领取并推进下次时间。`skip / latest-within-grace / bounded-window` 扣除暂停/停用期间。同一计划默认单飞，执行前重查取消，后继冲突按 skip/coalesce 结算，单项异常不阻塞其他计划。
- `claimed` 可复核后送。`dispatched` 和稳定引用必须先于外部调用落盘，恢复时先调三态 `inspect(operationRef)`（`accepted` / `confirmed-not-accepted` / `unknown`）：`accepted` 入账回执；仅当返回 `confirmed-not-accepted` 且动作声明 `redeliver: "idempotent"` 时才可能沿原 `operationRef` 重送。外部持久命令还须满足[父回执判定](../design.md#外部写命令的恢复)；临时查询失败、超时或返回 `unknown`（以及缺少 `inspect` 或不可重送）一律保持“待核实”，零次重送。`acknowledged` 只追踪领域回执。手动意图使用主体/intentId 独立键，真实的下一次点击生成另一次发生。
- 为 SQL 单计划/全局历史、未结恢复和效果回查建立索引。冻结输入引用、摘要及当时时区。保留原始无变化行。分页按时间＋ID 稳定游标，选择最近效果/历史不加载全部记录。09 负责全规模基线。

## 验收

- [ ] 假时钟检查一次性只预览一次、间隔耗时后不漂移、春季缺失和秋季重叠处理正确，同组预览/领取完全对应。切区不改历史。预览不会调用执行端口或写入效果。
- [ ] 宿主离线后分别试三种错过策略，边界时刻与上限可查。暂停后恢复不积攒。双端、重复 tick、换 owner/修订、重叠或单个动作失败均保持每槽一次以及其他计划正常推进。
- [ ] 在三个持久断点各关库重开，核对 occurrenceId、operationRef、领域调用次数、结果和 next_at。含“已送但回执暂不可查/查询超时返回 `unknown`（保持原 ID 且零次重送）”、“领域明确未受理、动作幂等且持久命令准入时沿原键重送”、无 inspect 或不可重送、异步回执重复和 `claimed` 后取消。一个手动意图重传同发生，新点击不同发生，自动排期不变。
- [ ] 目录对运行账户不可写、真实 DELETE 库已干净关闭且只有主文件时，直接查到原计划和发生。缺库返回空视图，需要恢复的热日志或异常库报错。所有只读场景核对文件清单、领取及领域调用次数，零创建、零领取、零递送。恢复可写所有权后再验 SQLite 回滚及三断点恢复。相同时间戳跨页无重漏。

承接 [02 的已安装外部包](02-registry-builtin-plan-store.md) 及 `tests/fixtures/automation-action/receipts.ts` 的交接 SHA 和内容指纹，03 只消费该版本。分别在父命令已记 accepted、领域尚未受理以及领域已受理、发生尚未确认两处中断 Engine。前者即使 inspect 明确未受理也保持待核实，核对后新增执行与领域效果均为零。后者只读关联原领域回执，效果总数为一。在另案中以匹配的 paused 回执证明沿原父 ID 与步骤键恢复。将观察交 [09](09-registration-scale-e2e.md) 做实际安装入口联验。

**验证入口**　实施者在仓根分别运行 [纯时钟与预览用例](../../../../../../../../plugins/automations/test/plan-clock.test.ts) 和 `plugins/automations/test/plan-journal-recovery.test.ts`（恢复用例待实现，一次一文件）。移除旧日志前对照当前 [项目已有有限状态检查范围](../../../../../../../skills/dev-formal-verify-huhu-domains/SKILL.md)，让对应的实际库/暂停检查跟随新入口。模型或单测均不能代替 09 的真实领域验证。
