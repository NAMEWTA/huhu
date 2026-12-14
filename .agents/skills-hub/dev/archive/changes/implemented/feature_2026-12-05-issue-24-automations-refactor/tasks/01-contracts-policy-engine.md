# 01 区分同源计划，统一字段策略与写入契约

父项为 [Huhu #24 · 重构 Automations 通用定时插件](../source/issue-24.md)。[管理类型](../spec.md#管理类型与生命周期) · [写入契约](../spec.md#字段策略与写入) · [D04](../decisions.md#d04-字段级策略引擎与锁定一致性)

**直接依赖**　无。

**交付**　以同一 Tasks 来源的默认扫描与用户提醒为样本，调用者只看共同契约就能展示、预览并判断哪些字段/操作可用。此票交付纯策略、DTO 和正反例，供注册表、存储、时钟和工作台复用。

**写入边界**　负责 `packages/contracts/src/automation-plan.ts` 的新契约及导出、新的 `plugins/automations/src/engine/policy.ts`、对应单测与样本。旧来源接口在 D14 的整合分支上留到消费者切完，07 负责删除。本票没有生产动作或执行权。[基线契约](../../../../../../../../packages/contracts/src/automation-plan.ts) · [既有契约测试](../../../../../../../../packages/contracts/test/automation-plan.test.ts)

## 实施要点

- 定型 `ActionDefinition / BuiltinPlanDefinition / Plan / Occurrence / Effect`，以及通用动作目录、字段描述、对象选择器、策略、列表/历史游标和错误数据。区分字段默认值/覆盖、注册来源、用户创建入口、真实主体与 owner。输入使用严格 schema，表达 once/interval/calendar/cron 与领域触发能力，不透出 Vault 密钥或回调。
- `computePolicy(plan, action, definition, principal, availability)` 一次给出开放字段、含原因的固定字段和许可操作。管理类型 × 声明 × 主体权限 × 来源可用性各维独立。所有写操作重新校验，含删除、暂停、恢复、立即运行、恢复默认。内置永不允许用户删除。动作可限制外部调用及提供全固定的只读详情。
- 字段路径逐叶校验，拒绝固定/未知、重叠、错误类型/空值、范围/枚举/步长不符、选到其他 Vault/无权的对象。在不可见字段上返回安全原因，拒绝整包。`expectedRevision`、`intentId` 和字段错误投影供 02 接入事务。此处用规范化主体样本，真实认证接线在 04。

## 验收

- [x] 输入相同 Tasks 来源的两种计划，输出正确管理类型与操作。默认扫描准许频率 15/30/60，提醒准许改时刻，二者固定字段均给出理由。
- [x] 同一请求包含合法频率与非法 owner、未知嵌套键或非法对象时，整包无有效写集，逐字段返回 `fixed / unknown / invalid / out-of-range / not-owned / forbidden` 中适用原因。
- [x] 外部不可执行、仅可读、只读 Vault、插件停用时返回相应操作集合。带敏感信息的固定字段只导出安全引用/摘要。恢复默认只适用于允许覆盖的内置字段。
- [x] 这组契约可表达文本/枚举/对象引用的虚拟第三种动作。增加声明时无需增加动作名分支。

**验证入口**　实施者在仓根分别运行单文件 `pnpm exec vitest run packages/contracts/test/automation-plan.test.ts`、`pnpm exec vitest run plugins/automations/test/plan-policy.test.ts`（后者拟新增），一次一个。真实跨入口写入在 02 验、端到端在 09 由 Lead 验。

[本票实际提交与验收](../evidences/01-contracts-policy-engine.md)
