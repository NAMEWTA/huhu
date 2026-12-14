# #24 02 D10 本地计划库与管理核心

工作目录为 `/home/wta/projects/huhu`，最后复验时的集成基线为 `0b3cdbda`。本轮沿 `99e66069` 的 D10/D03 用户决定实施，沿用 `1be28307` 作用域注册和夹具。改动留在共享工作目录交 Lead 集成。

## 交付文件

- `plugins/automations/src/engine/plan-database.ts` 持有 Vault 原路径上的单一 SQLite 连接和短事务。初始 schema 覆盖 `plans`、`intents`、`occurrences`、`effects`。可写连接核对 DELETE 模式，只读连接按 SQLite 普通锁读取，检测热回滚日志、WAL、不可读和损坏文件。
- `plugins/automations/src/engine/plan-records.ts` 保存计划、定义快照、用户覆盖、暂停意图和新修订，提供筛选分页、最近发生、历史详情和计划／立即运行共用的成功意图回执。改期和退休同事务取消旧修订下已领取未送的发生。
- `plugins/automations/src/engine/plan-service.ts` 实现管理服务。并发确保按定义／物理 Vault 和执行范围／对象去重。升级保留覆盖，失效覆盖阻止调度，恢复当前默认值保留暂停。CAS、原请求摘要、成功回执和排期在一个事务内核对并提交。
- `plugins/automations/src/engine/plan-management.ts` 提供独立的能力描述符和装配工厂。 `plugins/automations/src/engine/action-registry.ts` 绑定当前来源及定义代次。 `plugins/automations/src/engine/policy.ts` 继续提供字段策略，允许获准的恢复操作清理在新版本已锁定或移除的旧覆盖。
- `packages/vault/src/package/package.ts` 在导出选取、计算条目校验和导入恢复的共同过滤函数排除 SQLite 主库、journal、WAL 和 shm。 `packages/vault/test/package.test.ts` 用打开中的真实 DELETE 写事务检查 ZIP、清单和物理恢复目录。 `plugins/automations/test/registry-plan-store.test.ts` 通过真实 Cordis、Kernel Dispatcher、Vault 和 SQLite 验证管理链。
- `packages/vault/src/paths.ts` 集中定义主库及三种伴随文件路径，数据包和手动暂存共用路径判断。 `plugins/versioning/src/engine/repo.ts` 给新仓库默认 `.gitignore` 加入四个根路径规则，并在 `VaultGit.stage` 过滤直接选择及父目录批量选择。 `plugins/versioning/test/repo.test.ts` 和 `plugins/versioning/test/sync.test.ts` 分别查验真实 Git 索引和远端／第二 Vault。

## 接口交接

1. **04 和后续消费者。** 在新的 Automations 装配入口先静态声明 `Object.values(planManagementDescriptors)`，再调用 `applyPlanManagement(ctx, api, options)`。现有 `automations.plans.list/read/readOccurrence` 由切换任务替换，工厂需和旧目录能力分开注册。工厂返回 `PlanService` 并随插件作用域关闭连接。传入工作台时区、插件投影 `sourceReason`、可用连接清单以及调用方可操作能力的实时授权 `callerGrants`。
2. **真实来源。** 使用 `api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, ...)`，先登记 action 和 builtin definition，再按 `ensureBuiltin(definitionId, object)`／`retireBuiltin(definitionId, object)` 管理自己的内置对象。两方法返回 `PlanRef`，不存在可退休对象时返回 `null`。用户计划以已认证的 Dispatcher 上下文调用 `automations.plans.createUser`，草稿只提交动作、目标、排期、参数、启停意图与 UUID 意图键。来源对象从所注册的动作和经验证的目标推导，设备或连接归属由宿主的 `userOwner` 策略决定。来源专用命令的代用户授权接线由消费方提供真实上下文。
3. **03。** 使用工厂返回的 `plans.database.read(fn)`／`write(fn)` 及 `plan-records.ts` 的 `getPlan`、`readIntent`、`saveIntent`。回调同步且接收同一个 `node:sqlite` 数据库，领取／推进排期应在同一个 `write` 内。 `next_at` 存 UTC，`next_at_ms` 是按宿主毫秒时钟向上取整的到期索引；领取前用 `getPlan`、`resolvePlanConfiguration`、当前 action 作用域和 owner 再核对。意图结果支持 `completed` 计划摘要及 `admitted` 发生，共用稳定主体名下的意图键空间。历史单条详情现在可读，发生状态推进、领取、手动发生、恢复与历史分页由 03 接入。
4. **资料复用。** 沿用项目 `clock.ts`、croner、`policy.ts`、作用域、SQLite 普通文件检查及包过滤。核对了固定 Orca 源的到期处理，跨槽调度留给 03。 [Orca 固定来源](https://github.com/stablyai/orca/blob/272f5641458f6f26b3ea95e154dda1f0f550b61/src/main/automations/automation-trigger-runs.ts#L53-L98) · [SQLite 文件头](https://www.sqlite.org/fileformat.html#file_format_version_numbers) · [SQLite 回滚锁](https://www.sqlite.org/lockingv3.html#dealing_with_hot_journals)

## 核验

逐文件经 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one` 执行。

| 传入的测试文件 | 通过 | 原始日志 |
| --- | ---: | --- |
| `plugins/automations/test/registry-plan-store.test.ts` | 5 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_registry-plan-store.test.ts.1796512540219334304.log) |
| `packages/vault/test/package.test.ts` | 20 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_vault_test_package.test.ts.1796512538110862959.log) |
| `plugins/automations/test/plan-policy.test.ts` | 17 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-policy.test.ts.1796512097440275443.log) |
| `plugins/automations/test/action-registry.test.ts` | 2 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_action-registry.test.ts.1796512168675852083.log) |
| `plugins/versioning/test/repo.test.ts` | 5 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_versioning_test_repo.test.ts.1796512506109548113.log) |
| `plugins/versioning/test/sync.test.ts` | 22 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_versioning_test_sync.test.ts.1796512520636336252.log) |

新仓库用原生 `git add -A` 验证默认忽略，已有仓库用自定义 `.gitignore` 验证 Huhu 对文件和目录的手动暂存。同目录相近名称与 `scripts.json` 可正常暂存。自动同步用自定义 `.gitignore` 和真实远端验证现有白名单，远端及另一个 Vault 收到 `scripts.json`。 [同步白名单](../../../../../../plugins/versioning/src/engine/sync.ts#L78) · [Git 路径排除语义](https://git-scm.com/docs/gitglossary) · [Git 忽略规则](https://git-scm.com/docs/gitignore)

## 待集成与验证

- 测试插件使用固定扩展夹具的动作声明，安装包的原件与指纹沿用 02 前半报告。生产外部插件的安装授权、精确父命令、子步骤执行和父回执恢复随 #25 交接联验。 `plugins/automations/src/engine/index.ts` 的装配锁留给 #25。生产时钟与旧消费者切换交 03／04／07。
- E2E、构建、打包、类型检查和全量套件留给集成验收。六个定向文件退出码均为 0。动作注册回归使用 #25 补齐的 Notes 硬依赖激活夹具。共享分支的 `791d7298` 已纳入自动同步回归用例，其余上述工程改动留在当前工作区。
