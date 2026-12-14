# 07 移除旧读写与调度核心，补强私设时钟门禁

父项为 [Huhu #24 · 重构 Automations 通用定时插件](../source/issue-24.md)。[零兼容切换](../spec.md#零兼容切换及门禁) · [D07](../decisions.md#d07-lint-scheduling-门禁补强) · [D14](../decisions.md#d14-整合分支与中间不可运行点)

**直接依赖**　[04](04-tasks-chain.md) 的 Tasks 交权与 L11 删除。[05](05-mail-chain.md) 的 Mail 调用点/L9 删除。[06](06-remaining-consumers.md) 的其余来源撤权及 L4/L6–L8/L10 删除。

**交付**　整合分支的所有业务调度已归唯一 PlanScheduler。删除旧 schema、端口、领取循环和过时测试/说明，私设周期的新写法在仓内门禁中有可区分的正反例。此票验 Engine 和静态边界，08 并行负责工作台旧 UI，二者完成后才有可部署候选。

**写入边界**　负责无人消费的旧核心/契约与公共装配清理、实体种类和后端索引/测试、仓内门禁脚本与样例。04–06 已迁入的域逻辑归原票，08 独占所有可见组件、来源 UI 及其旧分支。不同票若需改同一装配或 kinds 文件，由 Lead 在已交权的顺序串行整合。[原清单](../decisions.md#d02-单一调度核心与存储收敛) · [旧规则种类](../../../../../../../../packages/contracts/src/kinds/index.ts) · [Vault 语义仓库](../../../../../../../../packages/vault/src/semantic/repository.ts)

## 核销旧入口

| 旧入口 | 实施与复核 |
| --- | --- |
| L1 `PeriodicPlanSource.defaults?`、L2 `legacy?`、L3 `Store.imported`、L5 `readLegacyOccurrence` | 本票删除旧声明、读取器、过时测试及 SQLite／逐文件回读路径。对外只保留一个当前计划协议。 |
| L4 `importSources/importSource/importReady` | 本票删除 core 和目录调用。检查 05 的 Mail、06 的 Notes Wiki 都已改用受信新服务，实际 `wiki.compile` 使用已确保的 Wiki 实例和 `runNow`。 |
| L6 `terminal.envRefs`、L7 `hasLegacyTerminalEnvironment/legacyEnvironment`、L8 `replacingLegacy/terminalActivation(run, legacy)` | 核对 06 的 contracts/Engine。08 删除 RuleEditor、RuleDraftDialog、RuleDetails、PlanDirectory 等旧形态，09 在集成候选再查 L7。保留动作审批与环境引用，经 06 交接的 `homecliTerminal` 调用 HC。旧保护服务随 #28 移除。 |
| L9 Mail `readLegacy`、L10 Versioning `legacy(config)`、L11 `default-task-scan` 标记/tombstone | 分别核对 05、06、04 的实现、清单引用及对应旧测试。Ledger 的 `legacyOffsetRecordIds` 是冲销字段，不计入 11 项。 |

- 删除 `PERIODIC_PLANS_SERVICE / PeriodicPlanSource / PeriodicPlanControl / periodicPlanSourceService / PeriodicPlanSpec`、旧规则 Scheduler、独立周期/提醒/观察/跟进/专注存储与 tick、旧来源名单、目录与写入分派、专用写能力/低层 configure 及已失效的旧说明。已接受的 Tasks／Mail 结果仍在领域模块可查。
- 注销 `automation-rule` 种类，同步处理 `kinds/common.ts`、Vault 语义仓库、旧前端查询失效映射等调用方。共用 UI 客户端映射的修改与 08 定界，07 负责失效协议、08 负责视图。用隔离临时 Vault 放置旧格式项目文件与旧状态样本，检查应用可打开，旧项不被导入/执行，文件字节原样。用户实现说明列出需重建的规则、周期、提醒、观察、跟进、专注及如何从 Tasks 运行/Mail 发件记录找到原已受理结果。
- `no-private-periodic-timer` 建立同模块函数/同类 `this.method` 调用图，识别箭头或函数表达式回调直接/间接回到排队方法。保留现有 `setInterval` 和标识符自排队检查。例集包含直接箭头、间接同类/同模块回调（违规）、一次性 timeout（合法）、带 `-- 用途` 的技术恢复（合法）。跨模块动态调用写明静态边界。
- `monitors.ts` 的业务采样已由 06 迁走，不给它豁免。`tasks/dispatch.ts` 的原派遣恢复补技术用途，复核 homecli 回执/等待豁免。Safe 自动锁定、Tasks 午夜刷新、Versioning 防抖与结果邮件递送保持技术/领域职责。[门禁](../../../../../../../../scripts/lint-scheduling.mjs) · [现有样例入口](../../../../../../../../scripts/check-lint-rules.mjs)

## 验收

- [ ] 对照 L1–L11 逐点查生产、调用、测试和文档，在 07 范围内消除引用。L7 的 UI 尾项由 08 完成后对照。业务定时没有旧入口继续持执行权。
- [ ] 隔离旧 Vault 打开成功，旧规则/发生均未生成投递，原文件摘要一致，Task/草稿/收支与领域回执可读。新计划能按新格式创建，关闭重开仅查新库。
- [ ] 门禁正反例逐项给出应报/应放与实际命中，防止漏查函数表达式或误报一次性回调。保留 dispatch、homecli 的技术豁免与唯一核心心跳。

**验证入口**　实施者只运行定向单测，例如 `pnpm exec vitest run packages/vault/test/vault-index.test.ts`，并维护上述规则样例。Lead 在候选上单独运行 `node scripts/check-lint-rules.mjs` 与相关 lint。整合后从干净 Vault 和含旧文件的隔离 Vault 验收，禁止删除使用者文件。
