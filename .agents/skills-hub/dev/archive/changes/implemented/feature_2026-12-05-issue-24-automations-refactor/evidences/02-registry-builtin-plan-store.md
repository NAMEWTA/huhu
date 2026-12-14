# 02 作用域服务、动作登记与扩展清单

提交 `1be283079e0ccffa370c592e56f0314a7cde7d47`。Kernel 借助 Cordis 将注册绑定到提供者和消费者的真实插件身份、Vault、授权和 fiber 代次。动作清单须声明归属本包的阶段命令，预检和核对限于读命令。停止任一方均会取消调用并解除注册。五个定向文件共 56 项通过。Lead 在集成检出复跑三个新文件共 17 项，并逐包通过 Contracts、Kernel 和 Automations 类型检查。[原票](../tasks/02-registry-builtin-plan-store.md) · [作用域和清单回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cx/report05.md) · [作用域复验](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-c7da7bc8-scoped-services.test.ts.log) · [动作登记复验](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-c7da7bc8-action-registry.test.ts.log) · [清单复验](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-c7da7bc8-automation-action-manifest.test.ts.log)

03 和 09 共用 `automation-fixture@1.0.0`。按安装入口的相对路径、零字节与文件内容算法复算，提交的扩展包指纹为 `1.0.0:dab550c5a32cce4b3d72e60b8bb8835b538cc7029bbc7efa990a04c15d4f8351`。这是统一仓库格式之后的字节。测试扩展可被真实安装检查入口识别，实际安装至子进程、Dispatcher 阶段授权、计划事务、重启后的发生与受理回执仍待联验。持久权威来源需 D10 决定，外部装配需 #25 04 交接。

## 2026-12-06 D10 计划库与管理核心

独立装配通过真实 Kernel Dispatcher 及 scoped service 创建、更新、暂停、恢复、退休和查询计划。测试观察到同对象并发确保只产生一条计划，并发改期只有一个修订成功。定义升级保留用户覆盖和暂停，失效覆盖阻止排期。恢复当前默认值后保留暂停。相同 Web Key 重新连接和关库重开后复用原成功意图，换主体独立，换载荷报冲突。

已实测原只读 Vault 从正常关闭的 DELETE 主库读取计划和历史。真实热日志保全，恢复写权限后由 SQLite 回滚。WAL、不可读及损坏文件各有诊断。数据包在持有真实回滚日志时导出，ZIP、清单和恢复目录保留业务哨兵，排除主库和伴随文件。

四个定向文件共 44 项通过。生产装配、外部安装联验及 03 的领取和恢复待集成。 [实施回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d5/report01.md) · [registry-plan-store.test.ts](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_registry-plan-store.test.ts.1796512278891678661.log) · [package.test.ts](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_vault_test_package.test.ts.1796512080628309810.log) · [plan-policy.test.ts](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-policy.test.ts.1796512097440275443.log) · [action-registry.test.ts](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_action-registry.test.ts.1796512168675852083.log)

已补齐 Git 排除。新仓库的默认忽略规则和 Huhu 的手动暂存均排除同一 SQLite 主库与三种伴随文件。真实仓库通过原生批量添加及 Huhu 文件／父目录暂存验证，名称相近的其他文件可以暂存。真实同步测试保留自定义忽略规则，向远端推送并从另一 Vault 拉取时排除了本机库，保留同目录的业务定义。此次复验的四个定向文件共 52 项通过。 [实施回执与日志](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d5/report01.md)
