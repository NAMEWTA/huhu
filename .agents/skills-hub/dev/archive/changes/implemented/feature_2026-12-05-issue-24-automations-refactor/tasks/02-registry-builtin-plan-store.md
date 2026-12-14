# 02 按真实插件身份登记动作，幂等确保与更新计划

父项为 [Huhu #24 · 重构 Automations 通用定时插件](../source/issue-24.md)。[注册与停用恢复](../spec.md#动作注册与来源可用性) · [数据库与分页](../design.md#数据库与分页) · [D10](../decisions.md#d10-计划存储位置与旧规则文件)

**直接依赖**　外部清单接 [#25 01](../../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/01-manifest-default-contract.md) 的 `defaultEnabled`。本 Change 消费 [01](01-contracts-policy-engine.md) 的动作/实例/意图/投影 schema、策略矩阵和字段错误样本。跨 Change `boot.ts` 与外部扩展接线等待 [#25 04](../../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/04-external-install-and-trust.md) 完成其插件偏好/外部扩展启动装配交接（纯 Kernel 作用域服务、注册表与 SQLite 存储可先于该交接并行准备）。

**交付**　受信测试插件登记一个动作、一个内置定义和两个对象，可经 PlanService 创建用户计划、查列表或详情、原子改期/恢复默认。停用再启用、定义升级及对象退休均可在真实 Kernel 作用域和新状态库验证。

**写入边界**　唯一负责 Kernel 的 `provideScoped/useService`、外部清单 `PluginManifestSchema.contributes.automationActions` 的解析与安装校验、注册权限表、`ExternalPlugins` 的作用域注册和 Dispatcher 内部动作入口、Automations 注册表/PlanService、SQLite 基础 schema（含只读直开原 Vault 库路径）与 `packages/vault/src/package/package.ts` 对 `.huhu/automations/automations.sqlite*` 的数据包排除契约、计划/意图访问及计划读写 capability 入口。负责计划、意图、发生和效果四张表的建表安排，03 经该 schema 扩展发生/效果查询、唯一索引和领取。不得由两处各自建同名库。基线为 `createHuhuContext` 的全局服务表、`doDisable` 的停用顺序、外部宿主命令桥接、数据包过滤、旧目录及普通文件检查。[Kernel 门面](../../../../../../../../packages/kernel/src/context.ts) · [插件生命周期](../../../../../../../../packages/kernel/src/plugin-manager.ts) · [外部宿主](../../../../../../../../packages/kernel/src/plugins/external.ts) · [数据包排除](../../../../../../../../packages/vault/src/package/package.ts) · [旧目录](../../../../../../../../plugins/automations/src/engine/plans.ts) · [SQLite 入口](https://github.com/NAMEWTA/huhu/blob/c38e8c9443a3d79f3da9ec7da5ef9b243beccef8/plugins/automations/src/engine/periodic-occurrences.ts)

## 实施要点

- 02 是 `packages/contracts/src/plugin-manifest.ts` 中新增 `contributes.automationActions` 的唯一写者，接 #25 01 的 `defaultEnabled` 字段。安装时绑定同 owner 的 `commandDescriptors`，检查动作前缀、重复声明、阶段、命令输入输出与读写范围。更新 `packages/kernel/src/permissions.ts` 的 `automations.register` 为可授予、无业务能力的注册权限。01 仅提供动作领域 schema。
- `ExternalPlugins.entry(info).apply(ctx, api)` 在 `useService("automations.host", …)` 中注册。Kernel 把真实 Vault、插件、作用域代次、动作阶段与命令修订绑定成句柄。实现宿主内部 `Dispatcher.callAutomationAction` 对受信 `plugin:<id>` 与精确父命令的准入。由 Dispatcher 正常创建上下文并进入已注册命令 handler。复用子步骤的当前授权与输出校验，在初始调用、子调用和结束时复查句柄。停用、撤权、卸载、换代均释放句柄与在途调用。生产链、幂等键、读阶段及快照规则见[设计](../design.md#外部扩展命令如何进入调度)。
- 02 首次交付可安装的测试扩展 `tests/fixtures/automation-action/extension/{huhu-plugin.json,main.mjs}` 和受控领域回执夹具 `tests/fixtures/automation-action/receipts.ts`（拟建）。回执夹具位于扩展包外，可按 operationRef 记录是否受理和次数。交接时记录提交 SHA、清单版本与扩展包内容指纹。03 读同一版本，09 接手扩展集成用例。
- 外部写命令按[父回执判定](../design.md#外部写命令的恢复)校验宿主绑定。普通 Dispatcher 调用保持现行恢复规则。预检与核对只准 Engine 读子步骤，扩展自身直接 I/O 的无副作用属于受信作者契约。
- D10 已确认的 `<vault.root>/.huhu/automations/automations.sqlite` 只接收新格式。可写连接核对 `journal_mode=DELETE`。只读 Vault 从原根目录定位主库，保持正常只读锁。仅缺库返回空视图。对需要恢复的热日志、不可读或损坏的库、异常 WAL 格式给出可见诊断。禁止在只读路径上建伴随文件、恢复日志、使用 `immutable=1` 或打开 scratch 库。在 `packages/vault/src/package/package.ts` `localState` 中排除 `.huhu/automations/automations.sqlite` 及 `-wal`/`-shm`/`-journal` 伴随文件（供 `#21 08` 复用）。内置实例使用作用域＋对象＋定义的唯一键，计划分别保存定义快照、用户覆盖与暂停意图。升级时保留合法覆盖，失效覆盖阻止执行，恢复默认删去覆盖。用户创建只能得到 user。删除/退休不连带删除历史。
- 确保、代用户创建、更新和生命周期操作通过 01 守卫。在同一事务里核实修订和身份、去重意图、写入/回读。重放相同已成功意图须先识别原回执，避免因原成功已增修订误报冲突。list/read 返回含原因的字段投影，使用可筛选分页的计划索引。可信来源和外部网关均无直写 configure。
- #25 产出真实生命周期及 `plugins.list` 后对照八个共享 reasonCode。计划侧统一 `blocked / plugin-disabled`，详情透传诊断，恢复时保留覆盖。D10 的本机存储与导出排除决定已签收。01–03 在整合分支仅装配无生产动作的核心，原消费者继续持执行权。

## 验收

- [ ] 走真实安装/授权/启用入口加载含 `automationActions` 的外部包。由 PlanService 通过绑定命令进入真实 Dispatcher 与扩展子进程，预检和核对中的写子步骤均被 Engine 拒绝，受控领域状态、文件哨兵和投递计数保持原值，写命令只执行获准的声明依赖，领域效果可查。拒绝未声明命令、把写命令指定为预检/核对、撤销授权后的调用和失效句柄。正反顺序启用，停用、卸载、重启后校验注册数量与历史。只读 Vault 核对 Host 零启动。
- [ ] 将同一包与受控领域回执交给 03 接入真实时钟，09 从新 Vault 安装到点执行，随后重启并对原 `operationRef` 走只读 `inspect`。02 独立验证无记录/匹配 paused 可按原键进入，遗留 accepted、unknown 或 invalid-output 不再进入 handler，已完成结果可复用。验证 owner、已存在的父操作 ID、输入/修订与子步骤键。定时和重启的组合结果由 09 验收。[09 注册与规模](09-registration-scale-e2e.md)
- [ ] 同对象并发确保和恢复仍是一条，同版本修订稳定。两个对象独立。改变默认后仅未覆盖字段跟进，过期覆盖变“需调整”，恢复默认采用新值，暂停保留。退休对象后仅对应内置实例退出。
- [ ] 两个调用者争用同一预期修订仅一次成功。相同主体/意图请求重传复用原结果，换载荷失败。固定字段混合写、只读、未授权删除与跨对象更新后比较行值、修订、next_at 和历史，均无部分落盘。
- [ ] 在真实 DELETE 库写入可辨认的计划和历史，干净关库，确认主库独存。把目录和库设为对运行账户不可写，从只读 Vault 查到原值。分别验证缺库为空、热日志待恢复与异常 WAL/坏库报错。比较打开前后的目录清单及原文件字节，原目录与 scratch 均无新运行库，零领取和递送。
- [ ] 写事务保持打开、实际 `-journal` 存在时导出，核对 ZIP、清单与另一物理目录的恢复结果均无本机库或伴随文件。额外以带这些本机条目的输入包验证导入过滤，保有业务哨兵。停用来源仍可查看安全快照和历史，重新启用后以新作用域提供回调。

**验证入口**　实施者以 `pnpm exec vitest run plugins/automations/test/registry-plan-store.test.ts`（拟新增，使用临时库）与 `pnpm exec vitest run packages/kernel/test/plugin-manager.test.ts` 分别验证，经单文件串行运行。交回实际入口与测试插件。生产时钟切换从 04 开始。
