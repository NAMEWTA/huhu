# 04 安装外部扩展并独立核准运行

**规格与父项**　承担 P02 的安装/扫描诊断、P21–P26 和 P42 的外部记录与数据保护，并用真实外部包核对 P06、P07、P14、P34。用户要求默认关闭的扩展也能安装成功，随后由用户在插件中心启用。[NAMEWTA/huhu #25 · 【插件管理】功能插件按 manifest 声明默认启停，缺省关闭；按 Vault 保留选择并在各入口生效](../source/issue-25.md) · [外部扩展契约](../spec.md#外部扩展的安装信任与回滚)

**共享上下文**　D01、D04、D05、D06、D09。安装信息、权限与本机信任归 `ExternalPlugins`，期望选择归 `PluginPreferences`，执行归 `PluginManager`。K1 固定按新偏好格式取值。[安装顺序](../design.md#外部扩展) · [D05](../decisions.md#d05-外部扩展安装与启用分开信任绑定内容)

**交付**　用户普通安装默认关的包会看到已经安装并登记的扩展，重启仍无 Host。对本机已复核的内容可以显式开启。事务失败能重试，安装完成后的激活失败则能从同一个详情重试或关闭。

**直接依赖**　[02 偏好与启动协调](02-preferences-and-startup-reconcile.md) 的批量覆盖、`admission` 和监听就绪后的 `reconcile`。另需 [03 管理入口与准入](03-management-projection-and-dependencies.md) 的投影、工作台调用方识别、按需激活与 `trustContent` 校验接点。

**边界**　本票负责 `plugins/external.ts` 中安装、登记诊断、重新信任、卸载、回滚与 Host 的实际资源管理，消费 02 的只读 `admission`。负责 `capabilities/external-plugins.ts` 的 `inspect/install/examples` 返回与输入。`capabilities/define.ts` 中仅动安装的名称预留/确认/撤销段。`plugin-manager.ts` 与 `boot.ts` 仅清除 `activateInstall/onInstallConfirmed` 并接上安装所有者的依赖。负责 `apps/engine/test/external-plugins.test.ts` 和有关外部安装的名称占位用例，沿用已落地的测试前置。本票不写工作台页面。

**当前代码指针**　`ExternalPlugins.inspect/load/entry/install/rollback/uninstall` 中已有包检查、复制、信任摘要、`hadData` 及受作用域管理的 `spawnHost`。当前 `load` 吞掉损坏包，`activateInstall` 把安装成功与运行成功绑在一起。`CapabilityRegistry` 分开保存 `pendingInstalls` 和历史 `toolOwners`，`confirmPluginInstall` 会清除待确认集合。[外部包实现](../../../../../../../../packages/kernel/src/plugins/external.ts) · [安装能力](../../../../../../../../packages/kernel/src/capabilities/external-plugins.ts) · [名称归属](../../../../../../../../packages/kernel/src/capabilities/define.ts) · [外部包回归](../../../../../../../../apps/engine/test/external-plugins.test.ts)

## 实施要点

1. 从目录和 zip 检查真实包，继续核验包结构、清单、id、权限和名称归属。`inspect/examples` 向发现页提供默认值和预览所需的激活信息。安装请求沿用 `source/grants`，可选 `enable: true` 仅代表明确选择。普通安装保留 `selectionSource: "default"`。
2. 权限确认、复制、写 `{ version, grants }`、写绑定版本和字节的本机信任、登记与名称确认、可选的显式覆盖均在安装事务内完成。确认名称后仍可能因写覆盖失败，须能精确撤销本次新增归属，保留之前安装留下的历史归属。复用安装原有的 `hadData` 语义。失败后比较安装前后的文件、归属与偏好，勿清理另一插件或用户先前保留的内容。
3. 事务成功后调用 `reconcile({ ids: [id] })`。`apply` 失败、按需等待或期望关闭都保留安装。启动、手动启用和安装后执行使用同一准入。旧 `enabled` 字段以及旧的安装成功回调随调用方同批清除。
4. `untrusted/hash-mismatch` 的行仅在工作台给出当前 `contentDigest`。明确重信任时重算摘要比对 `trustContent`，复核原有权限与来源，再写本机信任。内容发生变化甚至在确认与激活之间变化时，拒绝运行新字节。外部硬依赖需要自己的批准，CLI/MCP 无权直接或经连带操作为外部包授信。
5. `load` 给有可信安装标识的非法清单保留 `invalid-manifest` 诊断与现有归属，同时继续登记其他合法包。只读运行目录回退临时位置时，从原 Vault 的可读安装记录和包发现该项，不创建临时安装或信任记录。只读时拒绝安装、授权、开关和重置，禁止启动外部 Host。卸载同步移除本包覆盖，默认保留数据，重新安装按当前清单取值。旧安装记录的 `enabled` 一律不参与取值。现有安装包、业务数据、授权和本机信任各自保全。

## 验收

- [ ] P21、P22 分别安装默认开、默认关、未声明三个包，核对权限、本机信任、归属、覆盖和 Host 数。默认关的包重启保持登记，从工作台管理能力手动启用后运行命令。显式 `enable: true` 得到用户覆盖，普通安装不产生覆盖。
- [ ] P02、P23、P24、P42 已安装包损坏、另一设备复制、同版本内容变化、过期确认摘要和只读打开均能解释原因并阻止运行。原包、授权及数据可核对，历史 `enabled: true/false` 均未转成覆盖。
- [ ] P25 分别核对权限不匹配、id/规范能力名/MCP 名称冲突、复制/登记失败、名称确认后的覆盖写失败。已有数据及历史名称完整，新占位全部释放，修正后可再试。
- [ ] P26 安装成功但 `apply` 失败时仍可发现且可重试、停用。默认卸载只清本包安装、信任及覆盖，保留原数据目录，再安装回到默认。
- [ ] P06、P07、P14、P34 普通安装或枚举按需扩展的 Host 为零。获授权直调才启动一次。停用后等待进程退出，旧调用不能继续运行，外部令牌不能安装或授信。

## 验证入口

在仓库根运行 `pnpm exec vitest run apps/engine/test/external-plugins.test.ts`，按实际安装事务与激活失败两类更新既有断言。测试在临时 Vault 保留哨兵文件和名称归属，记录真实 Host 启停。涉及归属时另外单独运行 `pnpm exec vitest run packages/kernel/test/plugin-manager.test.ts`。确认对话框与重信任的 Playwright 断言交 07，Lead 单 worker 串行运行。[仓库约定](../../../../../../../../AGENTS.md)
