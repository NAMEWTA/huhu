# #25 04 派发回执

- 终端 — t2d6
- 派发 — [task03.md](task03.md)
- 结果 — done，待 Lead 验收和固化提交
- 前置 — #25 03 已验收提交 `a9217546390fe2c1ac92d726e8693255368e2789`
- 业务验收由 Lead 更新。[04 业务记录](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/04-external-install-and-trust.md)

## 实现和事务边界

- 安装从真实目录或 ZIP 检查清单、入口和权限，核对实际复制后的元数据与摘要。提交 `{ version, grants }`、版本与字节绑定的本机信任、注册和名称归属。仅显式 `enable: true` 写用户覆盖。待提交的注册只占名称，列表和真实调用等到提交后。后续统一协调，启动失败保留安装并返回 `failed / activation-failed`。[外部生命周期](../../../../../../packages/kernel/src/plugins/external.ts) · [工作台能力](../../../../../../packages/kernel/src/capabilities/external-plugins.ts)
- 安装失败回滚本次包、索引写入和名称，保留历史归属、已有业务数据和其他扩展条目。成功登记的名字记录在 `.huhu/plugins/external-owners.json`。重开时先保留这些名称，再尝试登记有效包，已安装但清单损坏的包保留 ID、版本及字段诊断，并可卸载。没有可读历史名称记录的旧安装仍以安装 ID 显示诊断。
- 重信任再次核对当前内容、原清单和授权，内容变化时重绑各命令的版本。Host 启动使用复核过摘要的独立包副本。停用撤回受托调用并等待真实进程退出，清理副本后才确认完成。只读 Vault 从原目录枚举外部记录及授权，任何外部 Host 都保持停止。
- 卸载等待目标及硬依赖者停止，把本包文件和明确选择擦除的数据临时移动，再删除本包安装、信任、名称登记和偏好覆盖。提交失败恢复暂存和索引，原运行选择仍可协调。默认卸载保留数据，重装按清单默认。旧安装记录中的 `enabled` 不参与取值，读取不改旧文件字节。

## 运行证据

逐个使用 `runs/unit-one` 验证。`git diff --check` 通过。

| 文件 | 结果 | 原始日志 |
| --- | --- | --- |
| `apps/engine/test/external-plugins.test.ts` | 28 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796515121839171557.log) |
| `packages/kernel/test/plugin-manager.test.ts` | 19 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_plugin-manager.test.ts.1796515095585049763.log) |
| `packages/kernel/test/kernel-exposure.test.ts` | 108 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_kernel-exposure.test.ts.1796515098592070814.log) |
| `packages/kernel/test/automation-action-manifest.test.ts` | 10 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_automation-action-manifest.test.ts.1796515106782584229.log) |
| `packages/kernel/test/dispatcher.test.ts` | 29 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_dispatcher.test.ts.1796515109688529513.log) |
| `apps/engine/test/plugin-startup.test.ts` | 4 通过，1 项旧计划入口失败 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_plugin-startup.test.ts.1796514937985247438.log) |

外包测试使用临时 Vault 中的真实目录、ZIP、两份 Vault 和实际 Node Host。覆盖启动标记、并发同 PID、忽略 TERM 的进程最终退出、CLI 实际受托链、授权摘要改写前后、版本冲突、提交失败前后索引字节及数据哨兵。启动文件中四个 #25 用例通过，原 03 Task 提醒用例在当前 #24 改造后的 `automations.plans.createTaskReminder` 处失败，已交 t2d5 用新运行时入口更新。先前验收的 03 提交仍保留原用例通过记录。

## 06 与 #24 交接

- 06 调用 `plugins.install({ source, grants, enable?: true })`。成功返回平坦 `PluginStatus`，包含 `desiredEnabled/selectionSource/runtimeState/reasonCode`。当状态是 `failed` 时安装仍已提交。发现和检查继续返回清单预览的 `defaultEnabled/activation`；普通安装省略 `enable`。重新确认使用 03 的 `trustContent` 与当前行 `contentDigest`，过期时重读。
- #24 在 Lead 固化的 04 提交上接管 `apps/engine/src/boot.ts`、`packages/kernel/src/dispatcher.ts`、`packages/kernel/src/plugins/external.ts`。保留启动两阶段与统一准入。通过已登记命令描述和实际处理器获取命令版本，已有 `assertCommandCurrent` / `invokeCommandStep` 继续承担执行时的实时授权复核。安装和重新信任在包内容进入运行前稳定命令版本。03 起 Dispatcher 无本票差量。
- 下列是当前交付的 Git 文件对象 SHA，供 Lead 对照正式提交。Worker 按派发约定没有提交。

| 接管文件 | Git 文件对象 SHA |
| --- | --- |
| `apps/engine/src/boot.ts` | `50427d752fedd16cdcb6b4b9dd22cb4851de8859` |
| `packages/kernel/src/dispatcher.ts` | `4a46ba7981835d55074ab132c137460032cdd629` |
| `packages/kernel/src/plugins/external.ts` | `4923a91be72548882ff253794bc14a4078b3326b` |

## 未运行验证

没有运行类型检查、构建、打包、全量套件、E2E 或视觉验收。安装确认、内容重信任和卸载的真实工作台旅程交 06/07 和 Lead。
