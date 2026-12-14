# #25 04 只读 Vault 回退临时运行目录时发现外部包

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2d2`
- task — `task03.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d2/task03.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d2/report03.md`
- 业务验收报告 — [04 外部安装与信任](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/04-external-install-and-trust.md) 由 Lead 更新
- 执行结果 — `done`

## 成果与运行指针

- Engine 构造 `ExternalPlugins` 时传 Vault 根目录，外部安装记录、授权、信任、包和数据使用原 Vault 的 `.huhu`。构造参数 `stateDir` 仍可显式选择独立的外部安装存放目录。生产的临时 `vault.stateDir` 继续供运行状态使用。外部 Host 在建立数据目录和创建进程前调用同一个 Vault 断写守卫。 [boot.ts 第 685 行](../../../../../../apps/engine/src/boot.ts#L685) · [external.ts 第 117 行](../../../../../../packages/kernel/src/plugins/external.ts#L117) · [Host 第 524 行](../../../../../../packages/kernel/src/plugins/external.ts#L524)
- 按补充派工，将必需的 `vault.files.assertWritable` 接入插件管理注册。工作台启停在运行态、连带启停、本机信任和偏好变动前拒绝，只读下已停用条目的停用请求也返回 `READ_ONLY_VAULT`。安装、授权和卸载沿用原守卫。 [补充派工](readonly-handoff.md) · [boot.ts 第 600 行](../../../../../../apps/engine/src/boot.ts#L600) · [system.ts 第 190 行](../../../../../../packages/kernel/src/capabilities/system.ts#L190) · [注册夹具第 98 行](../../../../../../packages/kernel/test/kernel-exposure.test.ts#L98)
- 真实 Engine HTTP 用例用临时 Vault 和受控扩展复现两类只读打开，命令为空且入口启动标记无新增。请求拒绝后插件列表和 MCP listener 状态原样，安装记录与授权、信任、包字节、业务数据和偏好逐字节一致。回退运行目录没有安装、信任、偏好副本。管理列表使用当前 DTO 的 `state: "disabled"`。 [回归用例第 363 行](../../../../../../apps/engine/test/external-plugins.test.ts#L363) · [Lead 原始复现](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/external-readonly-discovery-before.log)
- 共享检出 `/home/wta/projects/huhu`，开工基线 `ed71590151db39407099682affb511ebaf8ec426`，复验时 HEAD 为 `85858721c50a2b1012e889fc9c6f1ebb9d4bf796`。五处目标文件留待 Lead 提交，`git diff --check` 通过。

## 验证

- 串行执行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one apps/engine/test/external-plugins.test.ts`。修复前 20 项通过，新增两项分别复现临时目录下缺少外部包、停用请求返回成功。修复后 22 项均通过。 [修复前](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796484820503164334.log) · [修复后](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796484949852580409.log)
- 串行执行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/kernel-exposure.test.ts`，101 项通过。 [输出](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_kernel-exposure.test.ts.1796484976123793428.log)
- 未运行静态检查、类型检查、全量单测、E2E、构建及打包。已登记的损坏清单诊断、K2 和最终运行态 DTO 随原计划推进。

## 阻碍与接续

无实施阻碍。本任务的定向测试及临时 Engine 均已退出。

## Lead 验收

Lead 提交 `2ae885964ca471c9bfd26f85874f27277209a4d7`。集成时复核仅有两个构造点，移除没有调用者的自定义安装目录参数，将 Vault 的写检查设为必填并更新自动化测试夹具。最终 22 + 101 + 10 项定向单测、Kernel 和 Engine 类型检查、真实只读重开均通过。boot.ts 中本次只改插件管理注册和外部安装发现两处；所有权仍在 #25。[最终证据](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/04-external-install-and-trust.md)
