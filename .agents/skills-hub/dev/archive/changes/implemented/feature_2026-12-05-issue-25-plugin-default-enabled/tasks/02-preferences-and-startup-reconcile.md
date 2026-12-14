# 02 按 Vault 读取选择并协调启动

**规格与父项**　承担 P04、P05、P08–P12 的存储与启动部分、P16 的自动协调、P41 的 Vitest 前置和 P42 的 Vault 样本。用户要求扫描能列出插件而不执行，重启时仍按当前 Vault 的选择运行。[NAMEWTA/huhu #25 · 【插件管理】功能插件按 manifest 声明默认启停，缺省关闭；按 Vault 保留选择并在各入口生效](../source/issue-25.md) · [偏好与写入](../spec.md#vault-偏好与管理写入)

**共享上下文**　D01、D03、D04、D06、D09–D11，K1 固定直接替换。跨 Change 的装配顺序以及外部包须等待私有回环监听的原因已确定。[偏好所有权](../design.md#状态所有权) · [D11 启动边界](../decisions.md#d11-跨-change-接口边界2421)

**交付**　相同的插件放入两个 Vault，可以得到相反的期望与运行结果。只登记清单不创建运行资源，打开 Vault 后由同一个 `reconcile` 按激活条件启动。安装后和手动设置的消费方可以复用此入口。Engine 与 E2E 得到按例设置新格式偏好的测试辅助。

**直接依赖**　[01 清单契约](01-manifest-default-contract.md) 的 `PluginSelection`、期望值函数、运行状态与原因类型，以及实际十一项清单。

**边界**　本票独占新 `packages/kernel/src/plugin-preferences.ts`、`ExposureStore` 移除旧偏好的改动、偏好测试与共用辅助。`PluginManager` 中负责 policy、登记、`status(id)`、协调、自动启用和 `doEnable` 的硬依赖守卫。`external.ts` 中只负责从既有记录与 `trustKey` 读取 `admission(id)`、替代 `shouldEnable`。`boot.ts` 中负责实例创建、偏好注入、登记、两段协调与淘汰旧启动循环。管理/Dispatcher 绑定由 03 接手，外部包安装确认绑定由 04 接手。受 K2 影响的 Vitest 文件中，本票负责初始化插件和新格式夹具段，行为断言归各自功能票。

**当前代码指针**　`ExposureStore.setMany` 已使用 `VaultFiles.write` 和文件版本，`pluginEnabled/setPluginEnabled` 仍读取旧格式并直接覆写。`vault.stateDir` 在只读时可能变成临时目录。`boot.ts` 的 `plugins.shouldEnable/enableAll` 早于 `external.load`，私有监听建立后另有外部启动循环。[偏好与工具开放](../../../../../../../../packages/kernel/src/exposure.ts) · [VaultFiles](../../../../../../../../packages/vault/src/write.ts) · [Vault 打开](../../../../../../../../packages/vault/src/vault.ts) · [PluginManager](../../../../../../../../packages/kernel/src/plugin-manager.ts) · [Engine 装配](../../../../../../../../apps/engine/src/boot.ts) · [外部准入](../../../../../../../../packages/kernel/src/plugins/external.ts)

## 实施要点

1. 从 Vault 根读取 `.huhu/plugins.json`，实现 `status()`、`selection(id)`、`update(changes: ReadonlyMap<string, boolean | null>)`。`formatVersion: 1`、`revision` 与 `overrides[id].enabled` 为唯一持久形状。保留工具开放自己的文件与修订。通过 `VaultFiles.assertWritable/write` 串行、原子提交，使用文件版本做 CAS。读后发生替换、并发创建或被移除均需按冲突反馈给调用者。本次闭包的多项写入只有一个提交点。
2. 将无文件、不支持的格式和损坏内容映射到规格状态。读到旧偏好时保全原字节，仅显式写入才替换文件。对根可读但运行目录临时的只读 Vault 做独立样本。外部包、扩展数据、授权和本机信任不参与偏好重写。
3. 内置与外部先登记。`reconcile({ origin })` 或 `reconcile({ ids })` 使用共享公式、硬依赖实际状态和外部准入，按拓扑应用，已在运行者不重复 `apply`。`on-demand` 未合法触发时等待。内置协调后给 #24 留出动作/内置计划步骤，私有回环就绪后再协调外部。外部依赖变为可用时重新审视受影响的父插件。删去 `doEnable` 中越过意图的递归。
4. 新建测试辅助 `apps/engine/test/fixtures/plugin-preferences.ts`，接收 Vault 路径及显式的各插件覆盖，供 Node 侧单测或 E2E 的 `prepareVault` 调用。只改真正依赖业务插件的用例，默认矩阵样例保持空白。逐项盘点包括 `apps/engine/test/web-share.test.ts` 的旧格式以及 CLI、Engine、插件包的 Vitest 前置，交接文件清单给 07。[既有夹具调查](../research.md#5-测试前置假设盘点)
5. 本票按 `AGENTS.md` 固定执行直接替换口径（不写旧格式迁移器，保全旧文件原字节、业务数据、外部扩展包与授权）。若未来用户明确变更项目级兼容政策，另行立项处理，不在本票预留分支。[K1 范围](../decisions.md#需用户在实施前确认的开关)

## 验收

- [x] P04、P05 给三个独立清单配可计数 `apply/subscribe/timer`，比较登记前后偏好字节和资源数。登记后资源计数为零，协调仅启动满足条件者一次，重复协调、重开或第二个客户端不叠加。
- [x] P08、P09 通过真实 `PluginPreferences` 写两个 Vault 的相反选择，改清单默认并重开。手动同值覆盖继续生效，移除目标项后立即回到该版默认，其他 id 与 Vault 均保留原值。
- [x] P10、P11、P12、P42 分别对多项写注入外部修改冲突和只读拒绝，核对失败后文件、资源及修订。缺失、损坏、旧文件分别打开两次，首开不污染原件，状态与 P42 推荐口径一致。
- [x] P16 默认开的父插件遇到缺失或关闭的硬依赖，列出实际依赖，依赖执行数、自动写偏好数为零。可用依赖正常先于父插件启动。
- [x] P41 指定辅助只写用例列出的 id。依赖默认关闭插件的受影响 Vitest 先声明该插件，验证只读新格式、显式开启与保留自然默认三种前置。

## 验证入口

仓库根逐文件执行。偏好样本及 CAS 拟新增 `pnpm exec vitest run packages/kernel/test/plugin-preferences.test.ts`。启动路径与重复扫描使用 `pnpm exec vitest run packages/kernel/test/plugin-manager.test.ts`。两 Vault 的真实 Engine 打开与关闭可扩展并单独运行 `pnpm exec vitest run apps/engine/test/web-share.test.ts` 或单文件 Engine 启动回归。每次仅运行一项，E2E、真实应用截图与全量套件由 Lead 串行运行。管理 API 的完整启停/重置由 03 接入，外部安装事务由 04 接入。[仓库约定](../../../../../../../../AGENTS.md)
