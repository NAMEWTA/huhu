# 02 Vault 偏好与启动协调

偏好存取分项在 `ac85bc5e284d37a20415d223bd7d267600ae8435` 交付。两个真实 Vault 的相反选择经重开后分别保留，并发创建、外部替换和删除均报告冲突。只读打开从原 Vault 根读取，选择变更和重置被拒绝。旧格式或损坏内容在读取时保留原字节，显式写入使用文件版本校验。测试辅助接受每个 Vault 所需的插件 ID 与显式取值。[原票](../tasks/02-preferences-and-startup-reconcile.md)

Linux 定向运行 `pnpm exec vitest run packages/kernel/test/plugin-preferences.test.ts`，15 项通过。Lead 已核对真实读写路径与该次原始日志。实际清单提供以后接入启动协调、旧启停入口替换与 Engine 用例，届时核对资源执行次数及公开工具状态。[回执与日志](../../../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report03.md)

对照实施基线另找到两处旧样本。CLI 的 SSH 传输旅程在 `apps/cli/test/ssh-client-journey.test.ts` 手写 `builtin.homecli`，Engine 的 `apps/engine/test/engine.test.ts` 断言旧 `builtin.tasks` 路径。K2 与真实启动交接时与已列出的 web-share 一同改用 `seedPluginPreferences` 和 `overrides` 断言。工具开放测试里刻意保留旧字节的拒读样本继续承担 P42 的断言。[原测试盘点](../research.md#5-测试前置假设盘点)

在 `d52828b641798054e45582ef36d0ca54a2544de3`，PluginManager 的启动协调先按清单硬依赖排序，只有已登记、当前允许且实际运行的硬依赖可供父插件使用。已关闭依赖的 apply、订阅和定时器计数保持零，登记顺序互换也成立，显式开启后的并发协调只创建一组资源。四个 Kernel 文件 140 项通过，含 19 项管理器用例。使用独立清单、真实 Vault 偏好与 Cordis 作用域。正式十一项默认值和 Engine 两段协调待 K2。[修正前后的用例与文件](../../../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report08.md)

2026-12-06，提交 `791d7298` 完成两阶段 Engine 协调。十一份内置清单使用已确认的默认值，先注册再按每个 Vault 的选择运行。外部包采用当前信任、只读与硬依赖状态；启动失败保留安装。Lead 逐份复核二十个定向文件，419 项通过，环境跳过项在回执中列明。CLI 传递类型检查通过。03 接手管理投影与按需启用。 [逐项结果](../../../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2d6/report01.md) · [实际清单](01-manifest-default-contract.md)
